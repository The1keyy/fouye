import { Spherical, Vector3 } from 'three'
import { angleDelta, clamp, damp, dampAngle, dampFactor, wrapAngle } from '../utils/math.js'

const _forward = new Vector3()
const _direction = new Vector3()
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
 *  - optional mouse look (pointer lock) and wheel zoom.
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

    this._goal = new Vector3()
    this._spherical = new Spherical()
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

    // Mouse right → view turns right (yaw decreases); mouse up (negative y) → look up (pitch decreases).
    this.yaw = wrapAngle(this.yaw - x * sensitivity)
    this.pitch = clamp(this.pitch + (this.inputConfig.invertY ? -y : y) * sensitivity, c.minPitch, c.maxPitch)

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
        this.yaw = wrapAngle(dampAngle(this.yaw, goalYaw, c.resetSharpness, dt))
        this.pitch = damp(this.pitch, c.startPitch, c.resetSharpness, dt)
        if (Math.abs(angleDelta(this.yaw, goalYaw)) < 1e-3 && Math.abs(this.pitch - c.startPitch) < 1e-3) this.resetting = false
      }
    }

    if (this.focus) this._applyFocus(dt)

    if (this.input.wheelDelta) {
      this.targetDistance = clamp(this.targetDistance + this.input.wheelDelta * c.zoomPerPixel, c.minDistance, c.maxDistance)
    }
    this.distance = damp(this.distance, this.targetDistance, c.zoomSharpness, dt)

    this._pivotGoal(this._goal)
    // While inspecting, the orbit pivot slides toward the object so both the player and it are framed.
    if (this.focus) this._goal.lerp(_focus.set(this.focus.x, this.focus.y, this.focus.z), c.focusBlend)
    this.pivot.lerp(this._goal, dampFactor(this.focus ? c.focusSharpness : c.followSharpness, dt))
    this._place(dt)
  }

  /**
   * Starts a smooth swing back behind the target at the default pitch and distance (key C).
   */
  resetBehindTarget () {
    this.resetting = true
    this.targetDistance = this.config.distance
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
    this.yaw = wrapAngle(dampAngle(this.yaw, goalYaw, c.focusSharpness, dt))
    this.pitch = damp(this.pitch, c.focusPitch, c.focusSharpness, dt)
  }

  /** @private */
  _pivotGoal (out) {
    return out.copy(this.target.position).setY(this.target.position.y + this.config.pivotHeight)
  }

  /**
   * Converts (distance, pitch, yaw) around the pivot to a camera position + orientation, pulling the
   * camera in front of any obstacle.
   *
   * CG CONCEPT: Camera collision by ray casting.
   * A ray is cast from the pivot (the player's head) toward where the camera wants to be. If it hits
   * a collider closer than that, the camera is placed just in front of the hit (minus a padding so
   * the near clipping plane doesn't slice into the wall). Moving *in* happens instantly (never show
   * the inside of a wall, even for one frame); moving back *out* is damped so the camera doesn't
   * pop when an obstacle is passed.
   * @private
   * @param {number} dt seconds (0 = snap)
   */
  _place (dt) {
    const c = this.config
    this._spherical.set(1, Math.PI / 2 - this.pitch, this.yaw)
    _direction.setFromSpherical(this._spherical) // unit vector pivot → camera

    let allowed = this.distance
    if (this.collision) {
      const hit = this.collision.raycast(this.pivot, _direction, this.distance + c.collisionPadding)
      if (hit !== null) {
        allowed = Math.max(c.minCollisionDistance, hit - c.collisionPadding)
        this._recovering = true
      }
    }
    if (dt === 0 || allowed <= this.collisionDistance || !this._recovering) {
      this.collisionDistance = allowed // pull in instantly; normal zoom isn't damped twice
    } else {
      this.collisionDistance = damp(this.collisionDistance, allowed, c.collisionRecoverSharpness, dt)
      if (allowed - this.collisionDistance < 1e-3) {
        this.collisionDistance = allowed
        this._recovering = false
      }
    }

    const position = this.camera.position.copy(this.pivot).addScaledVector(_direction, this.collisionDistance)
    // Keep the camera above the floor when pitched upward.
    if (position.y < c.minHeight) position.y = c.minHeight
    this.camera.lookAt(this.pivot)
    if (this._debugView) {
      this._debugView.yawDeg = Math.round((this.yaw * 180) / Math.PI)
      this._debugView.pitchDeg = Math.round((this.pitch * 180) / Math.PI)
    }
  }
}
