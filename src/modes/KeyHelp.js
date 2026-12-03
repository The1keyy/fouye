import { keyLabel } from '../content/controls.js'
import { keyHelpText } from '../content/learning.js'

/** The left-hand action keys new players often press to walk (W A S D). */
const ACTION_KEYS = ['inspect', 'toggleNetworkView', 'openSecurity', 'resourceInfo']
const WINDOW = 1.5 // s: two different action keys this close together while standing still = trying to walk
const STILL_SPEED = 0.3 // m/s
const WRONG_KEYS_COOLDOWN = 30 // s between two "move with the arrow keys" hints
const WRONG_KEYS_MAX = 3 // per session
const NOTHING_COOLDOWN = 12 // s between two "nothing to inspect here" notes

/**
 * Contextual key help in Free Roam (Phase 11F.6; HCI: error prevention, help users recover from errors).
 * - Pressing two different W/A/S/D actions within 1.5 s while standing still, or W twice with nothing to
 *   inspect, is read as "trying to walk with WASD" → 'Move with the arrow keys ↑ ↓ ← →' (rate-limited).
 * - W with nothing in reach → 'Nothing to inspect here' + how to find something (rate-limited).
 * Silent while the tutorial runs (it has its own hints). Emits only 'hud:toast'.
 */
export class KeyHelp {
  /**
   * @param {object} opts
   * @param {{ wasActionPressed: (a: string) => boolean }} opts.input
   * @param {{ emit: Function }} opts.events
   * @param {{ speed: number }} opts.player
   * @param {() => object|null} opts.getTarget the current interaction target
   * @param {Record<string, string[]>} opts.bindings
   * @param {() => boolean} [opts.isTutorialActive]
   */
  constructor ({ input, events, player, getTarget, bindings, isTutorialActive = () => false }) {
    this.input = input
    this.events = events
    this.player = player
    this.getTarget = getTarget
    this.isTutorialActive = isTutorialActive
    this.text = keyHelpText((action) => keyLabel(bindings[action]?.[0] ?? '?'))
    this.time = 0
    this.recent = [] // { action, t } presses of action keys while standing still with nothing targeted
    this.lastWrong = -Infinity
    this.wrongCount = 0
    this.lastNothing = -Infinity
  }

  update (dt) {
    this.time += dt
    if (this.isTutorialActive()) return
    const still = this.player.speed < STILL_SPEED
    const target = this.getTarget()
    for (const action of ACTION_KEYS) {
      if (!this.input.wasActionPressed(action)) continue
      if (action === 'inspect' && !target) this._nothingHere()
      if (still && !target) this.recent.push({ action, t: this.time })
    }
    this.recent = this.recent.filter((p) => this.time - p.t <= WINDOW)
    const distinct = new Set(this.recent.map((p) => p.action)).size
    const doubleW = this.recent.filter((p) => p.action === 'inspect').length >= 2
    if ((distinct >= 2 || doubleW) && this.time - this.lastWrong >= WRONG_KEYS_COOLDOWN && this.wrongCount < WRONG_KEYS_MAX) {
      this.lastWrong = this.time
      this.wrongCount++
      this.recent.length = 0
      this.events.emit('hud:toast', { ...this.text.wrongKeys, kind: 'info', duration: 6 })
    }
  }

  dispose () {}

  /** @private */
  _nothingHere () {
    if (this.time - this.lastNothing < NOTHING_COOLDOWN || this.time - this.lastWrong < 2) return
    this.lastNothing = this.time
    this.events.emit('hud:toast', { ...this.text.nothingHere, kind: 'info', duration: 4 })
  }
}
