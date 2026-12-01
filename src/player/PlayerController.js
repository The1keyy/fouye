import { Quaternion, Vector3 } from 'three'
import { dampFactor } from '../utils/math.js'

const UP = new Vector3(0, 1, 0)
const _wish = new Vector3()
const _targetVelocity = new Vector3()
const _targetRotation = new Quaternion()

/**
 * Camera-relative character movement: turns the movement actions (arrow keys by default; see
 * `config.input.bindings`) + camera yaw into a velocity, integrates the
 * position, and turns the character toward where it's going.
 *
 * Owns the player's logical `position` and `orientation`. Player.js copies them onto the visible
 * model. Collision (Phase 3) will correct `position` after this update.
 *
 * CG CONCEPT: Coordinate spaces (local → world).
 * The input is expressed in the camera's *local* frame (↑ = "away from the camera"). Rotating that
 * vector by the camera's yaw around the world Y axis converts it into a *world-space* direction.
 * That's why ↑ always moves away from the camera, whichever way the camera faces.
 *
 * CG CONCEPT: Quaternion slerp.
 * Orientations are stored as quaternions, which avoid gimbal lock and interpolate cleanly.
 * Spherical linear interpolation (slerp) rotates along the shortest arc at a uniform angular rate,
 * so turning from facing north to facing south-east never takes the long way round.
 */
export class PlayerController {
  /**
   * @param {object} opts
   * @param {{ isActionDown(action: string): boolean }} opts.input the InputManager (or a test fake)
   * @param {() => number} opts.getCameraYaw yaw of the camera (radians)
   * @param {typeof import('../config.js').config.player} opts.config
   */
  constructor ({ input, getCameraYaw, config }) {
    this.input = input
    this.getCameraYaw = getCameraYaw
    this.config = config

    this.position = new Vector3(config.spawn.x, 0, config.spawn.z)
    this.velocity = new Vector3()
    /** Facing; identity = facing −Z. */
    this.orientation = new Quaternion()
    /** Horizontal speed this frame (m/s), used by the animation. */
    this.speed = 0
    this.sprinting = false
  }

  /** @param {number} dt seconds */
  update (dt) {
    const { input, config } = this
    const forward = (input.isActionDown('moveForward') ? 1 : 0) - (input.isActionDown('moveBack') ? 1 : 0)
    const strafe = (input.isActionDown('moveRight') ? 1 : 0) - (input.isActionDown('moveLeft') ? 1 : 0)

    // Local wish direction: +X = right, −Z = forward. Normalizing stops diagonals being √2 ≈ 1.41× faster.
    _wish.set(strafe, 0, -forward)
    const hasInput = _wish.lengthSq() > 0
    if (hasInput) _wish.normalize().applyAxisAngle(UP, this.getCameraYaw()) // local → world

    this.sprinting = hasInput && input.isActionDown('sprint')
    const maxSpeed = this.sprinting ? config.sprintSpeed : config.walkSpeed
    _targetVelocity.copy(_wish).multiplyScalar(maxSpeed)

    // Acceleration/friction as exponential damping of velocity toward the target (frame-rate independent).
    const sharpness = hasInput ? config.acceleration : config.deceleration
    this.velocity.lerp(_targetVelocity, dampFactor(sharpness, dt))
    if (!hasInput && this.velocity.lengthSq() < 1e-6) this.velocity.set(0, 0, 0)

    this.position.addScaledVector(this.velocity, dt)
    this.speed = Math.hypot(this.velocity.x, this.velocity.z)

    // Face the input direction (more responsive than facing the still-accelerating velocity).
    if (hasInput) {
      // Yaw that rotates the model's forward (−Z) onto the wish direction.
      _targetRotation.setFromAxisAngle(UP, Math.atan2(-_wish.x, -_wish.z))
      this.orientation.slerp(_targetRotation, dampFactor(config.turnSharpness, dt))
    }
  }

  /** Teleports (spawn/respawn) and stops all motion. */
  teleport (x, z) {
    this.position.set(x, 0, z)
    this.velocity.set(0, 0, 0)
    this.speed = 0
  }
}
