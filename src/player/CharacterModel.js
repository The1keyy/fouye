import {
  BoxGeometry, BufferAttribute, Color, CylinderGeometry, Euler, Group, IcosahedronGeometry, Matrix4, Mesh,
  MeshStandardMaterial, Object3D, Quaternion, Vector3
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clamp, damp, lerp, smoothstep } from '../utils/math.js'

/*
 * CG CONCEPT: Scene graph / hierarchical transforms (a "rig" without a skeleton).
 * The character is a tree of Groups ("bones"): root → body → hips → leg → knee → ankle, and
 * body → torso → arm → elbow, torso → head. Each bone stores a transform *relative to its parent*.
 * The renderer multiplies the matrices down the tree (world = parent.world × local), so rotating the
 * hip swings the whole leg, knee and boot included. Animation then only needs a few joint angles.
 * This is forward kinematics, the same idea skeletal animation uses, done here with plain
 * Object3Ds so every step is visible in code.
 *
 * CG CONCEPT: Draw-call batching by merging geometry.
 * Each Mesh is one draw call (plus one more per shadow pass). The 32 primitive parts would cost
 * 64 calls. All parts attached to the same bone are merged into one BufferGeometry per material
 * (mergeGeometries), and per-part colors become a *vertex color* attribute, so one material serves
 * every suit color. Result: 19 meshes for the whole figure. Each bone moves independently, so
 * parts on different bones can't be merged without a skinned mesh.
 */

// Leg dimensions (meters). Hip joint → knee → ankle; the sole sits ANKLE_HEIGHT below the ankle.
const THIGH = 0.42
const SHIN = 0.40
const ANKLE_HEIGHT = 0.10
/** Hip-to-ankle length with the knee straight: the "pendulum" length used by the gait. */
export const HIP_TO_ANKLE = THIGH + SHIN
/** Height of the hip joint above the ground when standing straight. */
export const HIP_HEIGHT = HIP_TO_ANKLE + ANKLE_HEIGHT
const TORSO_Y = 0.96 // torso pivot above the root (waist)

/**
 * Low-poly futuristic technician built from primitives, with procedural walk/idle animation.
 * Faces −Z (three.js "forward"), feet at y = 0, ~1.8 m tall (1.9 m including the antenna).
 */
