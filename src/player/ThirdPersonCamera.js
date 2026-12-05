import { Vector3 } from 'three'
import { placeCamera } from './cameraPlacement.js'
import { angleDelta, clamp, damp, dampAngle, dampFactor, wrapAngle } from '../utils/math.js'

const _forward = new Vector3()
const _focus = new Vector3()

/**
 * Third-person orbit camera that follows a target (the player).
 *
 * CG CONCEPT: Spherical coordinates.
 * The camera's position around the pivot is described by (radius, polar angle φ, azimuth θ),
 * not by x/y/z. Mouse X changes θ (yaw, orbit around the vertical axis), mouse Y changes the
 * elevation (pitch, here φ = 90° − pitch), the wheel changes the radius. Converting back:
 *   x = r·sinφ·sinθ,   y = r·cosφ,   z = r·sinφ·cosθ
 * (three's Vector3.setFromSpherical). Clamping pitch is trivial in this form and prevents
 * flipping over the top, where the "up" direction would become undefined.
 *
 * CG CONCEPT: The view matrix via lookAt.
 * `camera.lookAt(pivot)` builds the camera's orientation so its −Z axis points at the pivot. The
 * inverse of the camera's world matrix is the *view matrix*, which moves the whole world into
 * camera space before projection.
 *
 * Controls (keyboard-first; see config.input.bindings):
 *  - cameraLeft / cameraRight (Q / R, held): rotate around the player. The turn *rate* is
 *    damped toward ±keyTurnSpeed, so rotation eases in and eases out instead of snapping.
 *  - cameraReset (C, press): swing back behind the player's facing direction at the default
 *    pitch and distance (damped). Any manual rotation cancels the reset.
 *  - zoomIn / zoomOut (Z / X, held) and the wheel: exponential zoom (the same feel near and far) within
 *    `limits`; tiltUp / tiltDown (T / G, held): eased pitch rate like Q/R (Phase 11D).
 *  - optional mouse look (pointer lock).
 * View changes (presets, overview: player/CameraModes.js) call setView(): distance + `pitchGoal`, reached with
 * `transitionSharpness`; any manual pitch input takes over. Pushing against a limit calls `onLimit(kind)`.
 * Mouse rotation is applied immediately (smoothing mouse-look feels laggy); keyboard rotation, follow
 * position and zoom are exponentially damped.
 */
export class ThirdPersonCamera {
  /**
   * @param {object} opts
   * @param {import('three').PerspectiveCamera} opts.camera
   * @param {{ mouseDelta: {x:number,y:number}, wheelDelta: number, isActionDown(a: string): boolean,
   *   wasActionPressed(a: string): boolean }} opts.input the InputManager (or a test fake)
   * @param {import('three').Object3D} opts.target object to follow (its `position` is used)
   * @param {typeof import('../config.js').config.thirdPerson} opts.config
   * @param {typeof import('../config.js').config.input} opts.inputConfig sensitivity / invertY
   * @param {import('../physics/CollisionWorld.js').CollisionWorld} [opts.collision] keeps the camera out of walls
   */
  constructor ({ camera, input, target, config, inputConfig, collision = null }) {
    this.collision = collision
    this.camera = camera
    this.input = input
    this.target = target
    this.config = config
    this.inputConfig = inputConfig

    /** Orbit angle around the vertical axis. 0 = camera behind a player facing −Z. */
    this.yaw = config.startYaw
    /** Elevation angle; positive = camera above the pivot looking down. */
    this.pitch = config.startPitch
    this.distance = config.distance
    this.targetDistance = config.distance
    this.pivot = new Vector3()
    /** Current keyboard turn rate (rad/s), eased toward ±keyTurnSpeed. */
    this.keyTurnVelocity = 0
    /** True while the C-reset swing is in progress. */
    this.resetting = false
    /** Inspect focus point (W), or null. See focusOn(). */
    this.focus = null
    this._savedDistance = null
    /** Current zoom / tilt limits (the overview has its own). */
    this.limits = { minDistance: config.minDistance, maxDistance: config.maxDistance, minPitch: config.minPitch, maxPitch: config.maxPitch }
    /** Pitch the view is easing toward (preset / overview), or null. */
    this.pitchGoal = null
    this._introSharpness = null // set by introGlide while the spawn ease-in runs
    this.transitionSharpness = config.transitionSharpness ?? 7
    /** Reduce camera motion (Settings / OS): view changes, the C swing and inspect framing become near-instant. */
    this.reducedMotion = false
    this.keyTiltVelocity = 0
    /** Camera collision on/off (the overview flies above everything). */
    this.collisionEnabled = true
    /** Extra pitch that lifts the camera over a close obstacle instead of pulling it into the player. */
    this.lift = 0
    /** Called with 'zoomIn' | 'zoomOut' | 'tiltUp' | 'tiltDown' when a held key meets its limit (once per press). */
    this.onLimit = null
    this._limitHit = new Set()
    /** The chosen view (Settings → Camera view): where C returns to. */
    this.defaultView = { distance: config.distance, pitch: config.startPitch }

    this._goal = new Vector3()
    /** Distance actually used after camera collision (≤ distance). */
    this.collisionDistance = config.distance
    this.snap()
  }

