import { CatmullRomCurve3, Euler, Group, Matrix4, MeshStandardMaterial, Object3D, TorusGeometry, Vector3 } from 'three'
import { attachParts, bone, bump, countTriangles, ellipseRadius, ellipsoid, sculpt, sculptLimb, twistStrand, uDist } from '../utils/lowpoly.js'
import { smoothstep } from '../utils/math.js'
import { SecurityPendant } from './SecurityPendant.js'
import { ATLAS_REGIONS, createTattooAtlas } from './tattooAtlas.js'

/*
 * CG CONCEPT: Scene graph / hierarchical transforms (a "rig" without a skeleton).
 * The character is a tree of Groups ("bones"): root → body → hips → leg → knee → ankle, and
 * body → torso → arm → elbow, torso → head → hair / eyes, torso → pendant. Each bone stores a
 * transform *relative to its parent*; rotating the hip swings the whole leg, sneaker included.
 *
 * Parts are SCULPTED (smooth surfaces from radius functions, utils/lowpoly.js → sculpt) rather than
 * stacked boxes, then merged per bone and material.
 */

// Leg dimensions (meters). Hip joint → knee → ankle; the sole sits ANKLE_HEIGHT below the ankle.
export const THIGH = 0.42
export const SHIN = 0.40
export const ANKLE_HEIGHT = 0.10
/** Hip-to-ankle length with the knee straight: the "pendulum" length used by the gait. */
export const HIP_TO_ANKLE = THIGH + SHIN
/** Height of the hip joint above the ground when standing straight. */
export const HIP_HEIGHT = HIP_TO_ANKLE + ANKLE_HEIGHT
/** Torso pivot height above the root (waist). */
export const TORSO_Y = 0.96
/** Head pivot above the torso pivot. */
export const HEAD_Y = 0.56

/**
 * FOUYE's player: a confident, athletic adult cloud engineer with a premium streetwear look.
 *  - sculpted athletic body (pecs, abs, lats, shoulder blades, deltoids, biceps, forearms), shirtless
 *  - artistic tattoos (chest wings + banner, back cloud with circuit roots, shoulder mandalas,
 *    full sleeves) painted into a procedural texture atlas
 *  - detailed face: sculpted jaw/cheekbones/brow, eyes (whites, irises, pupils, glints, lash
 *    line), brows, nose (bridge, tip, wings), full lips, ears
 *  - barrel-twist locs tied with a red paisley bandana (knot + tails)
 *  - slightly sagging black cargo pants (red waistband showing), belt with gold buckle
 *  - black-and-red high-top sneakers (no real-world branding)
 *  - thick gold Cuban link chain + the signature cloud/shield/keyhole pendant (SecurityPendant)
 *  - gold Cuban bracelet (right wrist), red band (left wrist)
 * Faces −Z, feet at y = 0, ~1.8 m tall. RENDERING ONLY (animation: CharacterAnimator).
 */
