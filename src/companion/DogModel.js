import { Group, MeshStandardMaterial, TorusGeometry } from 'three'
import { attachParts, bone, bump, countTriangles, ellipseRadius, ellipsoid, sculpt, sculptLimb, uDist } from '../utils/lowpoly.js'
import { smoothstep } from '../utils/math.js'

/** Leg length from the shoulder/hip joint to the ground (m). */
export const DOG_LEG = 0.42
/** Body (torso) pivot height above the ground when standing. */
export const DOG_BODY_Y = 0.46

/** Sculpts along +Y, then this rotation lays the part along the body pointing forward (−Z). */
const ALONG = [-Math.PI / 2, 0, 0]

/**
 * The player's companion: a stylish, muscular street dog (pit-bull-type mix) with a smooth
 * sculpted build: deep chest, tucked waist, heavy shoulders and haunches, broad head with strong
 * cheeks, rose ears, white chest/muzzle/socks, tongue out, whip tail, and a vintage chain
 * collar (worn metal with a glowing cloud tag).
 *
 * Sculpt convention for parts laid along the body (rotated by ALONG): ring u = 0.25 is the
 * underside, u = 0.75 the top, u = 0 the left side, u = 0.5 the right side; t = 0 at the rear
 * of the part, t = 1 at the front.
 *
 * Bones: root → body → neck → head → earL / earR / tongue, body → legFL / legFR / legBL / legBR,
 * body → tail. Faces −Z, paws at y = 0, ~0.5 m at the shoulder. RENDERING ONLY.
 */
