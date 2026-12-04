import { TUTORIAL_PRAISE, TUTORIAL_STEPS, TUTORIAL_TEXT } from '../content/tutorial.js'
import { angleDelta } from '../utils/math.js'

const DONE_FLAG = 'tutorial:done'
const PRAISE_TIME = 0.9 // s of "Nice!" before the next step
const HINT_AFTER = 18 // s on an action step before its hint appears
const WRONG_KEYS = ['inspect', 'toggleNetworkView', 'openSecurity', 'resourceInfo'] // W A S D

/**
 * First-time tutorial (Phase 11F): a step machine over content/tutorial.js. Action steps complete themselves
 * when the game sees the action (position, camera, events); information steps wait for Enter / Next.
 * Starts automatically the first time Free Roam starts (unless the player already finished the tutorial or the
 * first-steps list — experienced players aren't forced through it); Skip and Replay any time (pause menu, card).
 *
 *   'tutorial:started' {}
 *   'tutorial:step'   { index, total, step, phase, hint, praise, result }   (the card re-renders on it)
 *   'tutorial:ended'  { completed }
 */
export class Tutorial {
  /**
   * @param {object} opts
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {{ wasActionPressed: (a: string) => boolean }} opts.input
   * @param {{ position: { x: number, z: number }, grounded: boolean }} opts.player the PlayerController
   * @param {{ yaw: number, pitch: number, targetDistance: number }} opts.cameraRig
   * @param {import('../navigation/NavigationSystem.js').NavigationSystem} opts.nav
   * @param {{ hasFlag: (f: string) => boolean, setFlag: (f: string) => boolean, clearFlag?: (f: string) => void }} opts.progress
   * @param {() => boolean} [opts.hintsOn] Settings → Tutorial hints
   * @param {() => boolean} [opts.isBlocked] true while a challenge mission runs (it never starts then)
   */
  constructor ({ events, input, player, cameraRig, nav, progress, hintsOn = () => true, isBlocked = () => false }) {
    this.isBlocked = isBlocked
    this.events = events
    this.input = input
    this.player = player
    this.rig = cameraRig
    this.nav = nav
    this.progress = progress
    this.hintsOn = hintsOn
    this.steps = TUTORIAL_STEPS
    this.active = false
    this.index = 0
    this.result = null
    this._offs = [
      events.on('state:changed', ({ from, to }) => {
        if (to === 'FREE_ROAM' && from === 'MENU' && this.due) this.start()
        if (to === 'MENU') this.active = false
      }),
      events.on('camera:mode', ({ mode }) => this._signal('overview', mode)),
      events.on('panel:open', ({ id }) => { if (id === 'campus-map') this._signal('map', 'open') }),
      events.on('panel:close', ({ id }) => { if (id === 'campus-map') this._signal('map', 'close') }),
      events.on('nav:arrived', ({ id }) => { if (id === 'loadBalancer') this._signal('navigate', 'arrived') }),
      events.on('interact:inspect', ({ kind }) => { if (kind === 'resource') this._signal('inspect', 'done') }),
      events.on('traffic:probe', () => this._signal('request', 'sent')),
      events.on('traffic:answered', (e) => { this.result = { ok: true, ...e }; this._signal('result', 'done') }),
      events.on('traffic:blocked', (e) => { this.result = { ok: false, ...e }; this._signal('result', 'done') })
    ]
  }

  /** True once the tutorial was finished or skipped (persisted). */
  get completed () {
    return this.progress.hasFlag(DONE_FLAG)
  }

  /**
   * True when entering Free Roam from the menu will start the tutorial (new player, not finished or skipped).
   * Lets other guides stay quiet in the same frame, before 'tutorial:started' (Phase 11G, finding G1).
   */
  get due () {
    return !this.isBlocked() && !this.completed && !this.progress.hasFlag('firstSteps:done')
  }

  get step () {
    return this.steps[this.index]
  }

  /** Starts (or replays) from the first step. */
  start () {
    this.active = true
    this.result = null
    this.events.emit('tutorial:started', {}) // the first-steps guide steps aside (FreeRoamMode)
    this._enter(0)
  }

  /** Ends the tutorial early; it won't start again by itself. */
  skip () {
    if (!this.active) return
    this._end(false)
  }