export class CharacterModel {
  /**
   * @param {object} opts
   * @param {typeof import('../config.js').config.character} opts.config palette, pendant settings
   * @param {import('three').Texture|null} [opts.envMap] reflection map for the gold (see world/reflectionMap.js)
   */
  constructor ({ config, envMap = null }) {
    this.config = config
    const p = config.palette
    this.atlas = createTattooAtlas(p)
    this.materials = {
      // Skin + tattoos + bandana fabric share one painted texture atlas.
      painted: new MeshStandardMaterial({ map: this.atlas, roughness: 0.5, metalness: 0 }),
      // Clothing, shoes: matte, vertex-colored.
      cloth: new MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }),
      // Eyes, lips, brows, hair: slightly glossy so they catch highlights.
      detail: new MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0 }),
      // Polished gold: metalness 1, color from tinted reflections (needs envMap).
      gold: new MeshStandardMaterial({ color: p.gold, metalness: 1, roughness: 0.26, envMap, envMapIntensity: 1.3 })
    }
    this.pendant = new SecurityPendant({ config: config.pendant, envMap })

    this.root = new Group()
    this.root.name = 'character'
    this.meshes = []
    this._build()
  }

  /** Total triangles across all meshes (performance budget check). */
  get triangleCount () {
    return countTriangles(this.meshes) + this.pendant.meshes.reduce((n, m) => n + triangles(m.geometry), 0)
  }

  /** Frees GPU buffers (geometry, materials, the atlas texture) and removes the model. */
  dispose () {
    for (const mesh of this.meshes) mesh.geometry.dispose()
    for (const material of Object.values(this.materials)) material.dispose()
    this.atlas.dispose()
    this.pendant.dispose()
    this.root.removeFromParent()
  }

  /** @private */
  _build () {
    const p = this.config.palette
    const add = (target, parts) => attachParts(target, this.materials, parts, this.meshes)
    const R = ATLAS_REGIONS

    const body = bone('body', this.root)
    const hips = bone('hips', body, 0, HIP_HEIGHT, 0)
    const torso = bone('torso', body, 0, TORSO_Y, 0)
    const head = bone('head', torso, 0, HEAD_Y, 0)
    const hair = bone('hair', head, 0, 0.215, 0.02) // crown: twists + bandana tails swing from here
    const eyes = bone('eyes', head, 0, 0.154, -0.078) // scaled on Y to blink
    const pendant = bone('pendant', torso, 0, 0.415, -0.142) // chain's lowest point: swings
    pendant.add(this.pendant.object3D)
    this.bones = { body, hips, torso, head, hair, eyes, pendant }

    // ---------------- Hips: sagging black cargo pants seat, red waistband, belt ----------------
    add(hips, {
      cloth: [
        [sculpt({ height: 0.27, radial: 24, rings: 8, radius: (u, t) => ellipseRadius(u, lerpK(t, [[0, 0.07], [0.25, 0.17], [0.6, 0.195], [1, 0.2]]), lerpK(t, [[0, 0.06], [0.3, 0.13], [1, 0.15]])) * (1 + 0.04 * bump(uDist(u, 0.75), 0, 0.08) * bump(t, 0.55, 0.2)) }), p.pants, [0, -0.25, 0]],
        [sculpt({ height: 0.04, radial: 24, rings: 1, radius: (u) => ellipseRadius(u, 0.181, 0.13) }), p.waistband, [0, 0.015, 0]], // boxer waistband
        [sculpt({ height: 0.008, radial: 24, rings: 1, radius: (u) => ellipseRadius(u, 0.183, 0.132) }), p.waistbandStripe, [0, 0.042, 0]],
        [sculpt({ height: 0.032, radial: 24, rings: 1, radius: (u) => ellipseRadius(u, 0.203, 0.153) }), p.belt, [0, -0.025, 0]] // belt
      ],
      gold: [[ellipsoid(0.026, 0.018, 0.006, 10, 6), null, [0, -0.009, -0.154]]] // buckle
    })

    // ---------------- Legs: baggy cargo pants (folds), cargo pockets, stacked cuffs ----------------
    const folds = (u, t, k) => 1 + 0.035 * Math.sin(u * Math.PI * 6 + t * k) // fabric wrinkles
    for (const [side, x] of [['L', -0.1], ['R', 0.1]]) {
      const out = Math.sign(x)
      const leg = bone(`leg${side}`, hips, x, 0, 0)
      const knee = bone(`knee${side}`, leg, 0, -THIGH, 0)
      const ankle = bone(`ankle${side}`, knee, 0, -SHIN, 0)
      add(leg, {
        cloth: [
          [sculptLimb(THIGH + 0.02, (u, t) => lerpK(t, [[0, 0.088], [0.6, 0.097], [1, 0.106]]) * folds(u, t, 9), 14, 8), p.pants],
          [ellipsoid(0.022, 0.065, 0.05, 8, 6), p.pocket, [out * 0.095, -0.24, 0.0]], // cargo pocket
          [ellipsoid(0.024, 0.014, 0.052, 8, 4), p.pants, [out * 0.097, -0.18, 0.0]] // pocket flap
        ]
      })
      add(knee, {
        cloth: [
          [sculptLimb(SHIN, (u, t) => lerpK(t, [[0, 0.096], [0.15, 0.1], [0.3, 0.089], [1, 0.09]]) * folds(u, t, 14), 14, 8), p.pants],
          [sculpt({ height: 0.05, radial: 14, rings: 2, radius: (u, t) => 0.101 * folds(u, t, 4) }), p.pants, [0, -SHIN + 0.035, 0]] // stacked hem
        ]
      })
      add(ankle, { cloth: sneakerParts(p, out) })
      const foot = new Object3D() // marker at the sole: used by tests, footstep sounds later
      foot.name = `foot${side}`
      foot.position.set(0, -ANKLE_HEIGHT, 0)
      ankle.add(foot)
      Object.assign(this.bones, { [`leg${side}`]: leg, [`knee${side}`]: knee, [`ankle${side}`]: ankle, [`foot${side}`]: foot })
    }
    this.feet = [this.bones.footL, this.bones.footR]

    // ---------------- Torso: athletic, shirtless, tattooed (painted atlas) + Cuban chain ----------------
    add(torso, {
      painted: [
        [sculpt({ height: 0.6, radial: 32, rings: 22, radius: torsoRadius }), null, [0, -0.05, 0], [0, 0, 0], [1, 1, 1], R.torso],
        [sculpt({ height: 0.12, radial: 14, rings: 3, radius: (u, t) => ellipseRadius(u, 0.056 - 0.004 * t, 0.058 - 0.004 * t) }), null, [0, 0.5, 0.008], [0, 0, 0], [1, 1, 1], R.plain] // neck
      ],
      gold: cubanChain()
    })

    // ---------------- Arms: deltoids, biceps/triceps, forearms; hands; bracelet / band ----------------
    for (const [side, x] of [['L', -0.205], ['R', 0.205]]) {
      const left = x < 0
      const arm = bone(`arm${side}`, torso, x, 0.455, 0.005)
      arm.rotation.z = left ? -0.12 : 0.12
      const elbow = bone(`elbow${side}`, arm, 0, -0.29, 0)
      add(arm, { painted: [[sculptLimb(0.36, upperArmRadius, 18, 16), null, [0, 0.04, 0], [0, 0, 0], [1, 1, 1], left ? R.upperArmL : R.upperArmR]] })
      add(elbow, {
        painted: [
          [sculptLimb(0.255, forearmRadius(left), 16, 10), null, [0, 0.015, 0], [0, 0, 0], [1, 1, 1], left ? R.forearmL : R.forearmR],
          [ellipsoid(0.026, 0.048, 0.04, 10, 8), null, [0, -0.29, -0.003], [0, 0, 0], [1, 1, 1], R.plain], // palm
          [ellipsoid(0.024, 0.032, 0.034, 10, 6), null, [0, -0.335, -0.012], [0.35, 0, 0], [1, 1, 1], R.plain], // curled fingers
          [ellipsoid(0.011, 0.026, 0.011, 8, 6), null, [left ? 0.02 : -0.02, -0.285, -0.03], [0.4, 0, left ? -0.5 : 0.5], [1, 1, 1], R.plain] // thumb
        ],
        cloth: left ? [[sculpt({ height: 0.03, radial: 14, rings: 1, radius: () => 0.04 }), p.waistband, [0, -0.258, 0]]] : [],
        gold: left ? [] : braceletLinks(-0.255)
      })
      Object.assign(this.bones, { [`arm${side}`]: arm, [`elbow${side}`]: elbow })
    }

    // ---------------- Head: sculpted face + features ----------------
    add(head, {
      painted: [
        [sculpt({ height: 0.255, radial: 28, rings: 20, radius: headRadius }), null, [0, -0.012, 0.012], [0, 0, 0], [1, 1, 1], R.plain],
        [ellipsoid(0.011, 0.03, 0.012, 8, 6), null, [0, 0.126, -0.091], [0.25, 0, 0], [1, 1, 1], R.plain], // nose bridge
        [ellipsoid(0.016, 0.013, 0.015, 10, 6), null, [0, 0.102, -0.099], [0, 0, 0], [1, 1, 1], R.plain], // nose tip
        [ellipsoid(0.012, 0.01, 0.011, 8, 6), null, [-0.015, 0.097, -0.092], [0, 0, 0], [1, 1, 1], R.plain], // nostril wings
        [ellipsoid(0.012, 0.01, 0.011, 8, 6), null, [0.015, 0.097, -0.092], [0, 0, 0], [1, 1, 1], R.plain],
        [ellipsoid(0.012, 0.029, 0.021, 8, 6), null, [-0.085, 0.135, 0.008], [0, -0.3, 0], [1, 1, 1], R.plain], // ears
        [ellipsoid(0.012, 0.029, 0.021, 8, 6), null, [0.085, 0.135, 0.008], [0, 0.3, 0], [1, 1, 1], R.plain]
      ],
      detail: [
        [ellipsoid(0.027, 0.0075, 0.011, 12, 6), p.lips, [0, 0.077, -0.09]], // upper lip
        [ellipsoid(0.025, 0.0095, 0.012, 12, 6), p.lips, [0, 0.063, -0.087]], // lower lip
        [ellipsoid(0.023, 0.0016, 0.004, 10, 4), p.mouthLine, [0, 0.0705, -0.097]],
        [ellipsoid(0.023, 0.005, 0.007, 10, 4), p.brow, [-0.042, 0.18, -0.087], [0, 0, 0.06]], // brows (straight, focused)
        [ellipsoid(0.023, 0.005, 0.007, 10, 4), p.brow, [0.042, 0.18, -0.087], [0, 0, -0.06]],
        [sculpt({ height: 0.1, radial: 24, rings: 6, radius: (u, t) => headRadius(u, 0.7 + 0.3 * t) * 1.035 }), p.hair, [0, 0.166, 0.012]] // scalp
      ]
    })

    // Eyes (own bone for blinking): whites, irises, pupils, glints, lash lines.
    const eyeParts = []
    for (const s of [-1, 1]) {
      const ex = s * 0.041
      eyeParts.push(
        [ellipsoid(0.017, 0.0088, 0.009, 12, 6), p.eyeWhite, [ex, -0.001, 0]], // almond, relaxed
        [ellipsoid(0.0085, 0.0085, 0.004, 10, 6), p.iris, [ex, 0, -0.0075]],
        [ellipsoid(0.0042, 0.0042, 0.002, 6, 3), p.pupil, [ex, 0, -0.0105]],
        [ellipsoid(0.0018, 0.0018, 0.001, 4, 2), p.eyeWhite, [ex + 0.003, 0.003, -0.0118]], // glint
        [ellipsoid(0.019, 0.0034, 0.006, 8, 3), p.lash, [ex, 0.0068, -0.005], [0.2, 0, 0]] // upper lid / lash line: heavier = calm, confident
      )
    }
    add(eyes, { detail: eyeParts })

    // Hair bone: barrel twists, bandana band + knot + tails.
    add(hair, {
      detail: barrelTwists(p.hair),
      painted: [
        [sculpt({ height: 0.045, radial: 28, rings: 2, radius: (u, t) => headRadius(u, 0.8 + 0.06 * t) * 1.06 + 0.004 }), null, [0, -0.06, -0.012], [0.22, 0, 0], [1, 1, 1], R.bandana],
        [ellipsoid(0.026, 0.021, 0.02, 10, 6), null, [0, -0.07, 0.098], [0, 0, 0], [1, 1, 1], R.bandana], // knot
        [sculptLimb(0.13, (u, t) => ellipseRadius(u, 0.017 * (0.5 + 0.5 * t), 0.004), 8, 4), null, [-0.012, -0.075, 0.105], [-0.45, 0, -0.25], [1, 1, 1], R.bandana], // tails
        [sculptLimb(0.105, (u, t) => ellipseRadius(u, 0.016 * (0.5 + 0.5 * t), 0.004), 8, 4), null, [0.014, -0.075, 0.104], [-0.35, 0, 0.3], [1, 1, 1], R.bandana]
      ]
    })
  }
}

