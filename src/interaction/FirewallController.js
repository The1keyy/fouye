import { explainVerdict, OPEN_GATE_HINT, PRESETS, SANDBOX_START, TRAFFIC_TYPES } from '../content/firewall.js'
import { breachHelp } from '../content/learning.js'
import { ZONE_NAMES } from '../content/zones.js'
import { FUNCTIONS } from '../content/wayfinding.js'
import { AttackScheduler } from '../simulation/firewall/attackPatterns.js'
import { FirewallEngine, validateRule } from '../simulation/firewall/FirewallEngine.js'
import { SecurityConsole } from '../ui/panels/SecurityConsole.js'
import { Interactable } from './Interactable.js'

const WINDOW = 60 // s of history for the console's scores
const FEED_SIZE = 5
const SAVE_SECTION = 'sandbox'
const HINT_FLAG = 'hint:openFirewall'
const HINT_RANGE = 22 // m from the gate

/**
 * The firewall in Free Roam (Phase 8): glue between the pure FirewallEngine, the attack scheduler,
 * the traffic simulation (packets are judged when they reach the gate), the gate effects, the Security
 * Console and the pendant.
 *
 *  - S anywhere in play, or E at the gate, opens the Security Console (Firewall tab).
 *  - The rule list is saved (sandbox section of the save), so the player's configuration survives a reload.
 *  - Every decision at the gate is explained in plain words in the console's feed, and scored over the
 *    last minute: legitimate traffic delivered %, attacks blocked %.
 *  - Pendant: 'secure' (green) when legitimate traffic passes the player's rules, 'threat' (red) when an
 *    attack reaches the protected app — only near the security zone or while the console is open.
 */
export class FirewallController {
  /**
   * @param {object} opts
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {import('../core/InputManager.js').InputManager} opts.input
   * @param {import('../ui/UIManager.js').UIManager} opts.ui
   * @param {import('./InteractionSystem.js').InteractionSystem} opts.interaction
   * @param {import('./TrafficController.js').TrafficController} opts.traffic
   * @param {import('../visuals/FirewallGateFX.js').FirewallGateFX} opts.fx
   * @param {import('../utils/storage.js').Storage} opts.storage
   * @param {import('../core/Progress.js').Progress} [opts.progress] remembers one-time hints
   * @param {import('three').Vector3} opts.gatePoint where packets meet the gate (cable level)
   * @param {{ position: { x: number, z: number } }} opts.player
   * @param {() => boolean} opts.isPlaying
   * @param {Record<string, string[]>} opts.bindings
   * @param {{ feedbackRange: number, refreshHz: number }} opts.config
   */
  constructor ({ events, input, ui, interaction, traffic, fx, storage, progress = null, gatePoint, player, isPlaying, bindings, config }) {
    this.progress = progress
    this.events = events
    this.input = input
    this.ui = ui
    this.traffic = traffic
    this.fx = fx
    this.storage = storage
    this.gatePoint = gatePoint
    this.player = player
    this.isPlaying = isPlaying
    this.config = config
    this.history = [] // { t, malicious, allowed, breach }
    this.feed = []
    this.time = 0
    this._refresh = 0
    this._lastThreat = -10
    this._lastSecure = -10
    this._lastBreachToast = -10
    /** Challenge Mode (Phase 10): missions don't save over the sandbox rules, show no sandbox hints, and run their own waves. */
    this.saving = true
    this.hintsEnabled = true
    this.waveHandler = null

    const saved = storage.read()[SAVE_SECTION]?.firewallRules
    const start = Array.isArray(saved) && saved.every((r) => validateRule(r).length === 0) ? saved : PRESETS[SANDBOX_START].rules
    this.engine = new FirewallEngine({ rules: start })
    this.console = new SecurityConsole({
      ui, bindings, firewall: this.engine, onSendWave: () => this.sendWave(), getStats: () => this.stats()
    })
    const render = this.engine.onChange
    this.engine.onChange = () => { render?.(); this._save(); this.events.emit('firewall:rulesChanged', { byPlayer: this.ui.isShowing(this.console.id) }) }

    const sim = traffic.sim
    this.scheduler = new AttackScheduler({ spawn: ({ type, port }) => this._spawn(type, port), random: sim.random })
    sim.filters.set('firewall', (p) => this._judge(p))
    sim.onSecurity = (event, p) => this._onSecurity(event, p)

    this.gate = interaction.add(new Interactable({
      id: 'firewallGate',
      kind: 'console',
      name: 'Firewall gate',
      zone: 'security',
      x: gatePoint.x + 0.4,
      z: gatePoint.z - 0.8,
      footprint: 0.8,
      range: 2.4,
      markerHeight: 5.4,
      focus: { x: gatePoint.x + 0.4, y: 2.1, z: 0 },
      verbs: { interact: 'Open Firewall Console', inspect: true },
      purpose: FUNCTIONS.firewall,
      inspectInfo: {
        title: 'Firewall gate',
        subtitle: `Firewall · ${ZONE_NAMES.security}`,
        text: 'Every packet headed for the protected application crosses this gate. Your rules decide which pass (green ring) and which shatter (red burst). Open the console to change them.'
      }
    }))
    this._offs = [events.on('interact:use', ({ kind }) => { if (kind === 'console') this.openConsole() })]
  }

  openConsole () {
    this.ui.open(this.console)
    this.events.emit('firewall:consoleOpened', {})
  }