  /** Jumps to the target immediately (spawn, respawn, level load), skipping damping. */
  snap () {
    this._pivotGoal(this.pivot)
    this.distance = this.targetDistance
    this.collisionDistance = this.distance
    this._place(0)
  }

  /** @param {number} dt seconds */
  update (dt) {
    const c = this.config
    const sensitivity = this.inputConfig.mouseSensitivity
    const { x, y } = this.input.mouseDelta

    const L = this.limits
    // Mouse right → view turns right (yaw decreases); mouse up (negative y) → look up (pitch decreases).
    this.yaw = wrapAngle(this.yaw - x * sensitivity)
    this.pitch = clamp(this.pitch + (this.inputConfig.invertY ? -y : y) * sensitivity, L.minPitch, L.maxPitch)

    // Keyboard tilt (T up = look up = pitch decreases; G down), eased like Q/R, scaled by the camera speed setting.
    const tilt = (this.input.isActionDown('tiltDown') ? 1 : 0) - (this.input.isActionDown('tiltUp') ? 1 : 0)
    this.keyTiltVelocity = damp(this.keyTiltVelocity, tilt * (c.keyTiltSpeed ?? 1.1) * (c.keyTurnSpeed / 2.2), c.keyTurnSharpness, dt)
    if (tilt === 0 && Math.abs(this.keyTiltVelocity) < 1e-3) this.keyTiltVelocity = 0
    if (tilt !== 0 || y !== 0) { this.pitchGoal = null; this._introSharpness = null } // manual pitch wins over a view transition
    const tilted = this.pitch + this.keyTiltVelocity * dt
    this.pitch = clamp(tilted, L.minPitch, L.maxPitch)
    this._limit('tiltUp', tilt < 0 && tilted <= L.minPitch)
    this._limit('tiltDown', tilt > 0 && tilted >= L.maxPitch)

    // Keyboard rotation: Q turns the view left (yaw increases), R right. The rate eases in/out.
    const turn = (this.input.isActionDown('cameraLeft') ? 1 : 0) - (this.input.isActionDown('cameraRight') ? 1 : 0)
    this.keyTurnVelocity = damp(this.keyTurnVelocity, turn * c.keyTurnSpeed, c.keyTurnSharpness, dt)
    if (turn === 0 && Math.abs(this.keyTurnVelocity) < 1e-3) this.keyTurnVelocity = 0
    this.yaw = wrapAngle(this.yaw + this.keyTurnVelocity * dt)

    if (this.input.wasActionPressed('cameraReset')) this.resetBehindTarget()
    if (this.resetting) {
      if (turn !== 0 || x !== 0 || y !== 0) {
        this.resetting = false // the player took manual control
      } else {
        const goalYaw = this._targetFacingYaw()
        const goalPitch = this.defaultView.pitch
        this.yaw = wrapAngle(dampAngle(this.yaw, goalYaw, this._sharp(c.resetSharpness), dt))
        this.pitch = damp(this.pitch, goalPitch, this._sharp(c.resetSharpness), dt)
        if (Math.abs(angleDelta(this.yaw, goalYaw)) < 1e-3 && Math.abs(this.pitch - goalPitch) < 1e-3) this.resetting = false
      }
    }

    if (this.focus) this._applyFocus(dt)

    // Zoom: wheel + Z/X held, exponential (each step is the same fraction of the distance, near or far).
    const zoom = (this.input.isActionDown('zoomOut') ? 1 : 0) - (this.input.isActionDown('zoomIn') ? 1 : 0)
    const wanted = this.targetDistance * Math.exp(this.input.wheelDelta * c.zoomPerPixel + zoom * (c.keyZoomRate ?? 1.1) * dt)
    this.targetDistance = clamp(wanted, L.minDistance, L.maxDistance)
    if (zoom !== 0 || this.input.wheelDelta !== 0) this._introSharpness = null // manual zoom ends the spawn glide
    this._limit('zoomIn', zoom < 0 && wanted <= L.minDistance)
    this._limit('zoomOut', zoom > 0 && wanted >= L.maxDistance)
    const glide = this._sharp(this._introSharpness ?? this.transitionSharpness)
    this.distance = damp(this.distance, this.targetDistance, this.pitchGoal === null && this._introSharpness === null ? c.zoomSharpness : glide, dt)
    if (this.pitchGoal !== null) {
      this.pitch = damp(this.pitch, this.pitchGoal, glide, dt)
      if (Math.abs(this.pitch - this.pitchGoal) < 1e-3) this.pitchGoal = null
    }
    if (this._introSharpness !== null && this.pitchGoal === null && Math.abs(this.distance - this.targetDistance) < 0.01) this._introSharpness = null

    this._pivotGoal(this._goal)
    // While inspecting, the orbit pivot slides toward the object so both the player and it are framed.
    if (this.focus) this._goal.lerp(_focus.set(this.focus.x, this.focus.y, this.focus.z), c.focusBlend)
    this.pivot.lerp(this._goal, dampFactor(this.focus ? this._sharp(c.focusSharpness) : c.followSharpness, dt))
    this._place(dt)
  }