/* ---------------- sculpt radius functions (anatomy) ---------------- */

/** Athletic torso: waist → lats → chest → shoulders → neck base, with pecs, abs, spine and blades. */
function torsoRadius (u, t) {
  const a = lerpK(t, [[0, 0.152], [0.22, 0.152], [0.55, 0.178], [0.72, 0.19], [0.86, 0.2], [0.95, 0.14], [1, 0.07]])
  const b = lerpK(t, [[0, 0.104], [0.3, 0.106], [0.6, 0.118], [0.74, 0.124], [0.88, 0.102], [1, 0.06]])
  let r = ellipseRadius(u, a, b)
  const front = uDist(u, 0.25)
  const back = uDist(u, 0.75)
  // Pectorals (two masses either side of the sternum) with a defined lower edge.
  r += 0.024 * (bump(uDist(u, 0.25 - 0.055), 0, 0.045) + bump(uDist(u, 0.25 + 0.055), 0, 0.045)) * bump(t, 0.71, 0.07)
  r -= 0.006 * bump(front, 0, 0.11) * bump(t, 0.6, 0.025)
  // Abs: two columns × three rows, with a center groove (linea alba).
  for (const row of [0.2, 0.32, 0.44]) r += 0.006 * (bump(front, 0.022, 0.014)) * bump(t, row, 0.035)
  r -= 0.004 * bump(front, 0, 0.006) * smoothstep(1 - Math.abs(t - 0.35) / 0.3)
  // Back: spine groove, shoulder blades, lats.
  r -= 0.008 * bump(back, 0, 0.012) * smoothstep(t * 3)
  r += 0.012 * bump(back, 0.07, 0.035) * bump(t, 0.72, 0.08)
  r += 0.008 * (bump(uDist(u, 0), 0, 0.06) + bump(uDist(u, 0.5), 0, 0.06)) * bump(t, 0.58, 0.12)
  return r
}