export class CharacterModel {
  /**
   * @param {object} opts
   * @param {typeof import('../config.js').config.character} opts.config
   * @param {{ walk: number, sprint: number }} opts.speeds reference speeds (m/s) for stride sizing
   */
  constructor ({ config, speeds }) {
    this.config = config
    this.speeds = speeds

    // Two shared materials for the whole figure.
    // flatShading: lighting uses one normal per triangle → crisp facets (the low-poly look).
    // Low metalness: metals get their color from reflecting the environment, and there's no environment
    // map until Phase 4, so metallic surfaces would render nearly black.
    this.bodyMaterial = new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6, metalness: 0.05 })
    this.glowMaterial = new MeshStandardMaterial({ flatShading: true, roughness: 0.3, metalness: 0 })
    this.setAccentColor(config.accentColor)

    this.root = new Group()
    this.root.name = 'character'
    this.meshes = []
    this._build()

    // Animation state
    this.phase = 0 // gait cycle position in [0, 1)
    this.walkWeight = 0 // 0 = idle pose, 1 = full gait
    this.lean = 0
    this.time = 0
    this._left = { x: 0, hip: 0, knee: 0, stance: true }
    this._right = { x: 0, hip: 0, knee: 0, stance: true }
  }

  /**
   * Sets the emissive accent color (visor, light strips). Zones and NPCs reuse this.
   * @param {number} hex
   */
  setAccentColor (hex) {
    this.glowMaterial.color.setHex(hex)
    this.glowMaterial.emissive.setHex(hex)
    this.glowMaterial.emissiveIntensity = this.config.accentIntensity
  }

  /** Total triangles across all meshes (performance budget check). */
  get triangleCount () {
    return this.meshes.reduce((sum, m) => sum + m.geometry.attributes.position.count / 3, 0)
  }

  /**
   * Advances the procedural animation.
   *
   * CG CONCEPT: Procedural locomotion with planted feet.
   * A common sine-wave walk cycle makes feet "ice-skate", because the foot's speed relative to the
   * hips isn't matched to the ground speed. Here the animation decides where each *ankle* should be,
   * then solves the joint angles (inverse kinematics, see solveLeg):
   *  - stance (half the cycle): the ankle target moves backward relative to the hip in a straight
   *    line at exactly the ground speed, so in world space the foot stays still. The body height is
   *    set so the stance leg is just straight: `y = √(L² − x²)`. The hips ride over the planted foot
   *    like an inverted pendulum, which produces the natural up/down bob.
   *  - swing (other half): the ankle eases forward (smoothstep) along an arc `lift · sin(πu)`
   *    above the ground.
   * The cycle advances by distance, not time: one cycle = two steps = 4 × half-step, so
   * phase += speed · dt / (4 · halfStep). Faster movement gives a higher cadence and longer strides.
   * An ankle joint cancels the hip+knee rotation so the sole stays flat.
   *
   * @param {number} dt seconds
   * @param {number} speed horizontal ground speed, m/s
   */
  animate (dt, speed) {
    const g = this.config.gait
    const { walk, sprint } = this.speeds
    this.time += dt

    const moving = speed > g.minSpeed
    this.walkWeight = damp(this.walkWeight, moving ? 1 : 0, g.blendSharpness, dt)
    const w = this.walkWeight
    const run = clamp((speed - walk) / (sprint - walk), 0, 1) // 0 at walk speed, 1 at sprint

    // Stride amplitude: shorter steps while accelerating, longer when sprinting.
    const stride = speed < walk
      ? g.walkStrideAngle * lerp(0.5, 1, speed / walk)
      : lerp(g.walkStrideAngle, g.sprintStrideAngle, run)
    const halfStep = HIP_TO_ANKLE * Math.sin(stride)
    if (speed > 1e-4) this.phase = (this.phase + (speed * dt) / (4 * halfStep)) % 1

    // Targets are scaled by the walk weight, so blending to idle smoothly brings the feet together.
    const lift = w * lerp(g.stepHeight, g.sprintStepHeight, run)
    const L = legTarget(this.phase, w * halfStep, lift, this._left)
    const R = legTarget((this.phase + 0.5) % 1, w * halfStep, lift, this._right)
    const stanceX = L.stance ? L.x : R.x
    const bodyY = Math.sqrt(HIP_TO_ANKLE * HIP_TO_ANKLE - stanceX * stanceX) - HIP_TO_ANKLE

    // Idle motion: breathing and a slow look around, faded out while walking.
    const idle = 1 - w
    const breathe = Math.sin(this.time * 2.1) * 0.008 * idle

    const b = this.bones
    b.body.position.y = bodyY
    const hipToAnkleHeight = HIP_TO_ANKLE + bodyY // vertical hip→ankle distance with the foot planted
    solveLeg(b.legL, b.kneeL, b.ankleL, L.x, -(hipToAnkleHeight - L.lift), L)
    solveLeg(b.legR, b.kneeR, b.ankleR, R.x, -(hipToAnkleHeight - R.lift), R)

    // Arms swing opposite to the legs (left arm with the right leg), elbows bend more when running.
    const sway = Math.sin(this.time * 1.3) * 0.04 * idle
    b.armL.rotation.x = w * g.armSwing * R.hip + sway
    b.armR.rotation.x = w * g.armSwing * L.hip - sway
    const elbow = 0.18 + w * (0.2 + 0.7 * run)
    b.elbowL.rotation.x = elbow
    b.elbowR.rotation.x = elbow

    // Torso: lean into speed, counter-twist against the hips; the head stays facing forward.
    this.lean = damp(this.lean, w * g.lean * (0.4 + 0.6 * run), 6, dt)
    b.torso.rotation.x = -this.lean
    b.torso.rotation.y = w * g.twist * L.hip
    b.torso.position.y = TORSO_Y + breathe
    b.head.rotation.y = -b.torso.rotation.y + Math.sin(this.time * 0.45) * 0.25 * idle
    b.head.rotation.x = this.lean * 0.6 + Math.sin(this.time * 0.7) * 0.03 * idle
  }

  /** Frees GPU buffers. Remove `root` from the scene first. */
  dispose () {
    for (const mesh of this.meshes) mesh.geometry.dispose()
    this.bodyMaterial.dispose()
    this.glowMaterial.dispose()
    this.root.removeFromParent()
  }

  /** @private Builds the bone hierarchy and attaches the merged meshes. */
  _build () {
    const c = this.config
    const suit = c.suitColor
    const panel = c.panelColor
    const dark = c.darkColor
    const bone = (name, parent, x = 0, y = 0, z = 0) => {
      const group = new Group()
      group.name = name
      group.position.set(x, y, z)
      parent.add(group)
      return group
    }

    const body = bone('body', this.root)
    const hips = bone('hips', body, 0, HIP_HEIGHT, 0)
    const torso = bone('torso', body, 0, TORSO_Y, 0)
    const head = bone('head', torso, 0, 0.52, 0)
    this.bones = { body, hips, torso, head }

    // Hips
    this._attach(hips, [
      [hex(0.17, 0.15, 0.18), dark, [0, -0.02, 0], [0, 0, 0], [1, 1, 0.72]],
      [hex(0.18, 0.18, 0.05), panel, [0, 0.06, 0], [0, 0, 0], [1, 1, 0.74]]
    ])

    // Legs: hip joint → knee → ankle. The character's left is −X (it faces −Z).
    for (const [side, x] of [['L', -0.1], ['R', 0.1]]) {
      const leg = bone(`leg${side}`, hips, x, 0, 0)
      const knee = bone(`knee${side}`, leg, 0, -THIGH, 0)
      const ankle = bone(`ankle${side}`, knee, 0, -SHIN, 0)
      this._attach(leg, [[limb(0.088, 0.07, THIGH), suit]])
      this._attach(knee, [
        [limb(0.07, 0.056, SHIN), suit],
        [new BoxGeometry(0.1, 0.1, 0.05), panel, [0, -0.02, -0.06]]
      ])
      this._attach(ankle, [[new BoxGeometry(0.13, ANKLE_HEIGHT, 0.25), dark, [0, -ANKLE_HEIGHT / 2, -0.04]]],
        [[new BoxGeometry(0.136, 0.018, 0.256), [0, -0.082, -0.04]]])
      const foot = new Object3D() // marker at the sole: used by tests now, footstep sounds later
      foot.name = `foot${side}`
      foot.position.set(0, -ANKLE_HEIGHT, 0)
      ankle.add(foot)
      Object.assign(this.bones, { [`leg${side}`]: leg, [`knee${side}`]: knee, [`ankle${side}`]: ankle, [`foot${side}`]: foot })
    }
    this.feet = [this.bones.footL, this.bones.footR]

    // Torso: tapered hexagonal chest, chest plate, backpack, shoulder pads, neck.
    this._attach(torso, [
      [hex(0.215, 0.165, 0.48), suit, [0, 0.24, 0], [0, 0, 0], [1, 1, 0.7]],
      [new BoxGeometry(0.24, 0.2, 0.04), panel, [0, 0.31, -0.13]],
      [new BoxGeometry(0.3, 0.34, 0.14), dark, [0, 0.27, 0.19]],
      [new BoxGeometry(0.15, 0.07, 0.17), panel, [-0.27, 0.47, 0]],
      [new BoxGeometry(0.15, 0.07, 0.17), panel, [0.27, 0.47, 0]],
      [hex(0.06, 0.07, 0.08), dark, [0, 0.52, 0]]
    ], [
      [new BoxGeometry(0.09, 0.03, 0.02), [0, 0.36, -0.156]],
      [new BoxGeometry(0.03, 0.24, 0.02), [-0.08, 0.27, 0.265]],
      [new BoxGeometry(0.03, 0.24, 0.02), [0.08, 0.27, 0.265]]
    ])

    // Arms: shoulder → elbow. Slight outward rest angle so the arms don't clip the chest.
    for (const [side, x] of [['L', -0.27], ['R', 0.27]]) {
      const arm = bone(`arm${side}`, torso, x, 0.42, 0)
      arm.rotation.z = x < 0 ? -0.1 : 0.1
      const elbow = bone(`elbow${side}`, arm, 0, -0.28, 0)
      this._attach(arm, [[limb(0.064, 0.056, 0.28), suit]])
      this._attach(elbow, [
        [limb(0.056, 0.047, 0.25), suit],
        [new IcosahedronGeometry(0.052, 0), dark, [0, -0.29, 0], [0, 0, 0], [0.9, 1.1, 0.8]]
      ], [[hex(0.054, 0.054, 0.035), [0, -0.2, 0]]])
      Object.assign(this.bones, { [`arm${side}`]: arm, [`elbow${side}`]: elbow })
    }

    // Head: faceted helmet, glowing visor, antenna.
    this._attach(head, [
      [new IcosahedronGeometry(0.165, 1), panel, [0, 0.16, 0], [0, 0, 0], [1, 1.06, 1.08]],
      [hex(0.008, 0.011, 0.14, 4), dark, [0.1, 0.33, 0.05]]
    ], [
      [new BoxGeometry(0.25, 0.075, 0.1), [0, 0.165, -0.12]],
      [new IcosahedronGeometry(0.02, 0), [0.1, 0.405, 0.05]]
    ])
  }

  /**
   * Merges a bone's parts into at most two meshes (body + glow) and parents them to the bone.
   * @private
   * @param {Object3D} bone
   * @param {Array} bodyParts [geometry, color, position?, rotation?, scale?]
   * @param {Array} [glowParts] [geometry, position?, rotation?, scale?]
   */
  _attach (bone, bodyParts, glowParts = []) {
    const groups = [
      [this.bodyMaterial, bodyParts.map(([geo, color, p, r, s]) => bake(geo, color, p, r, s))],
      [this.glowMaterial, glowParts.map(([geo, p, r, s]) => bake(geo, null, p, r, s))]
    ]
    for (const [material, geometries] of groups) {
      if (geometries.length === 0) continue
      const merged = mergeGeometries(geometries, false)
      geometries.forEach((geo) => geo.dispose())
      const mesh = new Mesh(merged, material)
      mesh.castShadow = true
      // Not receiving shadows: thin low-poly parts self-shadowing produces acne and noise.
      mesh.receiveShadow = false
      mesh.name = `${bone.name}-${material === this.glowMaterial ? 'glow' : 'body'}`
      bone.add(mesh)
      this.meshes.push(mesh)
    }
  }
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