  /**
   * Eases to a view (preset or overview): distance and pitch, keeping the yaw.
   * @param {{ distance: number, pitch: number }} view
   */
  setView ({ distance, pitch }) {
    this.targetDistance = clamp(distance, this.limits.minDistance, this.limits.maxDistance)
    this.pitchGoal = clamp(pitch, this.limits.minPitch, this.limits.maxPitch)
    this.resetting = false
    this._introSharpness = null
  }

  /**
   * Spawn ease-in (13.4): call right after `snap()`. The camera starts wider and higher than the chosen view and
   * glides into it, so entering play from the menu reads as one camera move instead of a cut. Skipped with
   * "Reduce camera motion". Any manual tilt or zoom takes over at once (as with every view transition).
   *
   * CG CONCEPT: frame-rate-independent exponential damping toward a goal (x += (goal − x)·(1 − e^(−λ·dt))),
   * the same smoothing as every other camera move; a lower λ gives the longer, softer arrival.
   * @param {{ distanceScale: number, pitchOffset: number, sharpness: number }} intro
   */
  introGlide ({ distanceScale, pitchOffset, sharpness }) {
    if (this.reducedMotion) return
    const L = this.limits
    const pitch = this.pitch
    this.distance = this.targetDistance * distanceScale
    this.collisionDistance = this.distance
    this.pitch = clamp(pitch + pitchOffset, L.minPitch, L.maxPitch)
    this.pitchGoal = pitch
    this._introSharpness = sharpness
    this._place(0)
  }

  /** Automatic camera moves are near-instant with reduced motion (~0.08 s instead of a glide). @private */
  _sharp (sharpness) {
    return this.reducedMotion ? Math.max(sharpness, this.config.reducedTransitionSharpness ?? 40) : sharpness
  }

  /** Edge-triggered limit feedback: once per key press. @private */
  _limit (kind, atLimit) {
    if (!atLimit) {
      if (!this.input.isActionDown(kind)) this._limitHit.delete(kind)
      return
    }
    if (this._limitHit.has(kind)) return
    this._limitHit.add(kind)
    this.onLimit?.(kind)
  }