/** Upper arm (t = 0 elbow → 1 shoulder): biceps (front), triceps (back), deltoid cap. */
function upperArmRadius (u, t) {
  let r = lerpK(t, [[0, 0.043], [0.35, 0.05], [0.6, 0.054], [0.78, 0.066], [1, 0.066]])
  r += 0.012 * bump(uDist(u, 0.25), 0, 0.1) * bump(t, 0.5, 0.16) // biceps
  r += 0.008 * bump(uDist(u, 0.75), 0, 0.12) * bump(t, 0.6, 0.18) // triceps
  if (t > 0.78) r *= Math.sqrt(Math.max(0, 1 - ((t - 0.78) / 0.22) ** 2)) // fully rounded deltoid cap (no flat top)
  return r
}

/** Forearm (t = 0 wrist → 1 elbow): taper with brachioradialis bulk on the outer side. */
function forearmRadius (left) {
  const outer = left ? 0 : 0.5
  return (u, t) => {
    let r = lerpK(t, [[0, 0.032], [0.3, 0.036], [0.7, 0.047], [0.92, 0.045], [1, 0.03]])
    r += 0.007 * bump(uDist(u, outer), 0, 0.12) * bump(t, 0.72, 0.15)
    return r
  }
}

/** Head (t = 0 chin → 1 crown): jaw, chin, cheekbones, eye sockets, brow ridge, occiput. */
function headRadius (u, t) {
  const a = lerpK(t, [[0, 0.03], [0.07, 0.055], [0.2, 0.07], [0.38, 0.076], [0.55, 0.081], [0.7, 0.083], [0.84, 0.077], [0.94, 0.055], [1, 0.002]])
  const b = lerpK(t, [[0, 0.035], [0.1, 0.066], [0.3, 0.086], [0.55, 0.094], [0.75, 0.097], [0.9, 0.083], [1, 0.002]])
  let r = ellipseRadius(u, a, b)
  const front = uDist(u, 0.25)
  r += 0.012 * bump(front, 0, 0.06) * bump(t, 0.07, 0.05) // chin
  r += 0.005 * (bump(uDist(u, 0), 0, 0.05) + bump(uDist(u, 0.5), 0, 0.05)) * bump(t, 0.2, 0.06) // jaw angles
  r += 0.008 * bump(front, 0.075, 0.03) * bump(t, 0.55, 0.06) // cheekbones
  r -= 0.009 * bump(front, 0.042, 0.022) * bump(t, 0.63, 0.04) // eye sockets
  r += 0.006 * bump(front, 0, 0.11) * bump(t, 0.72, 0.035) // brow ridge
  r += 0.005 * bump(front, 0, 0.07) * bump(t, 0.3, 0.05) // mouth area
  r += 0.008 * bump(uDist(u, 0.75), 0, 0.12) * bump(t, 0.62, 0.12) // occiput
  return r
}

