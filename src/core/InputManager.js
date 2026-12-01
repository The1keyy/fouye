/**
 * Centralized, configurable keyboard + mouse input.
 *
 * ACTIONS, NOT KEYS. Gameplay code asks about *actions* ('moveForward', 'interact', 'cameraLeft'…).
 * The action → key mapping lives in one place (`config.input.bindings`) and can be changed at runtime
 * with `setBindings()` (a Settings rebinding screen later). No system hard-codes a key code.
 *
 * TWO KINDS OF QUERIES
 *   isActionDown(action)      → continuous/held controls (movement, sprint, camera rotation)
 *   wasActionPressed(action)  → single-press controls (interact, inspect, toggles). True for exactly
 *                               one frame per physical press; OS key-repeat is ignored.
 * Every key has its own state, so held movement and single-press actions work at the same time
 * (e.g. running with ↑ + Shift while tapping E).
 *
 * FRAME MODEL. Browser events arrive at random times between frames. They're accumulated, and
 * `update()` (registered first in the Loop) publishes them as this frame's stable values. Every
 * system therefore sees identical input for the whole frame.
 *
 * SAFETY
 *   - keys use `KeyboardEvent.code` (physical position), so the layout survives AZERTY/QWERTZ
 *   - while typing in an <input>/<textarea>/<select>/contenteditable, gameplay ignores keys, and
 *     focusing such a field releases held keys
 *   - window blur / hidden tab releases all keys (no stuck movement after alt-tab)
 *   - browser defaults (scrolling on arrows/Space, focus change on Tab) are blocked for bound keys
 *     only while gameplay input is enabled, so menus keep normal keyboard behavior
 *
 * MOUSE (optional). With `config.mouseLook`, clicking the canvas captures the pointer (pointer lock)
 * and mouse motion orbits the camera; Esc releases it. Keyboard camera control (Q/R/C) works
 * without the mouse.
 *
 * Event targets are injectable so the logic is unit tested in Node without a browser.
 */
export class InputManager {
  /**
   * @param {object} opts
   * @param {HTMLElement} opts.element element that captures the pointer (the canvas)
   * @param {typeof import('../config.js').config.input} opts.config bindings, mouseLook, maxMouseDelta
   * @param {import('./EventBus.js').EventBus} [opts.events] emits 'input:pointerlock' { locked }
   * @param {EventTarget} [opts.keyTarget=window] receives key, blur and focusin events
   * @param {Document} [opts.doc=document] receives mouse moves, pointer-lock and visibility events
   */
  constructor ({ element, config, events = null, keyTarget = globalThis.window, doc = globalThis.document }) {
    this.element = element
    this.config = config
    this.events = events
    this.keyTarget = keyTarget
    this.doc = doc

    /** When false (a UI panel is open, game paused…), gameplay input is ignored and keys are released. */
    this.enabled = true
    this.locked = false

    this._down = new Set()
    this._pressedAcc = new Set()
    this._releasedAcc = new Set()
    this._pressed = new Set()
    this._released = new Set()
    this._mouseAcc = { x: 0, y: 0 }
    this._wheelAcc = 0

    /** Mouse movement this frame (pixels); always 0 unless mouse look is active. */
    this.mouseDelta = { x: 0, y: 0 }
    /** Wheel movement this frame (pixels). */
    this.wheelDelta = 0

    this.setBindings(config.bindings)

    this._listeners = [
      [keyTarget, 'keydown', (e) => this._onKeyDown(e)],
      [keyTarget, 'keyup', (e) => this._onKeyUp(e)],
      [keyTarget, 'blur', () => this.releaseAllKeys()],
      [keyTarget, 'focusin', (e) => { if (isTextEntry(e.target)) this.releaseAllKeys() }],
      [doc, 'visibilitychange', () => { if (doc.hidden) this.releaseAllKeys() }],
      [doc, 'mousemove', (e) => this._onMouseMove(e)],
      [doc, 'pointerlockchange', () => this._onPointerLockChange()],
      [doc, 'pointerlockerror', () => console.debug('[Input] pointer lock request was refused (try clicking again)')],
      [element, 'click', () => { if (this.config.mouseLook) this.requestPointerLock() }],
      [element, 'wheel', (e) => this._onWheel(e), { passive: false }]
    ]
    for (const [target, type, handler, options] of this._listeners) target.addEventListener(type, handler, options)
  }

