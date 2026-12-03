import { createCampusGraph, NETWORK_NODES } from '../world/network/campusNetwork.js'
import { nextStepFor } from '../content/learning.js'
import { TrafficSimulation } from '../simulation/network/trafficGen.js'
import { WEB_SERVERS } from '../simulation/infrastructure/CloudInfrastructure.js'

const LABELS = Object.fromEntries(NETWORK_NODES.map((n) => [n.id, n.label]))
const JUNCTIONS = new Set(NETWORK_NODES.filter((n) => n.kind === 'junction').map((n) => n.id))
const PENDANT_INTERVAL = 0.5 // s between 'traffic' indicator refreshes

/**
 * Live network traffic: runs the pure TrafficSimulation against the infrastructure model (which
 * components are up, how busy each server is), draws its packets with the PacketRenderer, and adds
 * the player-facing bits:
 *  - F (`execute`) sends ONE highlighted test request and reports, in a toast, the path it took or
 *    exactly where and why it was blocked;
 *  - the pendant glows blue (`security:indicator` 'traffic') while packets flow near the player.
 * Runs in the menu too (living), so the attract camera shows traffic; F only fires in play
 * (gameplay input is disabled elsewhere).
 */
export class TrafficController {
  /**
   * @param {object} opts
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {import('../core/InputManager.js').InputManager} opts.input
   * @param {import('../simulation/infrastructure/CloudInfrastructure.js').CloudInfrastructure} opts.infra
   * @param {import('../visuals/PacketRenderer.js').PacketRenderer} opts.renderer
   * @param {Record<string, number>} opts.lengths link id → cable length (World.network.lengths)
   * @param {{ position: { x: number, z: number } }} opts.player the PlayerController
   * @param {() => boolean} opts.isPlaying true in FREE_ROAM (pendant feedback only while playing)
   * @param {typeof import('../config.js').config.network} opts.config
   */
  constructor ({ events, input, infra, renderer, lengths, player, isPlaying, config }) {
    this.events = events
    this.input = input
    this.renderer = renderer
    this.player = player
    this.isPlaying = isPlaying
    this.config = config
    this.graph = createCampusGraph(lengths)
    this.sim = new TrafficSimulation({ graph: this.graph, infra, servers: WEB_SERVERS, config: { ...config.traffic, capacity: config.packets.capacity } })
    this.sim.onProbeResult = (r) => this._reportProbe(r)
    this.sim.prewarm(config.prewarmSeconds) // the campus is already busy on the first frame
    this._pendantTimer = 0
    this.probesSent = 0
  }

  /** F: one visible test request. */
  sendProbe () {
    const p = this.sim.sendProbe()
    if (!p) return false
    this.probesSent++
    this.events.emit('traffic:probe', { id: p.id })
    this.events.emit('hud:toast', { title: 'Test request sent', text: 'Follow the gold packet from the internet.', kind: 'info', duration: 3 })
    this.events.emit('security:indicator', { state: 'traffic', duration: 1.5 })
    return true
  }

  /** @param {number} dt @param {number} elapsed */
  update (dt, elapsed) {
    if (this.input.wasActionPressed('execute')) this.sendProbe()
    this.sim.update(dt)
    const playing = this.isPlaying()
    this.renderer.update(this.sim.active, elapsed, playing ? this.player.position : null)
    if (this._debugView) this._debugView.alive = this.sim.active.length
    if (!playing) return
    this._pendantTimer -= dt
    if (this._pendantTimer <= 0 && this.renderer.nearestDistance < this.config.pendantRange) {
      this._pendantTimer = PENDANT_INTERVAL
      this.events.emit('security:indicator', { state: 'traffic', duration: 1.2 })
    }
  }

  /** @param {import('../core/Debug.js').Debug} debug */
  addDebugControls (debug) {
    const f = debug.addFolder('Traffic')
    f.add(this.sim, 'ambient').name('ambient traffic')
    f.add(this.sim.config, 'speed', 2, 25, 0.5).name('packet speed (m/s)')
    f.add(this.sim.config, 'requestsPerPacket', 30, 600, 10).name('requests per packet')
    f.add(this, 'sendProbe').name('send test request (F)')
    this._debugView = { alive: 0 }
    f.add(this._debugView, 'alive').name('packets alive').listen().disable()
    f.close()
  }

  dispose () {
    this.sim.active.length = 0
    this.renderer.update([], 0)
  }

  /** Turns a probe result into one plain-language toast. @private */
  _reportProbe ({ ok, trace, blockedAt, reason, seconds }) {
    const path = trace.filter((id) => !JUNCTIONS.has(id)).map((id) => LABELS[id] ?? id)
    if (ok) {
      // The trace goes there and back; show the outward path once.
      const out = path.slice(0, path.indexOf('Database') + 1 || path.length)
      this.events.emit('hud:toast', { title: `Answered in ${seconds.toFixed(1)} s`, text: out.join(' → '), kind: 'success', duration: 6 })
      this.events.emit('security:indicator', { state: 'secure', duration: 2 })
      this.events.emit('traffic:answered', { seconds, path: out }) // Phase 11F (tutorial)
      return
    }
    const why = reason === 'no healthy servers'
      ? 'no web server is online'
      : reason === 'overloaded' ? 'the server was overloaded and dropped it' : `it is ${reason}`
    // What happened (title), why (first sentence) and what to do next (Phase 11F).
    this.events.emit('hud:toast', { title: `Blocked at the ${LABELS[blockedAt] ?? blockedAt}`, text: `${why[0].toUpperCase()}${why.slice(1)}. ${nextStepFor(reason)}`, kind: 'danger', duration: 8 })
    this.events.emit('security:indicator', { state: 'threat', duration: 2 })
    this.events.emit('traffic:blocked', { at: blockedAt, reason }) // Phase 11F (tutorial)
  }
}