/* ---------------- part builders ---------------- */

/** Black-and-red high-top sneaker (ankle bone space; sole bottom at y = −ANKLE_HEIGHT). */
function sneakerParts (p, out) {
  // Sculpted along +Y, then rotated so +Y points forward (−Z): heel at z = +0.09, toe at z = −0.21.
  const along = [-Math.PI / 2, 0, 0]
  const sole = sculpt({ height: 0.3, radial: 12, rings: 6, radius: (u, t) => ellipseRadius(u, 0.074, 0.022) * Math.sqrt(Math.min(1, t * 8, (1 - t) * 6)) })
  const midsole = sculpt({ height: 0.3, radial: 12, rings: 4, radius: (u, t) => ellipseRadius(u, 0.077, 0.007) * Math.sqrt(Math.min(1, t * 8, (1 - t) * 6)) })
  const hv = (t) => lerpK(t, [[0, 0.06], [0.3, 0.058], [0.65, 0.038], [0.92, 0.024], [1, 0.012]])
  const upper = sculpt({
    height: 0.29,
    radial: 14,
    rings: 8,
    radius: (u, t) => ellipseRadius(u, 0.066 * Math.sqrt(Math.min(1, (1 - t) * 5)), hv(t)),
    offset: (u, t) => [0, hv(t)] // flat bottom: each ring's bottom sits on the sole
  })
  return [
    [sole, p.sole, [0, -ANKLE_HEIGHT + 0.022, 0.09], along],
    [midsole, p.shoeRed, [0, -ANKLE_HEIGHT + 0.042, 0.09], along],
    [upper, p.shoe, [0, -ANKLE_HEIGHT + 0.044, 0.09], along],
    [ellipsoid(0.07, 0.045, 0.03, 10, 6), p.shoeRed, [0, -0.035, 0.075]], // heel counter
    [ellipsoid(0.008, 0.026, 0.07, 6, 6), p.shoeRed, [out * 0.064, -0.05, -0.03]], // side panel
    [ellipsoid(0.074, 0.02, 0.08, 10, 4), p.shoe, [0, 0.025, 0.02]], // padded high-top collar
    ...[0, 1, 2, 3].map((i) => [ellipsoid(0.028, 0.004, 0.006, 6, 3), p.shoeRed, [0, 0.012 - i * 0.014, -0.045 - i * 0.028], [0.6, 0, 0]]) // laces
  ]
}