  /**
   * Starts a smooth swing back behind the target at the default pitch and distance (key C).
   */
  resetBehindTarget () {
    this.resetting = true
    this.pitchGoal = null
    this._introSharpness = null
    this.targetDistance = this.defaultView.distance
  }

  /**
   * Inspect framing (W): swings the camera over the player's shoulder to look toward `point`, moves the
   * pivot partway to it and pulls in to `focusDistance`, all damped. `null` releases it: the previous
   * zoom comes back and the pivot glides back to the player. The player's own controls are disabled
   * while an inspect card is open (UIManager), so nothing fights the framing.
   * @param {{ x: number, y: number, z: number } | null} point
   */
  focusOn (point) {
    if (point) {
      this.focus = { x: point.x, y: point.y, z: point.z }
      this.resetting = false
      if (this._savedDistance === null) this._savedDistance = this.targetDistance
      this.targetDistance = this.config.focusDistance
    } else if (this.focus) {
      this.focus = null
      if (this._savedDistance !== null) this.targetDistance = this._savedDistance
      this._savedDistance = null
    }
  }

  /**
   * Debug panel: live tuning of feel parameters.
   * @param {import('../core/Debug.js').Debug} debug
   */
  addDebugControls (debug) {
    const folder = debug.addFolder('Camera')
    folder.add(this.inputConfig, 'mouseSensitivity', 0.0005, 0.006, 0.0001).name('sensitivity')
    folder.add(this.inputConfig, 'invertY').name('invert Y')
    folder.add(this, 'targetDistance', this.config.minDistance, this.config.maxDistance, 0.1).name('distance').listen()
    folder.add(this.config, 'pivotHeight', 0.5, 2.5, 0.05).name('pivot height')
    folder.add(this.config, 'followSharpness', 1, 40, 0.5).name('follow sharpness')
    folder.add(this.config, 'keyTurnSpeed', 0.5, 5, 0.1).name('Q/R turn speed (rad/s)')
    folder.add(this.config, 'keyTurnSharpness', 1, 30, 0.5).name('Q/R ease sharpness')
    folder.add(this.camera, 'fov', 40, 90, 1).name('field of view').onChange(() => this.camera.updateProjectionMatrix())
    const view = { yawDeg: 0, pitchDeg: 0 }
    folder.add(view, 'yawDeg').name('yaw°').listen().disable()
    folder.add(view, 'pitchDeg').name('pitch°').listen().disable()
    this._debugView = view
  }

  /**
   * Camera yaw that places the camera directly behind the target's facing direction.
   * The target faces −Z rotated by its quaternion; camera yaw θ looks along (−sinθ, −cosθ).
   * @private
   */
  _targetFacingYaw () {
    _forward.set(0, 0, -1).applyQuaternion(this.target.quaternion)
    return Math.atan2(-_forward.x, -_forward.z)
  }

  /**
   * Damps yaw/pitch toward an over-the-shoulder view of the focus point.
   * Camera yaw θ looks along (−sinθ, −cosθ), so looking along d = (dx, dz) means θ = atan2(−dx, −dz).
   * @private
   */
  _applyFocus (dt) {
    const c = this.config
    const dx = this.focus.x - this.target.position.x
    const dz = this.focus.z - this.target.position.z
    if (dx * dx + dz * dz < 1e-6) return
    const goalYaw = wrapAngle(Math.atan2(-dx, -dz) + c.focusYawOffset)
    this.yaw = wrapAngle(dampAngle(this.yaw, goalYaw, this._sharp(c.focusSharpness), dt))
    this.pitch = damp(this.pitch, c.focusPitch, this._sharp(c.focusSharpness), dt)
  }

  /** @private */
  _pivotGoal (out) {
    return out.copy(this.target.position).setY(this.target.position.y + this.config.pivotHeight)
  }

  /** Positions the camera (collision, lift): player/cameraPlacement.js. @private */
  _place (dt) {
    placeCamera(this, dt)
  }
}
