/**
 * Ambient network traffic + the player's test request (pure logic: no three.js, no DOM; unit tested).
 *
 * Packets are abstract: { route of hops, s ∈ [0, 1] along the current link, type, state }. The
 * PacketRenderer turns (link, s) into a 3D position. Each packet stands for many real requests
 * (`requestsPerPacket`), so the stream density follows the infrastructure's demand curve.
 *
 * Decisions happen when a packet ARRIVES at a node, like in a real network:
 *  - a component that is offline/failed drops it (it turns red and bursts where it stands);
 *  - the load balancer picks a healthy web server per request (round-robin), so switching a server
 *    off reroutes new traffic immediately; packets already on the cable to it are lost;
 *  - an overloaded server drops the share of requests above its capacity;
 *  - a served request makes the server send a response back (green), or an error (orange) when the
 *    database/storage it needed is down, plus data packets to those backends (blue).
 * The player's probe (F) follows one request end to end and reports where it went or where it stopped.
 */

const DEFAULTS = {
  capacity: 400, // pool size (max packets alive)
  speed: 9, // m/s along the cables
  probeSpeedFactor: 2.2, // the player's test request moves faster, so the round trip stays short
  requestsPerPacket: 150, // one packet represents this many requests
  processDelay: 0.25, // s a server "thinks" before answering
  fadeTime: 0.5, // s for a dropped packet to burst / an arrived one to vanish
  dbEvery: [9, 20], // 9 of every 20 requests query the database (45 %)
  storageEvery: [1, 4], // 1 of every 4 fetches a file (25 %)
  replicateEvery: 3 // every 3rd database write is copied to the replica
}

/**
 * @typedef {{ linkId: string, dir: 1|-1, from: string, to: string, length: number }} Hop
 * Legs: 'in' (internet → load balancer), 'toServer', 'toDb' (probe only), 'home' (back to the internet),
 * 'data' (server → database/storage/replica).
 * @typedef {{ id: number, type: string, leg: string, state: 'moving'|'arrived'|'dropped', route: Hop[], hop: number, s: number,
 *   linkId: string, dir: 1|-1, fade: number, seed: number, server: string|null, needsDb: boolean, needsStorage: boolean,
 *   probe: object|null }} Packet
 */

export class TrafficSimulation {
  /**
   * @param {object} opts
   * @param {import('./NetworkGraph.js').NetworkGraph} opts.graph
   * @param {{ status(id: string): string, demand(): number, dropFraction(id: string): number }} opts.infra
   *   component state source (the CloudInfrastructure model); nodes it doesn't know are always up
   * @param {string[]} opts.servers server node ids the load balancer can choose from
   * @param {Partial<typeof DEFAULTS>} [opts.config]
   * @param {number} [opts.seed] deterministic randomness
   */
  constructor ({ graph, infra, servers, config = {}, seed = 7 }) {
    this.graph = graph
    this.infra = infra
    this.servers = servers
    this.config = { ...DEFAULTS, ...config }
    this.random = mulberry32(seed)
    /** Live packets (drawn by the renderer). */
    this.active = []
    this._pool = []
    this._nextId = 1
    this._spawnDebt = 0
    this._rr = 0
    this._counter = 0
    this._dbWrites = 0
    this._timers = [] // { at, fn } scheduled server responses
    this.time = 0
    this._routes = new Map()
    this.stats = { spawned: 0, delivered: 0, errors: 0, dropped: 0, droppedAt: {} }
    /** Per server: requests routed there (for tests and the overlay). */
    this.routedTo = Object.fromEntries(servers.map((s) => [s, 0]))
    /** Called when a probe finishes: ({ ok, trace, blockedAt, reason, server, seconds }). */
    this.onProbeResult = null
    /** True while ambient traffic spawns (the network view, menus… never stop it; tests may). */
    this.ambient = true
    /** nodeId → (packet) => boolean: filters judge packets when they reach that node (the firewall, Phase 8). */
    this.filters = new Map()
    /** Security packet events: ('allowed'|'denied', p) at the gate, ('delivered'|'breach', p) at the app. */
    this.onSecurity = null
  }