export class DogModel {
  /**
   * @param {object} opts
   * @param {typeof import('../config.js').config.companion} opts.config palette + accent
   * @param {import('three').Texture|null} [opts.envMap] reflections for the chain
   */
  constructor ({ config, envMap = null }) {
    this.config = config
    this.materials = {
      coat: new MeshStandardMaterial({ vertexColors: true, roughness: 0.68, metalness: 0 }),
      detail: new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0 }), // nose, eyes, tongue
      metal: new MeshStandardMaterial({ color: config.palette.chain, metalness: 1, roughness: 0.42, envMap, envMapIntensity: 1.1 }),
      glow: new MeshStandardMaterial({ roughness: 0.3, metalness: 0 })
    }
    this.setAccentColor(config.accentColor)
    this.root = new Group()
    this.root.name = 'dog'
    this.meshes = []
    this._build()
  }

  /** @param {number} hex emissive accent (collar tag) */
  setAccentColor (hex) {
    this.materials.glow.color.setHex(hex)
    this.materials.glow.emissive.setHex(hex)
    this.materials.glow.emissiveIntensity = this.config.accentIntensity
  }

  get triangleCount () {
    return countTriangles(this.meshes)
  }

  dispose () {
    for (const mesh of this.meshes) mesh.geometry.dispose()
    for (const material of Object.values(this.materials)) material.dispose()
    this.root.removeFromParent()
  }

  /** @private */
  _build () {
    const p = this.config.palette
    const add = (target, parts) => attachParts(target, this.materials, parts, this.meshes)

    const body = bone('body', this.root, 0, DOG_BODY_Y, 0)
    const neck = bone('neck', body, 0, 0.06, -0.27)
    const head = bone('head', neck, 0, 0.13, -0.07)
    const earL = bone('earL', head, -0.06, 0.07, 0.035)
    const earR = bone('earR', head, 0.06, 0.07, 0.035)
    const tongue = bone('tongue', head, 0, -0.045, -0.15)
    const tail = bone('tail', body, 0, 0.07, 0.31)
    tail.rotation.x = -2.3 // carried back and up
    this.bones = { body, neck, head, earL, earR, tongue, tail }

    // ---- Body: one sculpted barrel from rump (t = 0) to chest (t = 1) ----
    const barrel = sculpt({
      height: 0.64,
      radial: 22,
      rings: 18,
      radius: (u, t) => {
        const a = lerpK(t, [[0, 0.05], [0.1, 0.115], [0.25, 0.13], [0.5, 0.108], [0.74, 0.145], [0.9, 0.14], [1, 0.05]])
        const b = lerpK(t, [[0, 0.06], [0.12, 0.12], [0.3, 0.13], [0.52, 0.112], [0.76, 0.16], [0.92, 0.14], [1, 0.05]])
        let r = ellipseRadius(u, a, b)
        r += 0.016 * (bump(uDist(u, 0), 0, 0.08) + bump(uDist(u, 0.5), 0, 0.08)) * bump(t, 0.78, 0.08) // shoulders
        r += 0.018 * (bump(uDist(u, 0.08), 0, 0.07) + bump(uDist(u, 0.42), 0, 0.07)) * bump(t, 0.2, 0.08) // haunches
        r += 0.006 * bump(uDist(u, 0.75), 0, 0.03) * smoothstep(t * 2) // spine ridge
        return r
      },
      // Tuck the belly up at the waist and drop the deep chest (original z → vertical after ALONG).
      offset: (u, t) => [0, 0.03 * bump(t, 0.5, 0.12) - 0.025 * bump(t, 0.8, 0.1)]
    })
    add(body, {
      coat: [
        [barrel, p.coat, [0, 0, 0.32], ALONG],
        [ellipsoid(0.085, 0.11, 0.06, 12, 8), p.white, [0, -0.05, -0.28], [0.35, 0, 0]] // chest blaze
      ]
    })

    // ---- Neck: thick, angled forward/up; vintage chain collar + glowing cloud tag ----
    const links = []
    const n = 24 // enough links to close the loop: circumference ≈ 0.55 m / 24 ≈ link length
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const link = new TorusGeometry(0.0135, 0.0048, 4, 8)
      link.scale(1, 0.75, 1)
      link.rotateY((i % 2) * Math.PI / 2) // classic alternating chain links
      links.push([link, null, [Math.sin(a) * 0.094, 0.03 + Math.cos(a) * 0.02, -Math.cos(a) * 0.086 - 0.01], [0.55, a, 0]])
    }
    add(neck, {
      coat: [[sculpt({ height: 0.2, radial: 16, rings: 6, radius: (u, t) => ellipseRadius(u, 0.078 - 0.016 * t, 0.085 - 0.02 * t) }), p.coat, [0, -0.04, 0.02], [-0.75, 0, 0]]],
      metal: [...links, [new TorusGeometry(0.012, 0.0035, 4, 8), null, [0, -0.045, -0.105], [0, Math.PI / 2, 0]]], // tag ring
      glow: cloudTag(0, -0.075, -0.108)
    })

    // ---- Head: broad skull, strong cheeks, defined stop, white muzzle ----
    const skull = sculpt({
      height: 0.2,
      radial: 18,
      rings: 12,
      radius: (u, t) => {
        const a = lerpK(t, [[0, 0.03], [0.12, 0.07], [0.35, 0.082], [0.55, 0.075], [0.7, 0.055], [1, 0.04]])
        const b = lerpK(t, [[0, 0.03], [0.12, 0.07], [0.4, 0.078], [0.58, 0.06], [0.75, 0.045], [1, 0.035]])
        return ellipseRadius(u, a, b) + 0.01 * (bump(uDist(u, 0), 0, 0.08) + bump(uDist(u, 0.5), 0, 0.08)) * bump(t, 0.42, 0.1) // cheek muscles
      },
      offset: (u, t) => [0, 0.03 * smoothstep((t - 0.5) * 3)] // muzzle sits lower than the skull (the "stop")
    })
    add(head, {
      coat: [
        [skull, p.coat, [0, 0.01, 0.06], ALONG],
        [ellipsoid(0.05, 0.035, 0.055, 12, 8), p.white, [0, -0.025, -0.1]], // muzzle
        [ellipsoid(0.04, 0.02, 0.045, 10, 6), p.white, [0, -0.052, -0.088]], // chin / lower jaw
        [ellipsoid(0.012, 0.02, 0.006, 6, 4), p.white, [0, 0.055, -0.07], [-0.5, 0, 0]], // blaze between the eyes
        [ellipsoid(0.018, 0.005, 0.008, 8, 4), p.coatDark, [-0.048, 0.06, -0.075], [0, 0.4, 0.28]], // brows (inner ends up: friendly)
        [ellipsoid(0.018, 0.005, 0.008, 8, 4), p.coatDark, [0.048, 0.06, -0.075], [0, -0.4, -0.28]]
      ],
      detail: [
        [ellipsoid(0.023, 0.016, 0.016, 10, 6), p.nose, [0, -0.004, -0.152]],
        // On the skull surface (skull half-width ≈ 0.059 at this height), angled slightly forward.
        [ellipsoid(0.013, 0.014, 0.012, 10, 6), p.eye, [-0.052, 0.042, -0.07], [0, 0.5, 0]],
        [ellipsoid(0.013, 0.014, 0.012, 10, 6), p.eye, [0.052, 0.042, -0.07], [0, -0.5, 0]],
        [ellipsoid(0.0045, 0.0045, 0.003, 4, 2), p.white, [-0.056, 0.048, -0.08]], // eye glints
        [ellipsoid(0.0045, 0.0045, 0.003, 4, 2), p.white, [0.06, 0.048, -0.078]]
      ]
    })

    // Rose ears (own bones → flop with the trot).
    for (const [ear, side] of [[earL, -1], [earR, 1]]) {
      add(ear, {
        coat: [
          [ellipsoid(0.03, 0.033, 0.008, 8, 6), p.coatDark, [side * 0.012, 0.012, 0], [0.2, 0, side * 0.55]],
          [ellipsoid(0.022, 0.016, 0.008, 8, 4), p.coatDark, [side * 0.035, 0.0, -0.012], [0.9, 0, side * 1.2]] // folded tip
        ]
      })
    }
    add(tongue, { detail: [[ellipsoid(0.02, 0.005, 0.034, 8, 4), p.tongue, [0, 0, -0.018], [0.45, 0, 0]]] })

    // ---- Legs: muscular upper legs, back legs angled at the hock, white front socks ----
    const legs = [['FL', -0.085, -0.2, true], ['FR', 0.085, -0.2, true], ['BL', -0.088, 0.21, false], ['BR', 0.088, 0.21, false]]
    for (const [name, x, z, front] of legs) {
      const leg = bone(`leg${name}`, body, x, DOG_LEG - DOG_BODY_Y, z) // joint exactly DOG_LEG above the ground
      const length = DOG_LEG - 0.03
      const limbShape = sculptLimb(length, (u, t) => {
        const r = front
          ? lerpK(t, [[0, 0.026], [0.25, 0.03], [0.55, 0.04], [0.85, 0.06], [1, 0.05]])
          : lerpK(t, [[0, 0.025], [0.3, 0.03], [0.5, 0.04], [0.8, 0.072], [1, 0.06]])
        return r * (0.75 + 0.25 * Math.sqrt(Math.min(1, (1 - t) * 10)))
      }, 12, 10)
      if (!front) { // bend the back leg: the hock sits behind the line
        const pos = limbShape.attributes.position
        for (let i = 0; i < pos.count; i++) {
          const t = 1 + pos.getY(i) / length // 1 at the joint, 0 at the paw
          pos.setZ(i, pos.getZ(i) + 0.05 * bump(t, 0.35, 0.18) - 0.02 * bump(t, 0.85, 0.12))
        }
        limbShape.computeVertexNormals()
      }
      add(leg, {
        coat: [
          [limbShape, p.coat],
          [sculpt({ height: 0.06, radial: 10, rings: 2, radius: () => (front ? 0.031 : 0.03) }), front ? p.white : p.coat, [0, -DOG_LEG + 0.035, 0]], // sock
          [ellipsoid(0.034, 0.022, 0.045, 10, 6), front ? p.white : p.coatDark, [0, -DOG_LEG + 0.022, -0.012]] // paw (bottom at the ground)
        ]
      })
      this.bones[`leg${name}`] = leg
    }

    // ---- Tail: tapered whip, wags around its base ----
    add(tail, { coat: [[sculptLimb(0.26, (u, t) => 0.008 + 0.02 * t, 8, 6), p.coat]] })
  }
}

/** Small glowing cloud tag on the collar (three flattened spheres). */
function cloudTag (x, y, z) {
  const s = 0.6
  return [
    [ellipsoid(0.024 * s, 0.02 * s, 0.008, 8, 4), null, [x - 0.025 * s, y - 0.004 * s, z]],
    [ellipsoid(0.032 * s, 0.028 * s, 0.009, 8, 4), null, [x, y + 0.01 * s, z]],
    [ellipsoid(0.022 * s, 0.018 * s, 0.008, 8, 4), null, [x + 0.027 * s, y - 0.005 * s, z]]
  ]
}

/** Smooth piecewise interpolation through [t, value] keys. */
function lerpK (t, keys) {
  if (t <= keys[0][0]) return keys[0][1]
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i]
    const [t0, v0] = keys[i - 1]
    if (t <= t1) return v0 + (v1 - v0) * smoothstep((t - t0) / (t1 - t0))
  }
  return keys[keys.length - 1][1]
}
