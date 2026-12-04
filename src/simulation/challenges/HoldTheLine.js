import { CHALLENGE_TEXT, L2_TEXT } from '../../content/challenges.js'
import { COMPONENTS } from '../infrastructure/CloudInfrastructure.js'
import { PRESETS } from '../../content/firewall.js'
import { waveSchedule } from '../firewall/attackPatterns.js'
import { Mission } from './Mission.js'
import { scoreHoldTheLine } from './scoring.js'

const REACH = 9 // m from the gate that counts as "at the firewall"
const WAVE_TIMEOUT = 20 // s: a wave is judged when every packet was decided, or after this long

/**
 * Level 2 — Hold the Line (GAME_DESIGN §5.2). Uses the existing firewall: the rule engine judges every packet at
 * the gate, the scheduler sends the traffic, the console edits the rules.
 *   reach the gate → watch an unscored wave walk through the wide-open rules → open the console → hold waves 1–3.
 *
 * A wave is held when ≥ passPct % of the legitimate packets got in AND ≥ passPct % of the attacks were blocked,
 * so blocking everything never passes (visitors and admins must still get in). A wave that isn't held explains
 * why with the first wrong decision, and counts as a failed test; `maxStrikes` failed tests end the mission.
 * The sandbox's ambient traffic is off during the mission, so only the mission's packets are counted.
 *
 * services: { firewall: { engine, scheduler, waveHandler }, infra, gate: { x, z }, player: { position }, isConsoleOpen() }
 */
export class HoldTheLine extends Mission {
  setup () {
    const fw = this.services.firewall
    for (const id of Object.keys(COMPONENTS)) this.services.infra?.setStatus(id, 'online') // "the website is back"
    fw.engine.setRules(PRESETS.open.rules)
    fw.scheduler.ambient = false
    fw.scheduler.queue.length = 0
    fw.waveHandler = () => this.sendWave()
    this.wave = null // the wave in flight: { n, scored, total, judged, legit, legitIn, attacks, blocked, wrong, t }
    this.lastWave = null
  }

  /** F in play, or Send test wave in the console. @returns {boolean} */
  execute () {
    if (this.isCurrent('console')) return false // F before the console is open: just a test request
    return /^wave/.test(this.objective?.id ?? '') ? (this.sendWave(), true) : false
  }

  /** Starts the next scored wave (only while a wave objective is current). */
  sendWave () {
    const id = this.objective?.id ?? ''
    if (!/^wave\d$/.test(id)) return
    if (this.wave) return this.emit('hud:toast', { title: L2_TEXT.waitWave, text: '', kind: 'info', duration: 2.5 })
    this._launch(Number(id.slice(4)), true)
  }

  onEvent (type, e) {
    if (type === 'firewall:verdict' && this.wave) this._count(e)
    if (type === 'firewall:consoleOpened' && this.isCurrent('console')) this.complete('console')
  }

  tick (dt) {
    const { gate, player } = this.services
    if (this.isCurrent('reach') && Math.hypot(player.position.x - gate.x, player.position.z - gate.z) < REACH) {
      this.complete('reach')
      this.emit('hud:toast', { ...L2_TEXT.demo, kind: 'warning', duration: 5 })
      this._launch(1, false) // the unscored demo wave
    }
    if (this.isCurrent('console') && this.services.isConsoleOpen()) this.complete('console')
    const w = this.wave
    if (!w) return
    w.t += dt
    this.setProgress(w.scored ? L2_TEXT.waveProgress(w.n, w.legitIn, w.blocked) : '')
    if (w.judged >= w.total || w.t > WAVE_TIMEOUT) this._judge()
  }

  onObjective (id) {
    if (/^wave\d$/.test(id ?? '')) this.setProgress(L2_TEXT.waveIdle(Number(id.slice(4))))
  }

  score () {
    const last = this.lastWave
    const metrics = { lastLegitPct: last?.legitPct ?? 0, lastBlockedPct: last?.blockedPct ?? 0, rules: this.services.firewall.engine.rules.length }
    return { ...scoreHoldTheLine(metrics, this.config, this.def.stars), metrics }
  }

  dispose () {
    this.services.firewall.waveHandler = null
  }

  /** @private */
  _launch (n, scored) {
    const list = waveSchedule(n)
    this.wave = { n, scored, total: list.length, judged: 0, legit: 0, legitIn: 0, attacks: 0, blocked: 0, wrong: null, t: 0 }
    this.services.firewall.scheduler.queueAll(list)
    if (scored) this.emit('hud:toast', { ...L2_TEXT.waveStart(n), kind: 'info', duration: 3 })
  }

  /** @private */
  _count ({ malicious, allowed, text }) {
    const w = this.wave
    w.judged++
    if (malicious) { w.attacks++; if (!allowed) w.blocked++ } else { w.legit++; if (allowed) w.legitIn++ }
    if (!w.wrong && allowed === malicious) w.wrong = text // first wrong decision: the example in the explanation
  }

  /** @private */
  _judge () {
    const w = this.wave
    this.wave = null
    this.setProgress('')
    if (!w.scored) {
      this.complete('demo')
      this.emit('hud:toast', { ...L2_TEXT.demoDone(w.attacks - w.blocked), kind: 'danger', duration: 7 })
      return
    }
    const legitPct = w.legit ? (100 * w.legitIn) / w.legit : 100
    const blockedPct = w.attacks ? (100 * w.blocked) / w.attacks : 100
    const pass = this.config.passPct
    if (legitPct >= pass && blockedPct >= pass) {
      this.lastWave = { n: w.n, legitPct, blockedPct }
      this.emit('hud:toast', { ...L2_TEXT.passed(w.n, legitPct, blockedPct), kind: 'success', duration: 5 })
      this.complete(`wave${w.n}`)
      if (w.n >= this.config.waves) this.finish(true, [L2_TEXT.passed(w.n, legitPct, blockedPct).text])
      return
    }
    const reason = legitPct < pass ? L2_TEXT.tooStrict(legitPct, w.wrong ?? '') : L2_TEXT.tooOpen(blockedPct, w.wrong ?? '')
    const left = this.strike(reason)
    if (left > 0) this.emit('hud:toast', { title: L2_TEXT.waveFailed(w.n), text: `${reason} ${CHALLENGE_TEXT.strikes(left)}`, kind: 'danger', duration: 10 })
  }
}
