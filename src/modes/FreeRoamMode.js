import { Vector3 } from 'three'
import { promptFor } from '../content/controls.js'
import { FIRST_STEPS, FIRST_STEPS_DONE } from '../content/freeRoam.js'
import { INFRASTRUCTURE } from '../content/infrastructure.js'
import { NETWORK_NODES } from '../world/network/campusNetwork.js'
import { WEB_SERVERS } from '../simulation/infrastructure/CloudInfrastructure.js'
import { formatRps, NetworkOverlay } from '../ui/NetworkOverlay.js'

/** Label heights above each network node (m): above the component, not on the cable. */
const LABEL_Y = { internet: 1.6, gateway: 9.7, edgeRouter: 0.9, loadBalancer: 9.4, switchFront: 0.9, switchBack: 0.9, database: 5, databaseReplica: 5, storage: 2.4, firewall: 5.4, app: 7 }
const STEP_FLAG = (id) => `firstSteps:${id}`
const DONE_FLAG = 'firstSteps:done'

/**
 * Free Roam (the sandbox): everything the open campus needs beyond the shared systems that Game
 * already wires (world, terminals, infrastructure, traffic):
 *  - A (`toggleNetworkView`) shows/hides the network view: labels over every node with its live state,
 *    plus the packet color legend;
 *  - a "first steps" checklist in the HUD objectives slot that teaches each verb once (persisted, so it
 *    disappears for good once complete);
 *  - the place where the sandbox Security Console will open (S, Phase 8; placeholder for now).
 * Runs only in FREE_ROAM; leaving to the menu hides its UI.
 */
export class FreeRoamMode {
  /**
   * @param {object} opts
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {import('../core/InputManager.js').InputManager} opts.input
   * @param {import('../ui/HUD.js').HUD} opts.hud
   * @param {import('../core/Progress.js').Progress} opts.progress
   * @param {import('three').Camera} opts.camera
   * @param {HTMLElement} opts.viewport
   * @param {import('../interaction/InfrastructureController.js').InfrastructureController} opts.infrastructure
   * @param {import('../interaction/FirewallController.js').FirewallController} [opts.firewall]
   * @param {Record<string, string[]>} opts.bindings
   * @param {typeof import('../config.js').config.network.overlay} opts.config
   */
  constructor ({ events, input, hud, progress, camera, viewport, infrastructure, firewall = null, bindings, config, isTutorialActive = () => false }) {
    this.isTutorialActive = isTutorialActive
    this.firewall = firewall
    this.events = events
    this.input = input
    this.hud = hud
    this.progress = progress
    this.bindings = bindings
    this.infra = infrastructure.model
    this.visuals = infrastructure.visuals

    const nodes = NETWORK_NODES.map((n) => ({ id: n.id, label: n.label, position: new Vector3(n.at[0], LABEL_Y[n.id] ?? 3, n.at[1]) }))
    this.overlay = new NetworkOverlay({ parent: hud.el, camera, viewport, nodes, describe: (id) => this._describe(id), bindings, config })

    this._offs = [
      events.on('state:changed', ({ to }) => this._onState(to)),
      events.on('tutorial:ended', () => { this._step = undefined; this._renderSteps() }),
      events.on('tutorial:started', () => { this._step = undefined; this._renderSteps() }),
      // Missions (Phase 10) have their own card and arrows; the first-steps guide steps aside meanwhile.
      events.on('challenge:started', () => { this._step = undefined; this._renderSteps() }),
      events.on('challenge:ended', () => { this._step = undefined; this._renderSteps() }),
      events.on('terminal:discovered', ({ id }) => { if (id) this.completeStep('read') }),
      events.on('interact:use', ({ kind }) => { if (kind === 'terminal') this.completeStep('read') }),
      events.on('interact:inspect', ({ kind }) => { if (kind === 'resource') this.completeStep('inspect') }),
      events.on('interact:resourceInfo', () => this.completeStep('info')),
      events.on('traffic:probe', () => this.completeStep('probe')),
      events.on('infra:stateChanged', ({ id, to }) => { if (WEB_SERVERS.includes(id) && to !== 'online') this.completeStep('reroute') })
    ]
  }

