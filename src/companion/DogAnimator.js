import { clamp, damp, lerp, smoothstep } from '../utils/math.js'
import { DOG_BODY_Y, DOG_LEG } from './DogModel.js'

/**
 * Procedural animation for the DogModel: idle (breathing, looking around, sniffing, sitting),
 * walk (trot) and run (gallop), plus tail wag, ear flop, panting and head turn.
 * Reads the DogController's state; writes joint rotations only.
 *
 * CG CONCEPT: Gaits as phase-offset oscillators, blended by speed.
 * Each leg swings as `swing · sin(2π(phase + offset_leg))`. The *offsets* define the gait:
 *  - trot (walk): diagonal pairs together, FL+BR at 0, FR+BL at 0.5
 *  - gallop (run): front pair nearly together (0, 0.08), back pair half a cycle later (0.5, 0.58),
 *    with the spine flexing (body pitch) and bigger strides.
 * The per-leg offset is interpolated between the two gaits by a damped run weight, so the dog
 * shifts smoothly from trot to gallop as it speeds up. As with the player, the phase advances by
 * *distance* (speed·dt / stride length), so cadence matches ground speed.
 */
export class DogAnimator {
  /**
   * @param {object} opts
   * @param {import('./DogModel.js').DogModel} opts.model
   * @param {typeof import('../config.js').config.companion} opts.config
   */
  constructor ({ model, config }) {
    this.model = model
    this.config = config
    this.phase = 0
    this.moveWeight = 0 // 0 idle → 1 moving
    this.runWeight = 0 // 0 trot → 1 gallop
    this.sitWeight = 0
    this.time = 0
    this.wagPhase = 0
    this.headYaw = 0
    this.party = 0 // s left of the celebration
    this.partySpin = true
  }

  /**
   * Level complete (Phase 10, 10.7): one spin on the spot with two hops and a burst of tail wagging.
   * @param {boolean} [spin] false = hop and wag only (reduced motion)
   */
  celebrate (spin = true) {
    this.party = this.config.anim.celebrateTime
    this.partySpin = spin
  }

  /**
   * @param {number} dt
   * @param {{ speed: number, sitting: boolean, lookYaw: number }} motion
   */
  update (dt, motion) {
    const a = this.config.anim
    const b = this.model.bones
    this.time += dt

    this.moveWeight = damp(this.moveWeight, motion.speed > 0.15 ? 1 : 0, 8, dt)
    this.runWeight = damp(this.runWeight, smoothstep((motion.speed - a.gallopFrom) / (a.gallopFull - a.gallopFrom)), 5, dt)
    this.sitWeight = damp(this.sitWeight, motion.sitting ? 1 : 0, 5, dt)
    const m = this.moveWeight
    const r = this.runWeight
    const s = this.sitWeight
    const idle = (1 - m) * (1 - s)

    // ---- Gait (trot ↔ gallop) ----
    const swing = lerp(a.walkSwing, a.runSwing, r)
    const stride = lerp(4 * DOG_LEG * Math.sin(a.walkSwing), a.gallopStride, r)
    if (motion.speed > 1e-3) this.phase = (this.phase + (motion.speed * dt) / stride) % 1
    const leg = (offsetTrot, offsetGallop) => Math.sin((this.phase + lerp(offsetTrot, offsetGallop, r)) * Math.PI * 2) * swing * m
    const fl = leg(0, 0)
    const fr = leg(0.5, 0.08)
    const bl = leg(0.5, 0.5)
    const br = leg(0, 0.58)
    const t = this.phase * Math.PI * 2

    // ---- Body: trot bounce, gallop spine flex, idle breathing, sit ----
    const breathe = Math.sin(this.time * 2.2) * 0.006 * (1 - m)
    const gallopPitch = Math.sin(t + 0.6) * a.gallopFlex * r * m
    b.body.rotation.x = s * a.sitPitch + Math.sin(t * 2) * 0.02 * m * (1 - r) + gallopPitch
    b.body.position.y = DOG_BODY_Y - s * a.sitDrop + Math.abs(Math.sin(t)) * lerp(a.bob, a.gallopBob, r) * m + breathe
    b.body.scale.set(1, 1 + breathe * 2, 1)

    // Legs: front legs stay planted when sitting (counter the chest-up pitch); back legs fold under.
    b.legFL.rotation.x = fl - s * a.sitPitch - gallopPitch
    b.legFR.rotation.x = fr - s * a.sitPitch - gallopPitch
    b.legBL.rotation.x = bl * 0.9 + s * a.sitHindFold - gallopPitch
    b.legBR.rotation.x = br * 0.9 + s * a.sitHindFold - gallopPitch

    // ---- Head: look at the player when stopped; idle look-around + occasional sniff ----
    const lookAround = Math.sin(this.time * 0.37) * 0.5 * idle * (motion.lookYaw === 0 ? 1 : 0.4)
    this.headYaw = damp(this.headYaw, (1 - m) * motion.lookYaw * 0.8 + lookAround, 4, dt)
    b.neck.rotation.y = this.headYaw
    const sniff = idle * Math.max(0, Math.sin(this.time * 0.23 - 1.2)) ** 6 * 0.55 // every ~27 s: nose to the ground
    b.neck.rotation.x = -sniff - gallopPitch * 0.6
    b.head.rotation.x = -Math.sin(t * 2) * 0.05 * m * (1 - r) - s * 0.15 + sniff * 0.3
    b.head.rotation.z = s * Math.sin(this.time * 0.8) * 0.12 // curious tilt while sitting

    // ---- Tail: always wagging; faster when moving, streams back at a gallop ----
    this.wagPhase += dt * lerp(a.wagSpeedIdle, a.wagSpeedMove, m)
    b.tail.rotation.y = Math.sin(this.wagPhase) * lerp(a.wagAmountIdle, a.wagAmountMove, m) * (1 - 0.6 * r)
    b.tail.rotation.x = -2.3 + s * 0.9 - r * 0.6 * m

    // ---- Ears flop with the bounce (pinned back at a gallop); tongue pants faster when moving ----
    const flop = Math.sin(t * 2 + 0.6) * 0.18 * m * (1 - r)
    b.earL.rotation.z = flop - r * 0.35 * m
    b.earR.rotation.z = -flop + r * 0.35 * m
    const pant = Math.sin(this.time * lerp(6, 16, m)) * 0.5 + 0.5
    b.tongue.scale.set(1, 1, 0.85 + 0.35 * pant * (0.6 + 0.4 * clamp(motion.speed / 4, 0, 1)))
    b.tongue.position.y = -0.045 - 0.008 * pant

    // CG CONCEPT: Hierarchical transforms. Every bone hangs from `body`, so one rotation of that parent spins
    // the whole dog (legs, head, tail follow through the scene graph's matrix chain); smoothstep eases the turn
    // in and out, and |sin| gives two hops in the same 1.4 s.
    if (this.party > 0) {
      this.party = Math.max(0, this.party - dt)
      const k = 1 - this.party / a.celebrateTime
      b.body.rotation.y = this.partySpin && this.party > 0 ? smoothstep(k) * Math.PI * 2 : 0
      b.body.position.y += Math.abs(Math.sin(k * Math.PI * 2)) * a.celebrateHop
      this.wagPhase += dt * a.wagSpeedMove
      b.tail.rotation.y = Math.sin(this.wagPhase * 1.6) * a.wagAmountIdle * 1.6
      b.neck.rotation.x -= 0.3 * Math.sin(k * Math.PI) // head up
    }
  }
}