/** Barrel twists: thick rope strands from the crown, arcing out over the bandana and falling to the neck. */
function barrelTwists (color) {
  const parts = []
  const strands = [
    // [angle° around the head (0 = back), root tilt, length of the hanging part, start height]
    [0, 0.5, 0.26, 0.02], [25, 0.55, 0.25, 0.02], [-25, 0.55, 0.25, 0.02], [50, 0.65, 0.23, 0.015], [-50, 0.65, 0.23, 0.015],
    [78, 0.75, 0.2, 0.01], [-78, 0.75, 0.2, 0.01], [105, 0.85, 0.16, 0.005], [-105, 0.85, 0.16, 0.005],
    [125, 0.95, 0.09, 0.0], [-125, 0.95, 0.09, 0.0], [12, 0.25, 0.22, 0.04], [-12, 0.25, 0.22, 0.04],
    [62, 0.35, 0.2, 0.035], [-62, 0.35, 0.2, 0.035] // forehead left clear so the bandana shows
  ]
  const e = new Euler()
  const v = new Vector3()
  for (const [deg, tilt, hang, y0] of strands) {
    const a = (deg * Math.PI) / 180
    const dir = [Math.sin(a), Math.cos(a)] // outward direction (x, z): 0° = back (+Z)
    const root = [dir[0] * 0.045, y0, dir[1] * 0.045 - 0.01]
    // Segment 1 bows outward from the crown; segment 2 hangs down from its end.
    const rot1 = [-(tilt + 0.9) * dir[1], 0, (tilt + 0.9) * dir[0]]
    const len1 = 0.085
    parts.push([twistStrand(len1, 0.021, 0.02, 1.2, 6, 5), color, root, rot1])
    v.set(0, -len1, 0).applyEuler(e.set(...rot1))
    const mid = [root[0] + v.x, root[1] + v.y, root[2] + v.z]
    const rot2 = [-0.22 * dir[1], 0, 0.22 * dir[0]]
    parts.push([twistStrand(hang, 0.02, 0.016, 2.6, 6, 7), color, mid, rot2])
  }
  return parts
}