  /** Information steps: continue / go back. */
  next () {
    if (!this.active || this._praise > 0) return
    if (this.index >= this.steps.length - 1) return this._end(true)
    this._enter(this.index + 1)
  }

  back () {
    if (!this.active || this.index === 0) return
    this._enter(this.index - 1)
  }

  /** @param {number} dt */
  update (dt) {
    if (!this.active) return
    if (this._praise > 0) {
      this._praise -= dt
      if (this._praise <= 0) this.next()
      return
    }
    const s = this.step
    if (s.kind === 'info') {
      if (this.input.wasActionPressed('confirm')) this.next()
      else if (this.input.wasActionPressed('back')) this.back()
      return
    }
    this._time += dt
    if (s.id === 'move' && WRONG_KEYS.some((a) => this.input.wasActionPressed(a))) this._hint(TUTORIAL_TEXT.wrongKeys)
    if (this._time > HINT_AFTER && !this._hinted && this.hintsOn()) this._hint(s.hint)
    if (this._detect(s)) this._complete()
  }

  dispose () {
    this._offs.forEach((off) => off())
  }

  /** @private */
  _enter (i) {
    this.index = i
    this._time = 0
    this._hinted = false
    this._praise = 0
    this.phase = null
    const p = this.player.position
    this._base = { x: p.x, z: p.z, yaw: this.rig.yaw, pitch: this.rig.pitch, dist: this.rig.targetDistance, turned: 0, jumped: false }
    this._hintText = null
    if (this.step.id === 'navigate') {
      this.rig.resetBehindTarget?.() // after the tilt practice, look along the floor again (the arrows are there)
      const ok = this.nav.setDestination('loadBalancer')
      if (!ok) this._hintText = TUTORIAL_TEXT.navOff
    }
    this._emit()
  }

  /** Is the current action step done? @private */
  _detect (s) {
    const b = this._base
    const p = this.player.position
    switch (s.id) {
      case 'move': return Math.hypot(p.x - b.x, p.z - b.z) >= 4
      case 'jump': if (!this.player.grounded) b.jumped = true; return b.jumped && this.player.grounded
      case 'rotate': b.turned += Math.abs(angleDelta(b.yaw, this.rig.yaw)); b.yaw = this.rig.yaw; return b.turned >= 1
      case 'zoom': return Math.abs(this.rig.targetDistance - b.dist) >= 1.5
      case 'tilt': return Math.abs(this.rig.pitch - b.pitch) >= 0.3
      case 'navigate': return this.phase === 'arrived' || Math.hypot(p.x + 24.4, p.z) < 2.6
      default: return this.phase === 'done' // overview, map, inspect, request, result (set by _signal)
    }
  }

  /** Event-driven progress for the current step. @private */
  _signal (stepId, what) {
    if (!this.active || this.step.id !== stepId || this._praise > 0) return
    if (stepId === 'overview') {
      if (what === 'overview') { this.phase = 'out'; this._hintText = TUTORIAL_TEXT.overviewBack; this._emit() } else if (this.phase === 'out') this.phase = 'done'
      return
    }
    if (stepId === 'map') {
      if (what === 'open') { this.phase = 'open'; this._hintText = TUTORIAL_TEXT.mapClose; this._emit() } else if (this.phase === 'open') this.phase = 'done'
      return
    }
    this.phase = what === 'arrived' ? 'arrived' : 'done'
  }

  /** @private */
  _complete () {
    this._praise = PRAISE_TIME
    this._emit(TUTORIAL_PRAISE[this.index % TUTORIAL_PRAISE.length])
  }

  /** @private */
  _hint (text) {
    if (!text || this._hintText === text) return
    this._hinted = true
    this._hintText = text
    this._emit()
  }

  /** @private */
  _end (completed) {
    this.active = false
    this.progress.setFlag(DONE_FLAG)
    this.progress.setFlag('tip:camera') // the tutorial covered the camera keys: no separate tip
    this.events.emit('tutorial:ended', { completed })
  }

  /** @private */
  _emit (praise = null) {
    this.events.emit('tutorial:step', {
      index: this.index, total: this.steps.length, step: this.step, phase: this.phase, hint: this._hintText, praise, result: this.result
    })
  }
}
