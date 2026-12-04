import { DB_ACCESS, L1_TEXT } from '../../content/challenges.js'
import { INFRASTRUCTURE } from '../../content/infrastructure.js'
import { COMPONENTS, DEMAND_CURVE, WEB_SERVERS } from '../infrastructure/CloudInfrastructure.js'
import { Mission } from './Mission.js'
import { scoreBringItOnline } from './scoring.js'

/** Starting state: the gateway works, everything behind it is down (one server has failed). */
export const L1_START = { gateway: 'online', loadBalancer: 'offline', web1: 'failed', web2: 'offline', web3: 'offline', web4: 'offline', database: 'offline', storage: 'online' }

/**
 * Level 1 — Bring It Online (GAME_DESIGN §5.2). Uses the existing infrastructure model and the request path:
 *   inspect the load balancer → switch it on → bring 3 web servers online (one needs a restart) → start the
 *   database and choose its network access (private / public) → a test request (F) is answered → keep the site
 *   answering for 60 s while a web server fails (the twist).
 *
 * "Answered" = requests the online web servers can take (capacity-limited) ÷ demand, and the ~45 % that need the
 * database fail while it is down. The level uses its own traffic profile (config `demand`: the 3 servers asked for
 * are enough, 2 are not), restarted at the mission start and at the watch, so every run sees the same traffic.
 *
 * services: { infra: CloudInfrastructure, setUseHandler(fn|null), setInteractLabel(id, label), askDatabaseAccess() }
 */
export class BringItOnline extends Mission {
  setup () {
    const { infra } = this.services
    for (const [id, status] of Object.entries(L1_START)) infra.setStatus(id, status)
    // This level's traffic: sized so the 3 servers asked for can carry it and 2 cannot (see config).
    infra.demandCurve = this.config.demand
    infra.time = 0
    this.dbAccess = null
    this.inspected = false
    this.watch = null
    this.services.setUseHandler((id) => {
      if (id !== 'database') return false
      this.services.askDatabaseAccess()
      return true
    })
    this._labelDatabase()
  }

  /** The player's choice in the database access dialog: 'private' | 'public' | 'off'. */
  chooseDatabaseAccess (choice) {
    const { infra } = this.services
    if (choice === 'off') {
      infra.setStatus('database', 'offline')
    } else {
      this.dbAccess = choice
      infra.setStatus('database', 'online')
      this.emit('hud:toast', { ...(choice === 'public' ? DB_ACCESS.exposed : DB_ACCESS.privateOk), kind: choice === 'public' ? 'warning' : 'success', duration: 6 })
      this.services.security?.(choice === 'public' ? 'threat' : 'secure')
    }
    this._labelDatabase()
  }

  onEvent (type, e) {
    if (type === 'interact:inspect' && e.kind === 'resource' && e.id === 'loadBalancer') this.inspected = true
    if (type === 'infra:stateChanged' && e.id === 'database') this._labelDatabase()
    if (type === 'traffic:answered' && this.isCurrent('probe')) this.complete('probe')
  }

  tick (dt) {
    const { infra } = this.services
    if (this.isCurrent('inspectLb') && this.inspected) this.complete('inspectLb')
    if (this.isCurrent('lbOn') && infra.status('loadBalancer') === 'online') this.complete('lbOn')
    if (this.isCurrent('servers')) {
      const n = infra.onlineServers().length
      this.setProgress(L1_TEXT.serversProgress(n, this.config.serversNeeded))
      if (n >= this.config.serversNeeded) this.complete('servers')
    }
    if (this.isCurrent('database') && infra.status('database') === 'online' && this.dbAccess) this.complete('database')
    if (this.isCurrent('watch')) this._watch(dt)
  }

  onObjective (id) {
    if (id === 'database' || id === 'probe') this.setProgress('')
    if (id === 'watch') {
      this.services.infra.time = 0 // the same traffic curve for every run (fair, and tested)
      this.watch = { t: 0, served: 0, demand: 0, failed: false }
      this.emit('hud:toast', { ...L1_TEXT.watchStart, kind: 'info', duration: 6 })
    }
  }

  /** Share of requests answered right now (0–1). */
  serviceNow () {
    const { infra } = this.services
    const demand = infra.demand()
    const web = WEB_SERVERS.reduce((s, w) => s + infra.state[w].throughput, 0)
    const db = infra.isServing('database') ? 1 : 1 - COMPONENTS.database.share
    return demand > 0 ? (Math.min(web, demand) / demand) * db : 1
  }

  score () {
    const servicePct = this._servicePct()
    const metrics = { servicePct, databasePrivate: this.dbAccess === 'private' }
    return { ...scoreBringItOnline(metrics, this.config, this.def.stars), metrics }
  }

  dispose () {
    this.services.setUseHandler(null)
    this.services.infra.demandCurve = DEMAND_CURVE
  }

  /** @private */
  _watch (dt) {
    const w = this.watch
    const { infra } = this.services
    w.t += dt
    if (!w.failed && w.t >= this.config.failAt) {
      w.failed = true
      const preferred = this.config.failServer
      const victim = infra.status(preferred) === 'online' ? preferred : infra.onlineServers()[0]
      if (victim) {
        infra.setStatus(victim, 'failed')
        this.emit('hud:toast', { ...L1_TEXT.twist(INFRASTRUCTURE[victim].name), kind: 'danger', duration: 7 })
      }
    }
    const d = infra.demand()
    w.served += this.serviceNow() * d * dt
    w.demand += d * dt
    const left = this.config.watchTime - w.t
    this.setProgress(L1_TEXT.progress(Math.max(0, left), this._servicePct()))
    if (left > 0) return
    const pct = this._servicePct()
    this.complete('watch')
    if (pct < this.config.passService) return this.finish(false, [L1_TEXT.fail(pct)])
    this.finish(true, [pct >= this.config.goodService ? L1_TEXT.good(pct) : L1_TEXT.ok(pct), this.dbAccess === 'private' ? L1_TEXT.privateDb : L1_TEXT.publicDb])
  }

  /** @private */
  _servicePct () {
    const w = this.watch
    return w && w.demand > 0 ? (100 * w.served) / w.demand : 100
  }

  /** E at the database opens the access dialog: "Power on" while off, "Network access" while running. @private */
  _labelDatabase () {
    this.services.setInteractLabel('database', this.services.infra.status('database') === 'online' ? DB_ACCESS.configure : 'Power on')
  }
}