  /** True once every first step is done (persisted). */
  get firstStepsDone () {
    return this.progress.hasFlag(DONE_FLAG)
  }

  /** @param {string} id step id from content/freeRoam.js */
  completeStep (id) {
    if (this.firstStepsDone || !this.progress.setFlag(STEP_FLAG(id))) return
    this._renderSteps()
    if (FIRST_STEPS.every((s) => this.progress.hasFlag(STEP_FLAG(s.id)))) {
      this.progress.setFlag(DONE_FLAG)
      this.events.emit('hud:toast', { ...FIRST_STEPS_DONE, kind: 'success', duration: 6 })
      this._hideStepsTimer = 4
    }
  }

  /** A: network view on/off. */
  toggleNetworkView () {
    const visible = this.overlay.toggle()
    this.events.emit('network:view', { visible })
    if (visible) this.completeStep('network')
    return visible
  }

  /** @param {number} dt */
  update (dt) {
    if (this.input.wasActionPressed('toggleNetworkView')) this.toggleNetworkView()
    this.overlay.update(dt)
    if (this._hideStepsTimer > 0) {
      this._hideStepsTimer -= dt
      if (this._hideStepsTimer <= 0) this.hud.setObjectives([])
    }
  }

  dispose () {
    this._offs.forEach((off) => off())
    this.overlay.dispose()
    this.hud.setObjectives([])
  }

  /** @private */
  _onState (to) {
    if (to === 'FREE_ROAM') this._renderSteps()
    else if (to === 'MENU') {
      this._step = undefined // re-announce the step when play starts again
      this.overlay.setVisible(false)
      this.hud.setObjectives([])
    }
  }

  /** The checklist's next step changed: navigation can lead to where it happens (Phase 11C). @private */
  _announceStep () {
    const next = this.firstStepsDone || this.isTutorialActive() ? null : (FIRST_STEPS.find((s) => !this.progress.hasFlag(STEP_FLAG(s.id)))?.id ?? null)
    if (next === this._step) return
    this._step = next
    this.events.emit('freeRoam:step', { id: next })
  }

  /** @private */
  _renderSteps () {
    this._announceStep()
    if (this.isTutorialActive()) return this.hud.setObjectives([]) // the tutorial card has the guide area (Phase 11F)
    if (this.firstStepsDone && !(this._hideStepsTimer > 0)) return this.hud.setObjectives([])
    this.hud.setObjectives(FIRST_STEPS.map((s) => ({
      text: promptFor(this.bindings, s.action, s.text),
      done: this.progress.hasFlag(STEP_FLAG(s.id))
    })), 'First steps')
  }

  /** Live text for a network label. @private */
  _describe (id) {
    if (id === 'internet') return { look: 'serving', text: `${formatRps(this.infra.demand())} in` }
    if (id === 'switchFront' || id === 'switchBack') return { look: 'neutral', text: 'network switch' }
    if (id === 'edgeRouter') return { look: 'neutral', text: 'splits web / app traffic' }
    if (id === 'firewall' || id === 'app') {
      const s = this.firewall?.stats()
      if (!s) return null
      if (id === 'app') return s.breaches ? { look: 'failed', text: `under attack · ${s.breaches} breach${s.breaches === 1 ? '' : 'es'}/min` } : { look: 'serving', text: 'safe' }
      const pct = (v) => (v === null ? '—' : `${Math.round(v)} %`)
      return { look: s.breaches ? 'failed' : 'serving', text: `legit ${pct(s.legitPct)} · blocked ${pct(s.blockedPct)}` }
    }
    const comp = id === 'databaseReplica' ? 'database' : id
    if (!INFRASTRUCTURE[comp]) return null
    const look = this.visuals.look(comp)
    const info = this.infra.info(comp)
    if (look === 'serving') {
      if (info.dropped > 0.5) return { look: 'overloaded', text: `overloaded · ${formatRps(info.throughput)}` }
      return { look, text: id === 'databaseReplica' ? 'in sync' : formatRps(info.throughput) }
    }
    return { look, text: look === 'idle' ? 'idle · no traffic' : look }
  }
}
