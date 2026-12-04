import { Quaternion, Vector3 } from 'three'
import { angleDelta, damp, dampFactor } from '../utils/math.js'

const UP = new Vector3(0, 1, 0)
const _forward = new Vector3()
const _right = new Vector3()
const _slot = new Vector3()
const _desired = new Vector3()
const _away = new Vector3()
const _targetRotation = new Quaternion()

/**
 * Companion behavior (logic only, no rendering): follow the player, keep personal space, avoid
 * walls via the CollisionWorld, sit when the player idles, catch up if left behind.
 *
 * CG CONCEPT: Steering behaviors ("arrive").
 * Instead of path-finding, the dog steers toward a moving *follow slot* behind and to the side of
 * the player. Its desired speed is proportional to the remaining distance (slowing smoothly as it
 * arrives, never overshooting) and capped at a run speed. Velocity approaches the desired velocity
 * with exponential damping, so acceleration and turning are smooth and frame-rate independent.
 * Separation pushes it away when it gets too close to the player, and a path-clearing term moves
 * it sideways when it stands in the player's direction of travel (so it never obstructs).
 * Simple and cheap; the known limit is that it can be blocked by obstacles it would have to walk
 * around (the CollisionWorld makes it slide along them, and the catch-up teleport covers the rest).
 */
export class DogController {
  /**
   * @param {object} opts
   * @param {{ position: Vector3, orientation: Quaternion, speed: number }} opts.target the player's controller
   * @param {typeof import('../config.js').config.companion} opts.config
   * @param {import('../physics/CollisionWorld.js').CollisionWorld} [opts.collision]
   */
  constructor ({ target, config, collision = null }) {
    this.target = target
    this.config = config
    this.collision = collision

    this.position = new Vector3()
    this.velocity = new Vector3()
    this.orientation = new Quaternion()
    this.speed = 0
    /** Seconds both player and dog have been still (drives sitting). */
    this.idleTime = 0
    this.sitting = false
    /** Head yaw toward the player, relative to the dog's facing (radians). */
    this.lookYaw = 0
    /** Which side of the player the dog walks on: −1 left, +1 right. */
    this.side = 1
    /** Seconds the dog has been failing to make progress toward its slot. */
    this.stuckTime = 0
    /** How many times the stuck-recovery fired (debug / tests). */
    this.recoveries = 0
    /** Smoothed speed at which the gap to the player shrinks (m/s; negative = falling behind). */
    this.closing = 0
    this._lastDistToPlayer = null
    this._body = { radius: config.radius, height: config.height, stepHeight: config.stepHeight }

    this.teleportToSlot()
  }

  /** Places the dog in its follow slot immediately (spawn, or after falling far behind). */
  teleportToSlot () {
    this._computeSlot(_slot)
    this.position.set(_slot.x, this.target.position.y, _slot.z)
    if (this.collision) this.collision.resolveCircle(this.position, this.config.radius, this.position.y + this.config.stepHeight, this.position.y + this.config.height)
    this.velocity.set(0, 0, 0)
    this.orientation.copy(this.target.orientation)
    this.idleTime = 0
    this.closing = 0
    this._lastDistToPlayer = null
  }