  /**
   * Replaces the action → key-codes map (e.g. from a rebinding screen).
   * @param {Record<string, string[]>} bindings
   */
  setBindings (bindings) {
    this.bindings = bindings
    // Keys whose browser default must be suppressed during gameplay: every bound key except Escape
    // (Esc must keep releasing pointer lock / closing browser UI).
    this._gameKeys = new Set(Object.values(bindings).flat().filter((code) => code !== 'Escape'))
  }

  /** Converts accumulated events into this frame's values. Must run first in the frame. */
  update () {
    swap(this._pressed, this._pressedAcc)
    swap(this._released, this._releasedAcc)
    this.mouseDelta.x = this._mouseAcc.x
    this.mouseDelta.y = this._mouseAcc.y
    this._mouseAcc.x = this._mouseAcc.y = 0
    this.wheelDelta = this._wheelAcc
    this._wheelAcc = 0
    if (this._debugView) this._refreshDebugView()
  }

  /* ----- action queries (use these in gameplay code) ----- */

  /** True while any key bound to `action` is held (continuous controls). */
  isActionDown (action) {
    return this._codes(action).some((code) => this._down.has(code))
  }

  /** True only in the frame a key bound to `action` went down (single-press controls). */
  wasActionPressed (action) {
    return this._codes(action).some((code) => this._pressed.has(code))
  }

  /** True only in the frame a key bound to `action` was released. */
  wasActionReleased (action) {
    return this._codes(action).some((code) => this._released.has(code))
  }

  /** −1, 0 or +1 from two opposing actions, e.g. actionAxis('moveBack', 'moveForward'). Both held → 0. */
  actionAxis (negativeAction, positiveAction) {
    return (this.isActionDown(positiveAction) ? 1 : 0) - (this.isActionDown(negativeAction) ? 1 : 0)
  }

  /* ----- raw key queries (debugging, rebinding UI) ----- */

  /** @param {string} code e.g. 'ArrowUp', 'ShiftLeft', 'KeyE' */
  isDown (code) {
    return this._down.has(code)
  }

  wasPressed (code) {
    return this._pressed.has(code)
  }

  /** Codes currently held (for debugging). */
  get keysDown () {
    return [...this._down]
  }

  /* ----- pointer lock (optional mouse look) ----- */

  /** Asks the browser to capture the mouse. Only works inside a user gesture (e.g. a click). */
  requestPointerLock () {
    if (!this.enabled || this.locked || !this.element.requestPointerLock) return
    try {
      // Modern browsers return a Promise (rejects e.g. if Esc was pressed < ~1 s ago); older ones return undefined.
      const result = this.element.requestPointerLock()
      result?.catch?.(() => console.debug('[Input] pointer lock request was refused (try clicking again)'))
    } catch (error) {
      console.debug('[Input] pointer lock unavailable:', error)
    }
  }

  exitPointerLock () {
    if (this.locked) this.doc.exitPointerLock?.()
  }

  /** Turns optional mouse look on/off (Settings in Phase 5). Turning it off releases the pointer. */
  setMouseLook (enabled) {
    this.config.mouseLook = enabled
    if (!enabled) this.exitPointerLock()
  }

  /**
   * Enables/disables gameplay input (UI panels and pause will disable it). Disabling releases held
   * keys, so the player doesn't keep walking with a panel open, and restores browser defaults
   * (Tab/Space/arrows work normally inside menus).
   */
  setEnabled (enabled) {
    this.enabled = enabled
    if (!enabled) {
      this.releaseAllKeys()
      this._mouseAcc.x = this._mouseAcc.y = 0
      this._wheelAcc = 0
    }
  }

