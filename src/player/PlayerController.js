import { Quaternion, Vector3 } from 'three'
import { dampFactor } from '../utils/math.js'

const UP = new Vector3(0, 1, 0)
const _wish = new Vector3()
const _targetVelocity = new Vector3()
const _targetRotation = new Quaternion()

/**
 * Character movement logic (no rendering, no animation): turns movement actions + camera yaw into
 * a velocity, moves through the CollisionWorld, applies gravity and jumping, and turns the
 * character toward where it's going.
 *
 * Owns the player's logical `position` (feet), `velocity`, `orientation` and ground state.
 * Player.js copies them onto the visible model and feeds them to the animator.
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
 *
 * CG CONCEPT: Numerical integration of motion.
 * Horizontal motion integrates a damped velocity (position += velocity·dt), which is frame-rate
 * independent to within a few percent (tested at 30 vs 144 Hz). Vertical motion under constant
 * gravity uses the exact kinematic step y += v·dt + ½·a·dt², so jump arcs are identical at any frame rate.
 */
export class PlayerController {
  /**
   * @param {object} opts
   * @param {{ isActionDown(a: string): boolean, wasActionPressed(a: string): boolean }} opts.input
   * @param {() => number} opts.getCameraYaw yaw of the camera (radians)
   * @param {typeof import('../config.js').config.player} opts.config
   * @param {import('../physics/CollisionWorld.js').CollisionWorld} [opts.collision] omit for a flat floor at y = 0
   */
  constructor ({ input, getCameraYaw, config, collision = null }) {
    this.input = input
    this.getCameraYaw = getCameraYaw
    this.config = config
    this.collision = collision

    this.position = new Vector3(config.spawn.x, 0, config.spawn.z)
    this.velocity = new Vector3() // x/z horizontal; y vertical
    /** Facing; identity = facing −Z. */
    this.orientation = new Quaternion()
    /** Horizontal speed this frame (m/s), used by the animation. */
    this.speed = 0
    this.sprinting = false

    this.grounded = true
    /** True only on the frame the jump started / the feet touched down. */
    this.justJumped = false
    this.justLanded = false
    this.respawned = false
    /** Downward speed at the moment of landing (m/s), for landing animation/sound. */
    this.landingSpeed = 0

    this._coyoteTimer = 0
    this._jumpBufferTimer = 0
    this._body = { radius: config.radius, height: config.height, stepHeight: config.stepHeight }
  }

  /**
   * CG CONCEPT: Projectile kinematics.
   * Under constant gravity g, a launch speed v reaches its apex when v − g·t = 0, at height
   * h = v² / 2g. Solving for v gives the launch speed for a desired jump height: v = √(2·g·h).
   * Designing by *height* rather than speed keeps the jump reaching the same ledge whatever gravity is.
   */
  get jumpSpeed () {
    return Math.sqrt(2 * this.config.gravity * this.config.jumpHeight)
  }