  /** Advances the simulation. @param {number} dt seconds */
  update (dt) {
    this.time += dt
    if (this.ambient) this._spawnAmbient(dt)
    for (let i = this._timers.length - 1; i >= 0; i--) {
      if (this._timers[i].at <= this.time) {
        const t = this._timers[i]
        this._timers.splice(i, 1)
        t.fn()
      }
    }
    const { speed, fadeTime, probeSpeedFactor } = this.config
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i]
      if (p.state === 'moving') {
        p.s += ((p.type === 'probe' ? speed * probeSpeedFactor : speed) * dt) / p.route[p.hop].length
        if (p.s >= 1) {
          p.s = 1
          this._arrive(p)
        }
      } else {
        p.fade -= dt / fadeTime
        if (p.fade <= 0) this._release(i)
      }
    }
  }

  /**
   * Runs the simulation ahead (fixed steps) so the network is already busy on the first frame:
   * packets need ~10 s to travel from the internet to the compute zone.
   * @param {number} seconds
   */
  prewarm (seconds, step = 1 / 30) {
    for (let t = 0; t < seconds; t += step) this.update(step)
  }

  /**
   * F: sends ONE highlighted test request from the internet along the current path.
   * @returns {Packet|null} null if the pool is full
   */
  sendProbe () {
    const p = this._spawn('probe', 'in', this._route('internet', 'loadBalancer'))
    if (!p) return null
    p.needsDb = true
    p.probe = { trace: ['internet'], startedAt: this.time }
    return p
  }

  /**
   * A packet bound for the protected application, judged by the firewall gate (Phase 8).
   * @param {string} type traffic type (https, ssh, scan, brute, dbprobe)
   * @param {{ protocol: string, port: number, source: string, malicious: boolean }} header
   */
  spawnSecurity (type, header) {
    const p = this._spawn(type, 'secIn', this._route('internet', 'firewall'))
    if (p) p.header = header
    return p
  }

  /** Packets currently moving toward `nodeId` on their current hop (tests / overlay). */
  headingTo (nodeId) {
    return this.active.filter((p) => p.state === 'moving' && p.route[p.hop].to === nodeId)
  }

  /* ---------------- internals ---------------- */

  /** @private */
  _spawnAmbient (dt) {
    this._spawnDebt += (this.infra.demand() / this.config.requestsPerPacket) * dt
    while (this._spawnDebt >= 1) {
      this._spawnDebt -= 1
      const p = this._spawn('request', 'in', this._route('internet', 'loadBalancer'))
      if (!p) break
      this._counter++
      p.needsDb = this._counter % this.config.dbEvery[1] < this.config.dbEvery[0]
      p.needsStorage = this._counter % this.config.storageEvery[1] < this.config.storageEvery[0]
    }
  }

  /** @private @returns {Packet|null} */
  _spawn (type, leg, route, server = null) {
    if (!route || this.active.length >= this.config.capacity) return null
    const p = this._pool.pop() ?? {}
    p.id = this._nextId++
    p.type = type
    p.leg = leg
    p.state = 'moving'
    p.route = route
    p.hop = 0
    p.s = 0
    p.linkId = route[0].linkId
    p.dir = route[0].dir
    p.fade = 1
    p.seed = this.random()
    p.server = server
    p.needsDb = false
    p.needsStorage = false
    p.probe = null
    p.header = null
    p.verdictEntry = null
    this.active.push(p)
    this.stats.spawned++
    return p
  }

  /** @private */
  _release (i) {
    const p = this.active[i]
    this.active[i] = this.active[this.active.length - 1]
    this.active.pop()
    p.route = null
    p.probe = null
    this._pool.push(p)
  }

  /** Cached hop list between two nodes (routes are static; state is checked on arrival). @private */
  _route (from, to) {
    const key = from + '>' + to
    if (!this._routes.has(key)) this._routes.set(key, this.graph.findPath(from, to)?.hops ?? null)
    return this._routes.get(key)
  }

  /** @private */
  _isUp (nodeId) {
    const status = this.infra.status(nodeId)
    return status === undefined || status === null || status === 'online'
  }

  /** @private */
  _drop (p, nodeId, reason) {
    p.state = 'dropped'
    p.fade = 1
    this.stats.dropped++
    this.stats.droppedAt[nodeId] = (this.stats.droppedAt[nodeId] ?? 0) + 1
    if (p.probe) this._finishProbe(p, { ok: false, blockedAt: nodeId, reason })
  }

  /** @private */
  _done (p) {
    p.state = 'arrived'
    p.fade = 1
  }

  /** A packet reached the end of its current link. @private */
  _arrive (p) {
    const node = p.route[p.hop].to
    if (p.probe && p.probe.trace[p.probe.trace.length - 1] !== node) p.probe.trace.push(node)
    if (!this._isUp(node)) return this._drop(p, node, this.infra.status(node))

    if (p.hop < p.route.length - 1) {
      // Retry: a request still at the switch whose server just went down is re-sent to a healthy one
      // (load balancers retry on another server); only packets already on that server's cable are lost.
      if (p.leg === 'toServer' && !this._isUp(p.server)) return this._balance(p, node)
      return this._next(p, p.hop + 1) // pass through
    }

    // End of this leg: decide what happens next.
    switch (p.leg) {
      case 'in': return this._balance(p)
      case 'toServer': return this._serve(p, node)
      case 'toDb': return this._probeBack(p)
      case 'secIn': return this._atGate(p, node)
      case 'secApp':
        this.onSecurity?.(p.header.malicious ? 'breach' : 'delivered', p)
        if (!p.header.malicious) this._spawn('response', 'home', this._route('app', 'internet'))
        return this._done(p)
      case 'home':
        if (p.type === 'response') this.stats.delivered++
        if (p.type === 'error') this.stats.errors++
        if (p.probe) this._finishProbe(p, { ok: true, blockedAt: null, reason: null })
        return this._done(p)
      default: // 'data'
        if (node === 'database' && ++this._dbWrites % this.config.replicateEvery === 0) {
          this._spawn('data', 'data', this._route('database', 'databaseReplica'))
        }
        return this._done(p)
    }
  }

  /** Firewall decision at the gate. @private */
  _atGate (p, node) {
    const filter = this.filters.get(node)
    if (filter && !filter(p)) {
      this.onSecurity?.('denied', p)
      return this._drop(p, node, 'firewall rule')
    }
    this.onSecurity?.('allowed', p)
    p.leg = 'secApp'
    p.route = this._route(node, 'app')
    return this._next(p, 0)
  }

  /** @private */
  _next (p, hop) {
    p.hop = hop
    p.s = 0
    p.linkId = p.route[hop].linkId
    p.dir = p.route[hop].dir
  }

  /** Load balancer: round-robin over healthy servers (from `at`: the LB, or the switch on a retry). @private */
  _balance (p, at = 'loadBalancer') {
    const n = this.servers.length
    for (let k = 0; k < n; k++) {
      const server = this.servers[(this._rr + k) % n]
      if (this._isUp(server)) {
        this._rr = (this._rr + k + 1) % n
        this.routedTo[server]++
        p.server = server
        p.leg = 'toServer'
        p.route = this._route(at, server)
        return this._next(p, 0)
      }
    }
    return this._drop(p, 'loadBalancer', 'no healthy servers')
  }

  /** A server receives a request. @private */
  _serve (p, server) {
    if (this.random() < this.infra.dropFraction(server)) return this._drop(p, server, 'overloaded')
    if (p.type === 'probe') {
      // The probe itself continues to the database and back, so the player can follow one request.
      p.leg = 'toDb'
      p.route = this._route(server, 'database')
      return this._next(p, 0)
    }
    this._done(p)
    const { needsDb, needsStorage } = p
    this._timers.push({
      at: this.time + this.config.processDelay,
      fn: () => {
        if (needsDb) this._spawn('data', 'data', this._route(server, 'database'))
        if (needsStorage) this._spawn('data', 'data', this._route(server, 'storage'))
        const backendDown = (needsDb && !this._isUp('database')) || (needsStorage && !this._isUp('storage'))
        this._spawn(backendDown ? 'error' : 'response', 'home', this._route(server, 'internet'), server)
      }
    })
  }

  /** The probe reached the database: back to its server, then to the internet. @private */
  _probeBack (p) {
    p.leg = 'home'
    p.route = [...this._route('database', p.server), ...this._route(p.server, 'internet')]
    this._next(p, 0)
  }

  /** @private */
  _finishProbe (p, { ok, blockedAt, reason }) {
    const result = { ok, trace: [...p.probe.trace], blockedAt, reason, server: p.server, seconds: this.time - p.probe.startedAt }
    p.probe = null
    this.onProbeResult?.(result)
  }
}

/** Small, fast, seedable PRNG (deterministic tests). */
export function mulberry32 (seed) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