/** Thick gold Cuban link chain lying around the neck base and down to the sternum (torso bone space). */
function cubanChain () {
  const curve = new CatmullRomCurve3([
    new Vector3(0, 0.555, 0.07), new Vector3(0.075, 0.55, 0.035), new Vector3(0.098, 0.52, -0.045),
    new Vector3(0.07, 0.465, -0.118), new Vector3(0, 0.418, -0.142),
    new Vector3(-0.07, 0.465, -0.118), new Vector3(-0.098, 0.52, -0.045), new Vector3(-0.075, 0.55, 0.035)
  ], true, 'centripetal')
  const links = 30
  const parts = []
  const tangent = new Vector3()
  const outward = new Vector3()
  const side = new Vector3()
  const basis = new Matrix4()
  const e = new Euler()
  for (let i = 0; i < links; i++) {
    const t = i / links
    const point = curve.getPointAt(t)
    curve.getTangentAt(t, tangent)
    outward.set(point.x, 0, point.z + 0.02).normalize() // away from the neck/chest
    outward.addScaledVector(tangent, -outward.dot(tangent)).normalize()
    side.crossVectors(outward, tangent)
    basis.makeBasis(tangent, side, outward) // link ring lies flat on the body, long axis along the chain
    e.setFromRotationMatrix(basis)
    const twist = (i % 2 === 0 ? 1 : -1) * 0.55 // alternating twist: the Cuban interlock look
    const link = new TorusGeometry(0.0128, 0.0058, 4, 8)
    link.scale(1, 0.72, 0.62)
    link.rotateX(twist)
    parts.push([link, null, point.toArray(), [e.x, e.y, e.z]])
  }
  return parts
}

/** Gold Cuban bracelet around the right wrist (elbow bone space). */
function braceletLinks (y) {
  const parts = []
  const n = 12
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const link = new TorusGeometry(0.009, 0.004, 3, 6)
    link.scale(1, 0.7, 0.6)
    link.rotateX((i % 2 ? 1 : -1) * 0.55)
    parts.push([link, null, [Math.cos(a) * 0.036, y, Math.sin(a) * 0.036], [0, -a + Math.PI / 2, Math.PI / 2]])
  }
  return parts
}

/* ---------------- helpers ---------------- */

/** Smooth piecewise interpolation through [t, value] keys (smoothstep between keys). */
function lerpK (t, keys) {
  if (t <= keys[0][0]) return keys[0][1]
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i]
    const [t0, v0] = keys[i - 1]
    if (t <= t1) return v0 + (v1 - v0) * smoothstep((t - t0) / (t1 - t0))
  }
  return keys[keys.length - 1][1]
}

function triangles (geometry) {
  return geometry.index ? geometry.index.count / 3 : geometry.attributes.position.count / 3
}