  /** @param {number} dt seconds */
  update (dt) {
    const { input, config } = this
    this.justJumped = false
    this.justLanded = false
    this.respawned = false

    // ---- Horizontal intent (camera-relative) ----
    const forward = (input.isActionDown('moveForward') ? 1 : 0) - (input.isActionDown('moveBack') ? 1 : 0)
    const strafe = (input.isActionDown('moveRight') ? 1 : 0) - (input.isActionDown('moveLeft') ? 1 : 0)
    // Local wish direction: +X = right, −Z = forward. Normalizing stops diagonals being √2 ≈ 1.41× faster.
    _wish.set(strafe, 0, -forward)
    const hasInput = _wish.lengthSq() > 0
    if (hasInput) _wish.normalize().applyAxisAngle(UP, this.getCameraYaw()) // local → world

    this.sprinting = hasInput && input.isActionDown('sprint')
    const maxSpeed = this.sprinting ? config.sprintSpeed : config.walkSpeed
    _targetVelocity.set(_wish.x * maxSpeed, 0, _wish.z * maxSpeed)

    // Acceleration/friction as exponential damping toward the target (frame-rate independent).
    // In the air there's only partial control: momentum mostly carries the jump.
    let sharpness = hasInput ? config.acceleration : config.deceleration
    if (!this.grounded) sharpness *= config.airControl
    const k = dampFactor(sharpness, dt)
    this.velocity.x += (_targetVelocity.x - this.velocity.x) * k
    this.velocity.z += (_targetVelocity.z - this.velocity.z) * k
    if (!hasInput && this.grounded && this.velocity.x * this.velocity.x + this.velocity.z * this.velocity.z < 1e-6) {
      this.velocity.x = this.velocity.z = 0
    }

    // ---- Jump (buffered press + coyote time) ----
    // Forgiveness windows: a press shortly *before* landing still jumps (buffer), and so does a press
    // shortly *after* running off a ledge (coyote time). Both make the controls feel responsive.
    this._jumpBufferTimer = input.wasActionPressed('jump') ? config.jumpBufferTime : Math.max(0, this._jumpBufferTimer - dt)
    this._coyoteTimer = this.grounded ? config.coyoteTime : Math.max(0, this._coyoteTimer - dt)
    if (this._jumpBufferTimer > 0 && this._coyoteTimer > 0) {
      this.velocity.y = this.jumpSpeed
      this.grounded = false
      this._jumpBufferTimer = 0
      this._coyoteTimer = 0 // no double jump: the next jump needs ground contact first
      this.justJumped = true
    }

    // ---- Horizontal move with collision + wall sliding ----
    const prevY = this.position.y
    if (this.collision) {
      this.collision.moveCharacter(this.position, this.velocity.x * dt, this.velocity.z * dt, this._body)
      // Remove the velocity component pointing into each wall we touched, keeping the sideways part.
      for (let i = 0; i < this.collision.contactCount; i++) {
        const n = this.collision.contacts[i]
        const into = this.velocity.x * n.nx + this.velocity.z * n.nz
        if (into < 0) {
          this.velocity.x -= n.nx * into
          this.velocity.z -= n.nz * into
        }
      }
    } else {
      this.position.x += this.velocity.x * dt
      this.position.z += this.velocity.z * dt
    }

    // ---- Vertical: ground, gravity, ceiling ----
    const probe = config.radius * 0.75 // slightly narrower than the body: no standing on a ledge's very edge
    const ground = this.collision
      ? this.collision.groundHeight(this.position.x, this.position.z, probe, prevY + config.stepHeight)
      : 0

    if (this.grounded) {
      if (prevY - ground <= config.stepHeight) {
        this.position.y = ground // follow steps up and down
        this.velocity.y = 0
      } else {
        this.grounded = false // walked off an edge: start falling
        this.velocity.y = 0
      }
    }

    if (!this.grounded) {
      // Exact constant-acceleration step: y += v·dt + ½·a·dt². Plain Euler (y += v·dt) loses
      // ~v·g·dt/2 of height per jump, so a 30 Hz player would jump lower than a 144 Hz one.
      // With the ½·a·dt² term the arc is identical at any frame rate.
      const a = this.velocity.y > -config.maxFallSpeed ? -config.gravity : 0
      this.position.y += this.velocity.y * dt + 0.5 * a * dt * dt
      this.velocity.y = Math.max(this.velocity.y + a * dt, -config.maxFallSpeed)

      if (this.velocity.y > 0 && this.collision) {
        const ceiling = this.collision.ceilingHeight(this.position.x, this.position.z, probe, prevY + config.height - 1e-3)
        if (this.position.y + config.height > ceiling) { // head bump
          this.position.y = ceiling - config.height
          this.velocity.y = 0
        }
      }

      if (this.velocity.y <= 0 && this.position.y <= ground) { // touchdown
        this.landingSpeed = -this.velocity.y
        this.position.y = ground
        this.velocity.y = 0
        this.grounded = true
        this.justLanded = true
      }
    }

    this.speed = Math.hypot(this.velocity.x, this.velocity.z)

    // Safety net: if anything ever lets the player fall out of the world, return them to the spawn.
    if (this.position.y < config.fallResetY) {
      this.teleport(config.spawn.x, config.spawn.z)
      this.respawned = true
    }

    // Face the input direction (more responsive than facing the still-accelerating velocity).
    if (hasInput) {
      // Yaw that rotates the model's forward (−Z) onto the wish direction.
      _targetRotation.setFromAxisAngle(UP, Math.atan2(-_wish.x, -_wish.z))
      this.orientation.slerp(_targetRotation, dampFactor(config.turnSharpness, dt))
    }
  }

  /** Teleports (spawn/respawn) and stops all motion. */
  teleport (x, z, y = 0) {
    this.position.set(x, y, z)
    this.velocity.set(0, 0, 0)
    this.speed = 0
    this.grounded = true
  }
}
