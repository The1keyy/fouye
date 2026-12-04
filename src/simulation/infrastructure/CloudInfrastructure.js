/**
 * Pure model of the campus's request path (no three.js, no DOM; unit tested).
 *
 *   internet → gateway → loadBalancer ─┬→ web1 ─┐
 *                                      ├→ web2 ─┤      ┌→ database
 *                                      ├→ web3 ─┼──────┤
 *                                      └→ web4 ─┘      └→ storage
 *
 * Each component is `online`, `offline` (powered off by the player) or `failed` (broken). Traffic only
 * reaches a component if it AND everything upstream is up. The load balancer splits its traffic
 * evenly over the web servers that are online (horizontal scaling): with fewer servers each one is
 * busier, and above capacity a server drops the excess. The database and storage need at least one
 * web server up.
 *
 * The live numbers (load, requests/s, connections, packets) follow a smooth deterministic demand
 * curve; the Phase 7 traffic simulation draws packets at the same rate and asks this model which
 * components are up and how much each server drops.
 */

const WEB = ['web1', 'web2', 'web3', 'web4']

/** Static topology + capacities (requests/s at 100 % load). `upstream: 'web'` = any web server. */
export const COMPONENTS = {
  gateway: { upstream: null, capacity: 2400, share: 1 },
  loadBalancer: { upstream: 'gateway', capacity: 2000, share: 1 },
  web1: { upstream: 'loadBalancer', capacity: 420, share: 1, group: 'web' },
  web2: { upstream: 'loadBalancer', capacity: 420, share: 1, group: 'web' },
  web3: { upstream: 'loadBalancer', capacity: 420, share: 1, group: 'web' },
  web4: { upstream: 'loadBalancer', capacity: 420, share: 1, group: 'web' },
  database: { upstream: 'web', capacity: 900, share: 0.45 }, // ~45 % of requests need the database
  storage: { upstream: 'web', capacity: 1500, share: 0.25 } // ~25 % fetch a file
}

/** Pseudo-component id used when the blocker is "every web server". */
export const WEB_GROUP = 'webServers'
export const WEB_SERVERS = WEB
export const STATUSES = ['online', 'offline', 'failed']

/**
 * The sandbox's demand curve (requests/s): mean + a slow and a fast wave, 780–1520 req/s. A Challenge level
 * may set its own traffic profile (`demandCurve`, same shape); the Free Roam curve is restored afterwards.
 */
export const DEMAND_CURVE = Object.freeze({ mean: 1150, slow: 260, fast: 110 })

const PACKETS_PER_REQUEST = 4
const CONNECTIONS_PER_RPS = 0.12

export class CloudInfrastructure {
  /**
   * @param {object} [opts]
   * @param {(e: { id: string, from: string, to: string }) => void} [opts.onChange]
   */
  constructor ({ onChange = null } = {}) {
    this.onChange = onChange
    this.time = 0
    /** @type {{ mean: number, slow: number, fast: number }} */
    this.demandCurve = DEMAND_CURVE
    /** @type {Record<string, { status: string, arriving: number, throughput: number, dropped: number, load: number, connections: number, packetsHandled: number }>} */
    this.state = {}
    for (const id of Object.keys(COMPONENTS)) {
      this.state[id] = { status: 'online', arriving: 0, throughput: 0, dropped: 0, load: 0, connections: 0, packetsHandled: 0 }
    }
    this._computeFlow()
  }

  /** Status of a component (undefined for nodes this model doesn't own, e.g. switches). */
  status (id) {
    if (id === 'databaseReplica') return this.state.database.status // the replica shares the database's fate
    return this.state[id]?.status
  }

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

  /** E: power off a running component, power on a stopped one, restart a failed one. */
  togglePower (id) {
    const next = this.state[id].status === 'online' ? 'offline' : 'online'
    this.setStatus(id, next)
    return next
  }

  /** Web servers that are online. */
  onlineServers () {
    return WEB.filter((w) => this.state[w].status === 'online')
  }

  /**
   * The first thing on the path from the internet to `id` (inclusive) that is not online: a component
   * id, `webServers` when every web server is down, or null when the path is up.
   */
  blockedBy (id) {
    for (const c of this._chain(id)) {
      if (c === WEB_GROUP) {
        if (this.onlineServers().length === 0) return WEB_GROUP
      } else if (this.state[c].status !== 'online') return c
    }
    return null
  }

  isServing (id) {
    return this.blockedBy(id) === null
  }

  /** Share of arriving requests a component drops because it is over capacity (0..1). */
  dropFraction (id) {
    const s = this.state[id]
    return s && s.arriving > 0 ? s.dropped / s.arriving : 0
  }

  demand (t = this.time) {
    const c = this.demandCurve
    return c.mean + c.slow * Math.sin(t * 0.21) + c.fast * Math.sin(t * 0.83 + 1.3)
  }

  update (dt) {
    this.time += dt
    this._computeFlow()
    for (const s of Object.values(this.state)) s.packetsHandled += s.throughput * PACKETS_PER_REQUEST * dt
  }

  info (id) {
    const s = this.state[id]
    const def = COMPONENTS[id]
    return {
      id,
      status: s.status,
      serving: this.isServing(id),
      blockedBy: this.blockedBy(id),
      load: s.load,
      throughput: s.throughput,
      dropped: s.dropped,
      connections: s.connections,
      packetsHandled: Math.floor(s.packetsHandled),
      group: def.group ?? null,
      onlineServers: this.onlineServers().length,
      downstream: this._downstream(id)
    }
  }

  /** Path from the internet to `id`: e.g. database → [gateway, loadBalancer, webServers, database]. @private */
  _chain (id) {
    const up = COMPONENTS[id].upstream
    if (!up) return [id]
    if (up === 'web') return ['gateway', 'loadBalancer', WEB_GROUP, id]
    return [...this._chain(up), id]
  }

  /** Direct dependents, with the four servers reported as one group. @private */
  _downstream (id) {
    const out = new Set()
    for (const [c, def] of Object.entries(COMPONENTS)) {
      if (def.upstream === id) out.add(def.group === 'web' ? WEB_GROUP : c)
      if (def.upstream === 'web' && COMPONENTS[id]?.group === 'web') out.add(c)
    }
    return [...out]
  }

  /** @private */
  _computeFlow () {
    const online = this.onlineServers().length
    let webTotal = 0
    for (const [id, def] of Object.entries(COMPONENTS)) {
      const s = this.state[id]
      let arriving
      if (!def.upstream) arriving = this.demand()
      else if (def.upstream === 'web') arriving = webTotal * def.share
      else if (def.group === 'web') arriving = online ? this.state.loadBalancer.throughput / online : 0
      else arriving = this.state[def.upstream].throughput * def.share
      const up = s.status === 'online'
      s.arriving = up ? arriving : 0
      s.throughput = up ? Math.min(arriving, def.capacity) : 0
      s.dropped = s.arriving - s.throughput
      s.load = s.throughput / def.capacity
      s.connections = Math.round(s.throughput * CONNECTIONS_PER_RPS)
      if (def.group === 'web') webTotal += s.throughput
    }
  }
}
