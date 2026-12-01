import { clamp, damp, lerp, smoothstep } from '../utils/math.js'
import { HIP_TO_ANKLE, SHIN, THIGH, TORSO_Y } from './CharacterModel.js'

const REST_ARM_SPREAD = 0.1 // rad, arms angled slightly outward so they don't clip the chest

/**
 * Procedural animation for a CharacterModel: idle, walk/sprint gait, jump (airborne pose) and
 * landing. It only *reads* motion state (speed, grounded, vertical velocity) and *writes* joint
 * rotations, so it's independent of input, movement logic and mesh construction.
 *
 * CG CONCEPT: Procedural locomotion with planted feet.
 * A common sine-wave walk cycle makes feet "ice-skate", because the foot's speed relative to the
 * hips isn't matched to the ground speed. Here the animation decides where each *ankle* should be,
 * then solves the joint angles (inverse kinematics, see solveLeg):
 *  - stance (half the cycle): the ankle target moves backward relative to the hip in a straight
 *    line at exactly the ground speed, so in world space the foot stays still. The body height is
 *    set so the stance leg is just straight: `y = √(L² − x²)`. The hips ride over the planted foot
 *    like an inverted pendulum, which produces the natural up/down bob.
 *  - swing (other half): the ankle eases forward (smoothstep) along an arc `lift · sin(πu)`.
 * The cycle advances by distance, not time: one cycle = two steps = 4 × half-step, so
 * phase += speed · dt / (4 · halfStep). Faster movement gives a higher cadence and longer strides.
 *
 * CG CONCEPT: Animation blending (layered poses).
 * Idle, gait and airborne poses are each computed as *targets* (ankle positions, arm angles),
 * then mixed with weights that are exponentially damped toward 0 or 1 (walkWeight, airWeight).
 * Damped weights cross-fade over ~0.1–0.3 s, so a jump never snaps the legs from stride into tuck.
 * Blending targets *before* IK (rather than blending joint angles) keeps every blended pose
 * physically valid: the feet still never go through the floor.
 *
 * CG CONCEPT: Secondary motion (damped spring).
 * Loose parts (the locs) shouldn't move rigidly with the head: they lag, overshoot and settle.
 * The hair bone's angle is driven by a damped harmonic oscillator,
 *   acceleration = −k·(angle − target) − c·velocity,
 * integrated each frame (semi-implicit Euler, stable for our dt ≤ 0.1 s). The *target* comes from
 * the body's motion (trail back when running, float when falling), and landing adds an impulse.
 */
export class CharacterAnimator {
  /**
   * @param {object} opts
   * @param {import('./CharacterModel.js').CharacterModel} opts.model
   * @param {typeof import('../config.js').config.character} opts.config gait + jump settings
   * @param {{ walk: number, sprint: number }} opts.speeds reference speeds (m/s) for stride sizing
   */
  constructor ({ model, config, speeds }) {
    this.model = model
    this.config = config
    this.speeds = speeds

    this.phase = 0 // gait cycle position in [0, 1)
    this.walkWeight = 0 // 0 = idle, 1 = full gait
    this.airWeight = 0 // 0 = grounded pose, 1 = airborne pose
    this.lean = 0
    this.time = 0
    this.landTime = Infinity // seconds since the last touchdown
    this.landDepth = 0
    this.dip = 0 // current landing dip (m), exposed for tests

    this.hairAngle = 0
    this.hairVelocity = 0
    this.pendantX = 0 // forward/back swing (rad)
    this.pendantVX = 0
    this.pendantZ = 0 // sideways swing (rad)
    this.pendantVZ = 0
    this._prevSpeed = 0
    this.blinkTimer = 1.5
    this.blinkLeft = 0
    this._blinkCount = 0

    this._left = { x: 0, lift: 0, hip: 0, stance: true }
    this._right = { x: 0, lift: 0, hip: 0, stance: true }
  }

