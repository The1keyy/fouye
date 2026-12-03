/**
 * Camera views (Phase 11D): the three presets (Close / Standard / Wide, chosen in Settings; C returns to the
 * chosen one) and the Overview (V): an elevated view of the surroundings with its own zoom and tilt range.
 *
 *   V in play          normal ⇄ overview (the previous distance and angle come back on exit; the yaw is kept,
 *                      so "forward" stays where it was while you looked around)
 *   C in overview      leaves it, then the usual reset behind the player runs
 *   W (inspect)        leaves it so the inspect framing works; the overview distance is not restored afterwards
 *   back to the menu   leaves it immediately
 *
 * Emits 'camera:mode' { mode: 'normal' | 'overview' }. Runs before the camera rig each frame (same input frame).
 * The overview turns camera collision off: from ~30 m up the camera is above every building, and pulling it
 * in toward the player would defeat the point of the view.
 */
export class CameraModes {
  /**
   * @param {object} opts
   * @param {import('./ThirdPersonCamera.js').ThirdPersonCamera} opts.rig
   * @param {{ wasActionPressed: (a: string) => boolean }} opts.input
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {typeof import('../config.js').config.thirdPerson} opts.config
   */
  constructor ({ rig, input, events, config }) {
    this.rig = rig
    this.input = input
    this.events = events
    this.config = config
    this.mode = 'normal'
    this.preset = 'standard'
    this._normalLimits = { ...rig.limits }
    this._saved = null
    this._offs = [
      events.on('state:changed', ({ to }) => { if (to === 'MENU') this.exitOverview({ animate: false }) }),
      events.on('interact:inspect', () => { if (this.mode === 'overview') this.exitOverview({ keepFocus: true }) })
    ]
  }

  get overview () {
    return this.mode === 'overview'
  }

  /**
   * Chooses the default view (Settings → Camera view). Eases to it now unless `animate` is false.
   * @param {'close'|'standard'|'wide'} name
   * @param {{ distance?: number, animate?: boolean }} [opts] distance overrides the preset's (the slider)
   */
  setPreset (name, { distance, animate = true } = {}) {
    const p = this.config.presets[name] ?? this.config.presets.standard
    this.preset = this.config.presets[name] ? name : 'standard'
    this.rig.defaultView = { distance: distance ?? p.distance, pitch: p.pitch }
    if (this.mode === 'overview') this._saved = this.rig.defaultView // applied when the overview ends
    else if (animate) this.rig.setView(this.rig.defaultView)
  }

  /** V: overview on / off. */
  toggleOverview () {
    if (this.mode === 'overview') this.exitOverview()
    else this.enterOverview()
  }

  enterOverview () {
    if (this.mode === 'overview') return
    const rig = this.rig
    this._saved = { distance: rig.targetDistance, pitch: rig.pitchGoal ?? rig.pitch }
    this._normalLimits = { ...rig.limits }
    rig.focusOn(null)
    const o = this.config.overview
    rig.limits = { minDistance: o.minDistance, maxDistance: o.maxDistance, minPitch: o.minPitch, maxPitch: o.maxPitch }
    rig.collisionEnabled = false
    rig.setView(o)
    this.mode = 'overview'
    this.events.emit('camera:mode', { mode: 'overview' })
  }

  /**
   * @param {{ animate?: boolean, keepFocus?: boolean }} [opts] keepFocus: an inspect framing has just started
   */
  exitOverview ({ animate = true, keepFocus = false } = {}) {
    if (this.mode !== 'overview') return
    const rig = this.rig
    rig.limits = { ...this._normalLimits }
    rig.collisionEnabled = true
    const back = this._saved ?? rig.defaultView
    if (keepFocus) {
      rig._savedDistance = back.distance // after the inspect card closes, zoom back to the pre-overview distance
      rig.pitchGoal = null
    } else if (animate) {
      rig.setView(back)
    } else {
      rig.targetDistance = back.distance
      rig.pitch = back.pitch
      rig.pitchGoal = null
      rig.snap()
    }
    this._saved = null
    this.mode = 'normal'
    this.events.emit('camera:mode', { mode: 'normal' })
  }

  /** Reads V (and C while in the overview) before the rig updates. */
  update () {
    if (this.input.wasActionPressed('overview')) this.toggleOverview()
    if (this.mode === 'overview' && this.input.wasActionPressed('cameraReset')) this.exitOverview()
  }

  dispose () {
    this._offs.forEach((off) => off())
  }
}