/* ---------- geometry helpers ---------- */

const _matrix = new Matrix4()
const _quat = new Quaternion()
const _euler = new Euler()
const _pos = new Vector3()
const _scale = new Vector3()
const _color = new Color()

/**
 * Hexagonal (or n-sided) prism, rotated so a flat face points forward (−Z) rather than a corner.
 * Low segment counts plus flat shading give the faceted look.
 */
function hex (radiusTop, radiusBottom, height, sides = 6) {
  return new CylinderGeometry(radiusTop, radiusBottom, height, sides, 1, false, Math.PI / sides)
}

/** A limb segment whose top is at the origin (the joint) and which hangs down −Y. */
function limb (radiusTop, radiusBottom, length) {
  const geometry = hex(radiusTop, radiusBottom, length)
  geometry.translate(0, -length / 2, 0)
  return geometry
}

/**
 * Bakes a transform (and optional flat vertex color) into a non-indexed copy of `geometry`,
 * ready to merge. Disposes the source geometry.
 */
function bake (geometry, color, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1]) {
  const baked = geometry.index ? geometry.toNonIndexed() : geometry
  if (baked !== geometry) geometry.dispose()
  _matrix.compose(_pos.fromArray(position), _quat.setFromEuler(_euler.fromArray(rotation)), _scale.fromArray(scale))
  baked.applyMatrix4(_matrix)
  if (color !== null) {
    // Vertex colors are authored in sRGB (like CSS hex); convert to linear for lighting math.
    _color.setHex(color)
    const count = baked.attributes.position.count
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) _color.toArray(colors, i * 3)
    baked.setAttribute('color', new BufferAttribute(colors, 3))
  }
  return baked
}