  /**
   * @param {number} dt seconds
   * @param {MotionState} motion current movement state from the controller
   */
  update (dt, motion) {
    const g = this.config.gait
    const j = this.config.jump
    const b = this.model.bones
    const { walk, sprint } = this.speeds
    const speed = motion.speed
    this.time += dt

    // ---- Blend weights ----
    this.airWeight = damp(this.airWeight, motion.grounded ? 0 : 1, j.airBlendSharpness, dt)
    this.walkWeight = damp(this.walkWeight, motion.grounded && speed > g.minSpeed ? 1 : 0, g.blendSharpness, dt)
    const w = this.walkWeight
    const a = this.airWeight
    const run = clamp((speed - walk) / (sprint - walk), 0, 1) // 0 at walk speed, 1 at sprint

    // ---- Gait targets (planted feet) ----
    // Stride amplitude: shorter steps while accelerating, longer when sprinting.
    const stride = speed < walk
      ? g.walkStrideAngle * lerp(0.5, 1, speed / walk)
      : lerp(g.walkStrideAngle, g.sprintStrideAngle, run)
    const halfStep = HIP_TO_ANKLE * Math.sin(stride)
    if (motion.grounded && speed > 1e-4) this.phase = (this.phase + (speed * dt) / (4 * halfStep)) % 1

    // Targets are scaled by the walk weight, so blending to idle smoothly brings the feet together.
    const lift = w * lerp(g.stepHeight, g.sprintStepHeight, run)
    const L = legTarget(this.phase, w * halfStep, lift, this._left)
    const R = legTarget((this.phase + 0.5) % 1, w * halfStep, lift, this._right)
    const stanceX = L.stance ? L.x : R.x
    const gaitBodyY = Math.sqrt(HIP_TO_ANKLE * HIP_TO_ANKLE - stanceX * stanceX) - HIP_TO_ANKLE

    // ---- Airborne targets ----
    // rise: +1 at takeoff, 0 at the apex, −1 falling fast. Knees tuck on the way up and extend
    // toward the ground on the way down, ready to land.
    const rise = clamp(motion.verticalVelocity / Math.max(motion.jumpSpeed, 1e-6), -1, 1)
    const tuck = clamp(0.5 + 0.5 * rise, 0, 1)
    const airLeadLift = lerp(j.fallLift, j.tuckLift, tuck)
    const airTrailLift = lerp(j.fallLift * 0.4, j.tuckLift * 0.45, tuck)
    L.x = lerp(L.x, j.legForward, a)
    L.lift = lerp(L.lift, airLeadLift, a)
    R.x = lerp(R.x, -j.legForward * 0.5, a)
    R.lift = lerp(R.lift, airTrailLift, a)

    // ---- Landing dip ----
    // On touchdown the hips sink and rise again over `landDuration` (half a sine wave). Because the
    // ankle targets stay on the ground, the IK bends the knees automatically: the body absorbs the impact.
    if (motion.justLanded) {
      this.landTime = 0
      this.landDepth = j.landDip * clamp(motion.landingSpeed / j.hardLandingSpeed, 0.3, 1)
    }
    this.landTime += dt
    this.dip = this.landTime < j.landDuration ? this.landDepth * Math.sin((Math.PI * this.landTime) / j.landDuration) : 0

    // ---- Legs (IK) ----
    const bodyY = lerp(gaitBodyY, 0, a) - this.dip
    b.body.position.y = bodyY
    const hipToAnkleHeight = HIP_TO_ANKLE + bodyY // vertical hip→ankle distance with the foot planted
    solveLeg(b.legL, b.kneeL, b.ankleL, L.x, -(hipToAnkleHeight - L.lift), L)
    solveLeg(b.legR, b.kneeR, b.ankleR, R.x, -(hipToAnkleHeight - R.lift), R)

    // ---- Arms ----
    // Ground: swing opposite to the legs (left arm with the right leg). Air: raised and spread for balance.
    const idle = (1 - w) * (1 - a)
    const sway = Math.sin(this.time * 1.3) * 0.04 * idle
    const airArm = j.armRaise * (0.4 + 0.6 * tuck)
    b.armL.rotation.x = lerp(w * g.armSwing * R.hip + sway, airArm, a)
    b.armR.rotation.x = lerp(w * g.armSwing * L.hip - sway, airArm * 0.8, a)
    const spread = REST_ARM_SPREAD + a * j.armSpread + this.dip * 1.5
    b.armL.rotation.z = -spread
    b.armR.rotation.z = spread
    const elbow = lerp(0.18 + w * (0.2 + 0.7 * run), 0.9, a)
    b.elbowL.rotation.x = elbow
    b.elbowR.rotation.x = elbow

    // ---- Torso and head ----
    // Lean into speed on the ground; lean back slightly while rising, forward while falling;
    // fold forward a little in the landing dip. The head counter-rotates to stay level.
    const groundLean = w * g.lean * (0.4 + 0.6 * run)
    this.lean = damp(this.lean, lerp(groundLean, -0.08 * rise, a), 6, dt)
    b.torso.rotation.x = -(this.lean + this.dip * 1.2)
    b.torso.rotation.y = w * (1 - a) * g.twist * L.hip
    b.torso.position.y = TORSO_Y + Math.sin(this.time * 2.1) * 0.008 * idle // breathing
    b.head.rotation.y = -b.torso.rotation.y + Math.sin(this.time * 0.45) * 0.25 * idle
    b.head.rotation.x = this.lean * 0.6 + this.dip * 0.8 + Math.sin(this.time * 0.7) * 0.03 * idle

    // ---- Secondary motion: locs (damped spring on the hair bone) ----
    if (b.hair && this.config.hair) {
      const h = this.config.hair
      if (motion.justLanded) this.hairVelocity += h.landKick * clamp(motion.landingSpeed / j.hardLandingSpeed, 0.3, 1)
      // Negative X rotation swings the strands' tips backward (+Z).
      const target = -(w * (1 - a) * h.runTrail * (0.35 + 0.65 * run)) - a * h.airLift * Math.max(0, -rise)
      const accel = -h.stiffness * (this.hairAngle - target) - h.damping * this.hairVelocity
      this.hairVelocity += accel * dt
      this.hairAngle += this.hairVelocity * dt
      b.hair.rotation.x = this.hairAngle
    }

    // ---- Secondary motion: pendant (2-axis damped pendulum on the pendant bone) ----
    // A hanging weight aligns with *apparent* gravity (gravity minus the body's acceleration):
    // speeding up swings it back against the chest, braking swings it forward, falling lets it
    // float, landing kicks it, and turning swings it outward.
    if (b.pendant && this.config.pendant) {
      const sw = this.config.pendant.swing
      const forwardAccel = dt > 0 ? (speed - this._prevSpeed) / dt : 0
      this._prevSpeed = speed
      if (motion.justLanded) this.pendantVX += sw.landKick * clamp(motion.landingSpeed / j.hardLandingSpeed, 0.3, 1)
      const stride = Math.sin(this.phase * Math.PI * 4) * sw.runBounce * w * (1 - a) // twice per gait cycle
      const targetX = clamp(-forwardAccel * sw.accelGain + stride + a * sw.airFloat * Math.max(0, -rise), -sw.maxBack, sw.maxForward)
      const targetZ = clamp(-(motion.turnRate ?? 0) * speed * sw.turnGain, -0.6, 0.6)
      this.pendantVX += (-sw.stiffness * (this.pendantX - targetX) - sw.damping * this.pendantVX) * dt
      this.pendantVZ += (-sw.stiffness * (this.pendantZ - targetZ) - sw.damping * this.pendantVZ) * dt
      this.pendantX = clamp(this.pendantX + this.pendantVX * dt, -sw.maxBack, sw.maxForward)
      this.pendantZ = clamp(this.pendantZ + this.pendantVZ * dt, -0.6, 0.6)
      // Counter the torso's lean so the pendant hangs from gravity, not from the chest angle.
      b.pendant.rotation.x = this.pendantX + this.lean + this.dip * 1.2
      b.pendant.rotation.z = this.pendantZ
    }

    // ---- Blinking (randomized natural interval) ----
    if (b.eyes && this.config.blink) {
      this.blinkTimer -= dt
      if (this.blinkTimer <= 0) {
        this.blinkTimer = this.config.blink.interval * (0.6 + 0.8 * pseudoRandom(this._blinkCount++))
        this.blinkLeft = this.config.blink.duration
      }
      this.blinkLeft -= dt
      b.eyes.scale.y = this.blinkLeft > 0 ? 0.12 : 1
    }
  }
}