  /** Treats every held key as released (blur, hidden tab, typing, input disabled). */
  releaseAllKeys () {
    for (const code of this._down) this._releasedAcc.add(code)
    this._down.clear()
  }

  /**
   * Debug readout: lock state, last non-zero mouse/wheel delta, held keys and active actions.
   * @param {import('./Debug.js').Debug} debug
   */
  addDebugControls (debug) {
    const view = { locked: false, mouseX: 0, mouseY: 0, wheel: 0, keys: '', actions: '' }
    const folder = debug.addFolder('Input')
    folder.add(this.config, 'mouseLook').name('mouse look (optional)').onChange((v) => this.setMouseLook(v))
    for (const key of Object.keys(view)) folder.add(view, key).listen().disable()
    this._debugView = view
  }

  dispose () {
    this.exitPointerLock()
    for (const [target, type, handler, options] of this._listeners) target.removeEventListener(type, handler, options)
    this._listeners = []
  }

  /** @private */
  _codes (action) {
    const codes = this.bindings[action]
    if (!codes) throw new Error(`InputManager: unknown action '${action}'`)
    return codes
  }

  /** @private */
  _refreshDebugView () {
    const v = this._debugView
    v.locked = this.locked
    if (this.mouseDelta.x || this.mouseDelta.y) { v.mouseX = this.mouseDelta.x; v.mouseY = this.mouseDelta.y }
    if (this.wheelDelta) v.wheel = this.wheelDelta
    v.keys = this.keysDown.join(' ')
    v.actions = Object.keys(this.bindings).filter((a) => this.isActionDown(a)).join(' ')
  }

  /** @private */
  _onKeyDown (e) {
    if (!this.enabled || isTextEntry(e.target)) return
    if (!e.repeat && !this._down.has(e.code)) this._pressedAcc.add(e.code)
    this._down.add(e.code)
    // Stop scrolling (arrows/Space) and focus moves (Tab) during gameplay. Shortcuts (Cmd/Ctrl/Alt+…) are untouched.
    if (this._gameKeys.has(e.code) && !e.metaKey && !e.ctrlKey && !e.altKey) e.preventDefault()
  }

  /** @private */
  _onKeyUp (e) {
    // Always process key-up, even when disabled or typing, so no key can stay "held".
    if (this._down.delete(e.code)) this._releasedAcc.add(e.code)
  }

  /** @private */
  _onMouseMove (e) {
    if (!this.enabled || !this.locked) return
    // Some browser/OS combinations occasionally report a huge bogus jump (e.g. right after locking).
    // A real hand can't move hundreds of pixels within a single event, so such samples are dropped.
    const max = this.config.maxMouseDelta
    if (Math.abs(e.movementX) > max || Math.abs(e.movementY) > max) return
    this._mouseAcc.x += e.movementX
    this._mouseAcc.y += e.movementY
  }

  /** @private */
  _onWheel (e) {
    e.preventDefault() // the page must not scroll or zoom
    if (!this.enabled) return
    // deltaMode: 0 = pixels, 1 = lines (Firefox mouse wheels), 2 = pages. Normalize to pixels.
    const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 800 : 1
    this._wheelAcc += e.deltaY * scale
  }

  /** @private */
  _onPointerLockChange () {
    this.locked = this.doc.pointerLockElement === this.element
    this._mouseAcc.x = this._mouseAcc.y = 0 // discard motion recorded during the transition
    this.events?.emit('input:pointerlock', { locked: this.locked })
  }
}

/** True if the event target is a place where the user is typing (configuration consoles later). */
function isTextEntry (target) {
  if (!target) return false
  if (target.isContentEditable) return true
  return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT'
}

/** Moves the contents of `from` into `to` without allocating. */
function swap (to, from) {
  to.clear()
  for (const value of from) to.add(value)
  from.clear()
}
