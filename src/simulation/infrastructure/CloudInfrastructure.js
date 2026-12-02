/**
 * Pure model of the campus's request path (no three.js, no DOM; unit tested).
 *
 *   internet → gateway → loadBalancer → webServers ─┬→ database
 *                                                   └→ storage
 *
 * Each component is `online`, `offline` (powered off by the player) or `failed` (broken; later phases
 * cause failures). Traffic only reaches a component if it AND everything upstream of it is online, so
 * switching off the gateway starves the whole chain: that dependency is what the player learns here.
 *
 * Live metrics (for the resource info card) come from a smooth, deterministic demand curve:
 * throughput (requests/s) flows down the chain, each component's load = throughput / capacity,
 * connections ∝ throughput, and "packets handled" accumulates while traffic flows. Phase 7 replaces the
 * demand curve with real packets; the interface stays.
 */

/** Static topology + capacities (requests/s at 100 % load). */
export const COMPONENTS = {
  gateway: { upstream: null, capacity: 2400, share: 1 },
  loadBalancer: { upstream: 'gateway', capacity: 2000, share: 1 },
  webServers: { upstream: 'loadBalancer', capacity: 1400, share: 1 },
  database: { upstream: 'webServers', capacity: 900, share: 0.45 }, // ~45 % of requests need the database
  storage: { upstream: 'webServers', capacity: 1500, share: 0.25 } // ~25 % fetch a file
}

export const STATUSES = ['online', 'offline', 'failed']

/** Packets per request (a request + response is several TCP/IP packets). */
const PACKETS_PER_REQUEST = 4
/** Open connections per request/s (keep-alive connections stay open a short while). */
const CONNECTIONS_PER_RPS = 0.12

export class CloudInfrastructure {
  /**
   * @param {object} [opts]
   * @param {(e: { id: string, from: string, to: string }) => void} [opts.onChange] called on every status change
   */
  constructor ({ onChange = null } = {}) {
    this.onChange = onChange
    this.time = 0
    /** @type {Record<string, { status: string, throughput: number, load: number, connections: number, packetsHandled: number }>} */
    this.state = {}
    for (const id of Object.keys(COMPONENTS)) {
      this.state[id] = { status: 'online', throughput: 0, load: 0, connections: 0, packetsHandled: 0 }
    }
    this._computeFlow()
  }

  /** @param {string} id */
  status (id) {
    return this.state[id].status
  }

  /**
   * Sets a status ('online' | 'offline' | 'failed'). No-op if unchanged.
   * @returns {boolean} whether it changed
   */
  setStatus (id, status) {
    if (!(id in COMPONENTS)) throw new Error(`Unknown component '${id}'`)
    if (!STATUSES.includes(status)) throw new Error(`Unknown status '${status}'`)
    const from = this.state[id].status
    if (from === status) return false
    this.state[id].status = status
    this._computeFlow()
    this.onChange?.({ id, from, to: status })
    return true
  }

  /**
   * The player's E action: power off a running component, power on a stopped one, restart a failed one.
   * @returns {string} the new status
   */
  togglePower (id) {
    const next = this.state[id].status === 'online' ? 'offline' : 'online'
    this.setStatus(id, next)
    return next
  }

  /**
   * The first component on the path from the internet to `id` (inclusive) that is not online,
   * or null if the whole chain is up.
   * @returns {string|null}
   */
  blockedBy (id) {
    const chain = []
    for (let c = id; c; c = COMPONENTS[c].upstream) chain.unshift(c)
    return chain.find((c) => this.state[c].status !== 'online') ?? null
  }

  /** True if requests currently reach this component. */
  isServing (id) {
    return this.blockedBy(id) === null
  }

  /** Incoming demand from the internet (requests/s): a slow, smooth, deterministic "day" of traffic. */
  demand (t = this.time) {
    return 1150 + 260 * Math.sin(t * 0.21) + 110 * Math.sin(t * 0.83 + 1.3)
  }

  /** Advances time and the live metrics. @param {number} dt seconds */
  update (dt) {
    this.time += dt
    this._computeFlow()
    for (const s of Object.values(this.state)) s.packetsHandled += s.throughput * PACKETS_PER_REQUEST * dt
  }

  /**
   * A snapshot for the info card.
   * @returns {{ id: string, status: string, serving: boolean, blockedBy: string|null, load: number, throughput: number, connections: number, packetsHandled: number, upstream: string|null, downstream: string[] }}
   */
  info (id) {
    const s = this.state[id]
    return {
      id,
      status: s.status,
      serving: this.isServing(id),
      blockedBy: this.blockedBy(id),
      load: s.load,
      throughput: s.throughput,
      connections: s.connections,
      packetsHandled: Math.floor(s.packetsHandled),
      upstream: COMPONENTS[id].upstream,
      downstream: Object.keys(COMPONENTS).filter((c) => COMPONENTS[c].upstream === id)
    }
  }

  /** @private */
  _computeFlow () {
    const incoming = this.demand()
    for (const [id, def] of Object.entries(COMPONENTS)) {
      const s = this.state[id]
      // Requests arriving here: what the upstream passed on × the share that needs this component.
      const arriving = def.upstream ? this.state[def.upstream].throughput * def.share : incoming
      s.throughput = s.status === 'online' ? Math.min(arriving, def.capacity) : 0
      s.load = s.throughput / def.capacity
      s.connections = Math.round(s.throughput * CONNECTIONS_PER_RPS)
    }
  }
}