/** Deterministic pseudo-random number in [0, 1) from an integer (repeatable, no Math.random). */
function pseudoRandom (n) {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453
  return x - Math.floor(x)
}

/* ---------- gait helpers (module scope, no allocation per frame) ---------- */

/**
 * Ankle target for one leg at cycle position `p` ∈ [0, 1). 0–0.5 = stance, 0.5–1 = swing.
 * `x` = forward offset from the hip (+ = forward), `lift` = height of the ankle above its planted height.
 */
function legTarget (p, halfStep, stepHeight, out) {
  if (p < 0.5) {
    const u = p * 2
    out.x = halfStep * (1 - 2 * u) // linear: constant speed backward = planted foot
    out.lift = 0
    out.stance = true
  } else {
    const u = (p - 0.5) * 2
    out.x = halfStep * (2 * smoothstep(u) - 1)
    out.lift = stepHeight * Math.sin(Math.PI * u)
    out.stance = false
  }
  return out
}

/**
 * CG CONCEPT: Two-bone inverse kinematics (IK), solved analytically.
 * Forward kinematics goes angles → positions. IK goes the other way: "put the ankle *here*, which
 * hip and knee angles do that?" With two segments (thigh a, shin b) and the hip→ankle distance d,
 * the hip, knee and ankle form a triangle, and the law of cosines gives the angles directly:
 *   knee interior angle:          cos K = (a² + b² − d²) / (2ab)  → knee bend = π − K
 *   thigh offset from hip→ankle:  cos A = (a² + d² − b²) / (2ad)
 * The thigh points along the hip→ankle line rotated *forward* by A, so the knee bends forward like a
 * human knee. If the target is out of reach (d > a + b), d is clamped and the leg points straight at
 * it. The ankle then lands closer to the hip, i.e. *above* the target, never through the floor.
 *
 * @param {number} x target forward offset from the hip
 * @param {number} y target vertical offset from the hip (negative = below)
 */
function solveLeg (leg, knee, ankle, x, y, out) {
  const a = THIGH
  const b = SHIN
  const d = clamp(Math.hypot(x, y), Math.abs(a - b) + 1e-6, a + b - 1e-9)
  const direction = Math.atan2(x, -y) // angle of hip→ankle from straight down (+ = forward)
  const thighOffset = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1))
  const kneeInterior = Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1))
  const hip = direction + thighOffset
  const bend = -(Math.PI - kneeInterior) // negative X rotation = shin folds backward
  leg.rotation.x = hip // positive X rotation swings the leg forward (−Z)
  knee.rotation.x = bend
  ankle.rotation.x = -(hip + bend) // sole stays parallel to the ground
  out.hip = hip
  return out
}

/**
 * @typedef {object} MotionState
 * @property {number} speed horizontal ground speed (m/s)
 * @property {boolean} grounded
 * @property {number} verticalVelocity m/s (+ = up)
 * @property {number} jumpSpeed launch speed (m/s), to normalize the airborne pose
 * @property {boolean} justLanded true on the touchdown frame
 * @property {number} landingSpeed downward speed at touchdown (m/s)
 * @property {number} [turnRate] facing turn rate (rad/s), for the pendant swing
 */