  /** Send test wave (console button / F inside the console). */
  sendWave () {
    if (this.waveHandler) return this.waveHandler()
    this.scheduler.wave()
    this.events.emit('firewall:wave', {})
    this.events.emit('hud:toast', { title: 'Test wave incoming', text: 'Visitors and attacks are heading for the gate.', kind: 'info', duration: 3 })
  }

  /** @param {number} dt */
  update (dt, elapsed) {
    this.time += dt
    if (this.isPlaying() && !this.ui.isOpen && this.input.wasActionPressed('openSecurity')) this.openConsole()
    if (this.isPlaying()) this._maybeHint()
    this.scheduler.update(dt)
    this.fx.update(dt, elapsed)
    while (this.history.length && this.history[0].t < this.time - WINDOW) this.history.shift()
    if (this.ui.isShowing(this.console.id)) {
      this._refresh -= dt
      if (this._refresh <= 0) {
        this._refresh = 1 / this.config.refreshHz
        this.console.refresh()
      }
    }
  }

  /** Scores and feed for the console (last minute). */
  stats () {
    const legit = this.history.filter((h) => !h.malicious)
    const attacks = this.history.filter((h) => h.malicious)
    return {
      legitPct: legit.length ? (100 * legit.filter((h) => h.allowed).length) / legit.length : null,
      blockedPct: attacks.length ? (100 * attacks.filter((h) => !h.allowed).length) / attacks.length : null,
      breaches: this.history.filter((h) => h.breach).length,
      feed: this.feed
    }
  }

  /** Clears the console's last-minute scores and feed (a mission's waves must not count in the sandbox). */
  clearStats () {
    this.history.length = 0
    this.feed.length = 0
  }

  /** @param {import('../core/Debug.js').Debug} debug */
  addDebugControls (debug) {
    const f = debug.addFolder('Firewall')
    f.add(this.scheduler, 'ambient').name('ambient attacks')
    f.add(this, 'sendWave').name('send test wave')
    f.add(this, 'openConsole').name('open console')
    f.close()
  }

  dispose () {
    this._offs.forEach((off) => off())
    this.traffic.sim.filters.delete('firewall')
    this.traffic.sim.onSecurity = null
    this.console.dispose()
    this.fx.dispose()
  }

  /** @private */
  _spawn (type, port) {
    const t = TRAFFIC_TYPES[type]
    this.traffic.sim.spawnSecurity(type, { protocol: t.protocol, port, source: t.source, malicious: t.malicious })
  }

  /** The gate's decision for one packet (called by the simulation on arrival). @private */
  _judge (p) {
    const verdict = this.engine.check(p.header)
    const rule = verdict.index >= 0 ? this.engine.rules[verdict.index] : null
    const allowed = verdict.action === 'ALLOW'
    const good = allowed !== p.header.malicious
    this.feed.unshift({ text: explainVerdict({ type: p.type, port: p.header.port }, verdict, rule), good })
    if (this.feed.length > FEED_SIZE) this.feed.length = FEED_SIZE
    p.verdictEntry = { t: this.time, malicious: p.header.malicious, allowed, breach: false }
    this.history.push(p.verdictEntry)
    this.events.emit('firewall:verdict', { type: p.type, malicious: p.header.malicious, allowed, text: this.feed[0].text })
    return allowed
  }

  /** Simulation events: allowed / denied at the gate, delivered / breach at the app. @private */
  _onSecurity (event, p) {
    if (event === 'allowed') this.fx.allow(this.gatePoint)
    else if (event === 'denied') this.fx.deny(this.gatePoint, { x: -1, z: 0 })
    const near = this.ui.isShowing(this.console.id) || Math.hypot(this.player.position.x - this.gatePoint.x, this.player.position.z - this.gatePoint.z) < this.config.feedbackRange
    if (event === 'breach') {
      if (p.verdictEntry) p.verdictEntry.breach = true
      if (!this.isPlaying()) return
      this.events.emit('firewall:breach', { type: p.type, near })
      if (near && this.time - this._lastThreat > 1) {
        this._lastThreat = this.time
        this.events.emit('security:indicator', { state: 'threat', duration: 2 })
      }
      if (near && this.time - this._lastBreachToast > 8) {
        this._lastBreachToast = this.time
        this.events.emit('hud:toast', { title: 'Attack got through', text: breachHelp(TRAFFIC_TYPES[p.type].label), kind: 'danger', duration: 7 })
      }
    } else if (event === 'delivered' && near && this.isPlaying() && this.time - this._lastThreat > 2.5 && this.time - this._lastSecure > 1.5) {
      this._lastSecure = this.time
      this.events.emit('security:indicator', { state: 'secure', duration: 1.6 })
    }
  }

  /** First visit near a wide-open gate: say what's wrong and how to fix it (once, persisted). @private */
  _maybeHint () {
    if (!this.hintsEnabled || !this.progress || this.progress.hasFlag(HINT_FLAG)) return
    if (Math.hypot(this.player.position.x - this.gatePoint.x, this.player.position.z - this.gatePoint.z) > HINT_RANGE) return
    if (!this.engine.rules.some((r) => r.action === 'ALLOW' && r.source === 'ANY' && r.port === 'ANY')) return
    this.progress.setFlag(HINT_FLAG)
    this.events.emit('security:warning', { source: 'firewall' })
    this.events.emit('hud:toast', { ...OPEN_GATE_HINT, kind: 'warning', duration: 8 })
  }

  /** @private */
  _save () {
    if (!this.saving) return
    this.storage.write(SAVE_SECTION, { ...(this.storage.read()[SAVE_SECTION] ?? {}), firewallRules: this.engine.toJSON() })
  }
}