  /** @param {number} dt seconds */
  update (dt) {
    const c = this.config
    const player = this.target.position
    const distToPlayer = Math.hypot(this.position.x - player.x, this.position.z - player.z)

    if (distToPlayer > c.teleportDistance) this.teleportToSlot()

    // Stay on whichever side of the player the dog already is (no crossing in front of them).
    this._basis()
    const sideNow = (this.position.x - player.x) * _right.x + (this.position.z - player.z) * _right.z
    if (Math.abs(sideNow) > 0.3) this.side = Math.sign(sideNow)

    // ---- Arrive at the follow slot ----
    this._computeSlot(_slot)
    _desired.set(_slot.x - this.position.x, 0, _slot.z - this.position.z)
    const distToSlot = _desired.length()
    const desiredSpeed = Math.min(c.runSpeed, Math.max(0, distToSlot - c.arriveRadius) * c.arriveGain)
    if (distToSlot > 1e-6) _desired.multiplyScalar(desiredSpeed / distToSlot)

    // ---- Stay out of the player's way: if the dog is in the path ahead, step sideways ----
    const pv = this.target.velocity
    const playerSpeed = pv ? Math.hypot(pv.x, pv.z) : 0
    if (playerSpeed > 0.5) {
      const dirX = pv.x / playerSpeed
      const dirZ = pv.z / playerSpeed
      const relX = this.position.x - player.x
      const relZ = this.position.z - player.z
      const ahead = relX * dirX + relZ * dirZ // distance along the player's direction of travel
      const lateral = relX * -dirZ + relZ * dirX // signed distance to the side of the path
      if (ahead > -0.3 && ahead < c.pathClearAhead && Math.abs(lateral) < c.pathClearWidth) {
        // Step toward the side it's already on; if dead-center, toward its usual follow side (no dithering).
        const side = Math.abs(lateral) > 0.15 ? Math.sign(lateral) : this.side
        const push = c.pathClearMinSpeed + (c.pathClearWidth - Math.abs(lateral)) * c.pathClearGain
        _desired.x += -dirZ * side * push
        _desired.z += dirX * side * push
      }
    }

    // ---- Separation: never crowd the player ----
    if (distToPlayer < c.personalSpace && distToPlayer > 1e-6) {
      _away.set(this.position.x - player.x, 0, this.position.z - player.z).multiplyScalar(1 / distToPlayer)
      _desired.addScaledVector(_away, (c.personalSpace - distToPlayer) * c.separationGain)
    }

    const k = dampFactor(c.acceleration, dt)
    this.velocity.x += (_desired.x - this.velocity.x) * k
    this.velocity.z += (_desired.z - this.velocity.z) * k
    if (this.velocity.x * this.velocity.x + this.velocity.z * this.velocity.z < 1e-6) this.velocity.x = this.velocity.z = 0

    // ---- Move through the world (walls push it aside; velocity into walls is removed) ----
    const x0 = this.position.x
    const z0 = this.position.z
    if (this.collision) {
      this.collision.moveCharacter(this.position, this.velocity.x * dt, this.velocity.z * dt, this._body)
      for (let i = 0; i < this.collision.contactCount; i++) {
        const n = this.collision.contacts[i]
        const into = this.velocity.x * n.nx + this.velocity.z * n.nz
        if (into < 0) { this.velocity.x -= n.nx * into; this.velocity.z -= n.nz * into }
      }
      // Follow the ground (steps up/down; drops off ledges smoothly — the dog doesn't jump).
      const ground = this.collision.groundHeight(this.position.x, this.position.z, c.radius * 0.6, this.position.y + c.stepHeight)
      this.position.y = ground > this.position.y ? ground : damp(this.position.y, ground, 14, dt)
    } else {
      this.position.x += this.velocity.x * dt
      this.position.z += this.velocity.z * dt
    }
    this.speed = Math.hypot(this.velocity.x, this.velocity.z)
    // Ground actually covered this frame: pressed into a corner, the velocity can flicker above the stuck
    // threshold while the dog barely moves (Phase 11G.4), so stuck detection uses real displacement.
    const moved = dt > 0 ? Math.hypot(this.position.x - x0, this.position.z - z0) / dt : this.speed

    // ---- Facing: travel direction when moving, otherwise turn to face the player ----
    const toPlayerYaw = Math.atan2(-(player.x - this.position.x), -(player.z - this.position.z))
    let facingYaw
    if (this.speed > 0.25) facingYaw = Math.atan2(-this.velocity.x, -this.velocity.z)
    else if (distToPlayer > 0.2) facingYaw = toPlayerYaw
    if (facingYaw !== undefined) {
      _targetRotation.setFromAxisAngle(UP, facingYaw)
      this.orientation.slerp(_targetRotation, dampFactor(this.speed > 0.25 ? c.turnSharpness : c.idleTurnSharpness, dt))
    }
    _forward.set(0, 0, -1).applyQuaternion(this.orientation)
    this.lookYaw = Math.max(-1, Math.min(1, angleDelta(Math.atan2(-_forward.x, -_forward.z), toPlayerYaw)))

    // ---- Stuck recovery ----
    // Steering has no path-finding, so a wall between the dog and its slot can pin it. If it is far
    // from the slot yet barely moving for a while, it "catches up" by reappearing in the slot
    // (pushed out of any collider). Cheap and robust; the dog is never lost.
    // Lagging: far behind and not closing the gap (sliding along a wall the player went around) counts too.
    if (this._lastDistToPlayer !== null && dt > 0) {
      this.closing = damp(this.closing, (this._lastDistToPlayer - distToPlayer) / dt, c.lagSmoothing, dt)
    }
    this._lastDistToPlayer = distToPlayer
    const lagging = distToPlayer > c.lagDistance && this.closing < c.lagClosingSpeed
    if ((distToSlot > c.stuckDistance && moved < c.stuckSpeed) || lagging) {
      this.stuckTime += dt
      if (this.stuckTime > c.stuckTimeout) {
        this.teleportToSlot()
        this.recoveries++
        this.stuckTime = 0
      }
    } else {
      this.stuckTime = Math.max(0, this.stuckTime - dt) // one brief slide doesn't wipe the timer
    }

    // ---- Sit when everyone is still for a while ----
    const still = this.speed < 0.15 && this.target.speed < 0.15
    this.idleTime = still ? this.idleTime + dt : 0
    this.sitting = this.idleTime > c.sitAfter
  }

  /** @private Player's forward/right on the ground plane. */
  _basis () {
    _forward.set(0, 0, -1).applyQuaternion(this.target.orientation)
    _forward.y = 0
    _forward.normalize()
    _right.set(-_forward.z, 0, _forward.x) // forward rotated −90° about Y
  }

  /** @private Follow slot: behind the player and to one side. */
  _computeSlot (out) {
    this._basis()
    const c = this.config
    const p = this.target.position
    return out.set(
      p.x - _forward.x * c.followDistance + _right.x * c.sideOffset * this.side,
      p.y,
      p.z - _forward.z * c.followDistance + _right.z * c.sideOffset * this.side
    )
  }
}
