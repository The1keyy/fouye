import { Color, ExtrudeGeometry, Group, Mesh, MeshStandardMaterial, Path, Shape, TorusGeometry } from 'three'
import { damp } from '../utils/math.js'

/**
 * Visual security states of the pendant's shield. `null` color = plain gold (idle).
 * The simulation engine drives these through the EventBus (see Player: 'security:indicator').
 */
export const PENDANT_STATES = {
  idle: { color: null, label: 'Idle (gold)' },
  secure: { color: 0x2bff88, label: 'Secure connection / authorized access' },
  traffic: { color: 0x3aa8ff, label: 'Active network traffic' },
  threat: { color: 0xff3344, label: 'Security threat / access denied' }
}

/**
 * The player's signature pendant: a gold cloud with a cybersecurity shield and keyhole at its
 * center, hanging from the Cuban link chain. The shield doubles as an in-world status light.
 *
 * CG CONCEPT: Shapes → extruded geometry.
 * The cloud and shield outlines are 2D paths (arcs + lines, three.js Shape). ExtrudeGeometry sweeps
 * a path into a solid with front/back faces and *bevelled* edges; the bevel catches light, which is
 * what makes metal read as metal. The keyhole is a *hole* path inside the shield shape, so the
 * triangulator cuts it out cleanly (no overlapping geometry).
 *
 * CG CONCEPT: PBR metal + environment reflections; emissive state lighting.
 * Gold is `metalness: 1` with a gold base color: a metal has no diffuse color, its color comes
 * from tinted reflections, so it needs an environment map to reflect (a small studio map from
 * world/reflectionMap.js). The shield's *emissive* term adds light the surface emits regardless of
 * lighting. Animating its intensity creates glow pulses without extra lights (cheap).
 */
export class SecurityPendant {
  /**
   * @param {object} opts
   * @param {typeof import('../config.js').config.character.pendant} opts.config
   * @param {import('three').Texture|null} [opts.envMap] reflections for the metal
   */
  constructor ({ config, envMap = null }) {
    this.config = config
    this.state = 'idle'
    this._timer = 0 // seconds left before a timed state reverts to idle
    this._time = 0
    this._intensity = 0
    this._color = new Color(0x000000)
    this._targetColor = new Color(0x000000)
    this._gold = new Color(config.goldColor)
    this._dark = new Color(0x1a1a1e)

    const metal = { metalness: 1, roughness: config.roughness, envMap, envMapIntensity: config.envMapIntensity }
    this.materials = {
      gold: new MeshStandardMaterial({ color: config.goldColor, ...metal }),
      // The shield: identical gold when idle; emissive light is added for security states.
      shield: new MeshStandardMaterial({ color: config.goldColor, ...metal, emissive: 0x000000, emissiveIntensity: 1 }),
      backing: new MeshStandardMaterial({ color: 0x14161c, metalness: 0.6, roughness: 0.4, envMap })
    }

    this.object3D = new Group()
    this.object3D.name = 'security-pendant'
    this.meshes = buildPendantMeshes(this.materials, config.size)
    this.meshes.forEach((m) => this.object3D.add(m))
  }

  /**
   * Switches the security state.
   * @param {'idle'|'secure'|'traffic'|'threat'} name
   * @param {{ duration?: number }} [opts] seconds until it returns to idle (omit = stays)
   */
  setState (name, { duration } = {}) {
    if (!PENDANT_STATES[name]) throw new Error(`SecurityPendant: unknown state '${name}'`)
    this.state = name
    this._timer = duration ?? 0
    const color = PENDANT_STATES[name].color
    if (color !== null) this._targetColor.setHex(color)
  }

  /** Animates the glow (fade in/out, per-state pulse) and timed reverts. @param {number} dt */
  update (dt) {
    this._time += dt
    if (this._timer > 0) {
      this._timer -= dt
      if (this._timer <= 0) this.setState('idle')
    }
    const c = this.config
    const t = this._time
    let target = 0
    switch (this.state) {
      case 'secure': target = c.glow * (0.8 + 0.2 * Math.sin(t * 2.4)); break // calm breathing
      case 'traffic': target = c.glow * (0.55 + 0.45 * Math.max(0, Math.sin(t * 9))); break // data pulses
      case 'threat': target = c.glow * 1.3 * (Math.sin(t * 18) > 0 ? 1 : 0.15); break // urgent blink
    }
    this._intensity = damp(this._intensity, target, 12, dt)
    if (this.state !== 'idle') this._color.lerp(this._targetColor, Math.min(1, dt * 12))
    const shield = this.materials.shield
    shield.emissive.copy(this._color).multiplyScalar(this._intensity)
    // While lit, darken the shield's gold base and dim its reflections so the state color reads
    // pure (emissive light *adds* to the gold; red on top of bright gold would look salmon).
    const active = Math.min(1, this._intensity / Math.max(c.glow, 1e-6))
    shield.color.copy(this._gold).lerp(this._dark, 0.85 * active)
    shield.envMapIntensity = c.envMapIntensity * (1 - 0.8 * active)
  }

  /** Emissive strength currently applied (0 = plain gold). */
  get glowIntensity () {
    return this._intensity
  }

  dispose () {
    this.meshes.forEach((m) => m.geometry.dispose())
    Object.values(this.materials).forEach((m) => m.dispose())
    this.object3D.removeFromParent()
  }
}

/**
 * Builds the pendant meshes facing −Z, hanging below the origin (the bail is at y ≈ 0).
 * @returns {Mesh[]}
 */
function buildPendantMeshes (materials, size) {
  const s = size
  const extrude = (shape, depth, bevel) => new ExtrudeGeometry(shape, {
    depth: depth * s,
    bevelEnabled: true,
    bevelThickness: bevel * s,
    bevelSize: bevel * s,
    bevelSegments: 1,
    curveSegments: 6
  })

  // Cloud outline (unit ≈ 1 m at size 1, so `size` is the pendant width in meters / 0.11).
  const cloud = new Shape()
  cloud.moveTo(-0.045, -0.026)
  cloud.lineTo(0.042, -0.026)
  cloud.absarc(0.038, -0.004, 0.022, -Math.PI / 2, Math.PI * 0.55, false) // right lobe
  cloud.absarc(0.004, 0.012, 0.031, Math.PI * 0.1, Math.PI * 0.95, false) // top lobe
  cloud.absarc(-0.036, -0.002, 0.024, Math.PI * 0.4, Math.PI * 1.5, false) // left lobe
  cloud.lineTo(-0.045, -0.026)
  const cloudGeo = extrude(scaleShape(cloud, s), 0.01, 0.003)

  // Shield with a keyhole hole.
  const shield = new Shape()
  shield.moveTo(-0.019, 0.02)
  shield.quadraticCurveTo(0, 0.026, 0.019, 0.02)
  shield.lineTo(0.019, 0.002)
  shield.quadraticCurveTo(0.017, -0.016, 0, -0.026)
  shield.quadraticCurveTo(-0.017, -0.016, -0.019, 0.002)
  shield.lineTo(-0.019, 0.02)
  const keyhole = new Path()
  const kr = 0.0058
  const ky = 0.006
  const startAngle = Math.atan2(-0.005, 0.0026) // where the slot meets the circle (right side)
  keyhole.moveTo(-0.0026, -0.013)
  keyhole.lineTo(0.0026, -0.013)
  keyhole.lineTo(0.0026, ky + Math.sin(startAngle) * kr)
  keyhole.absarc(0, ky, kr, startAngle, Math.PI - startAngle, false) // over the top
  keyhole.lineTo(-0.0026, -0.013)
  shield.holes.push(keyhole)
  const shieldGeo = extrude(scaleShape(shield, s), 0.005, 0.0015)

  // Dark backing visible through the keyhole.
  const backing = new Shape()
  backing.absarc(0, 0, 0.0135, 0, Math.PI * 2, false)
  const backingGeo = extrude(scaleShape(backing, s), 0.001, 0)

  // Bail ring the chain passes through.
  const bailGeo = new TorusGeometry(0.009 * s, 0.0028 * s, 6, 14)

  // Assemble: extrusions run along +Z from z = 0; flip to face −Z and stack shield in front of the cloud.
  const meshes = [
    // Depths after the flip: cloud z ∈ [−0.008, 0.008]; backing just in front of the cloud face
    // (z ≈ −0.009, visible only through the keyhole); shield z ∈ [−0.0135, −0.0055].
    place(new Mesh(cloudGeo, materials.gold), 0, -0.04 * s, 0.005 * s, true),
    place(new Mesh(backingGeo, materials.backing), 0, -0.0425 * s, -0.0083 * s, true),
    place(new Mesh(shieldGeo, materials.shield), 0, -0.042 * s, -0.007 * s, true),
    place(new Mesh(bailGeo, materials.gold), 0, -0.003 * s, 0, false)
  ]
  meshes[3].rotation.y = Math.PI / 2 // ring plane sideways: the chain threads through it
  meshes.forEach((m) => { m.castShadow = true })
  return meshes
}

function place (mesh, x, y, z, flip) {
  mesh.position.set(x, y, z)
  if (flip) mesh.rotation.y = Math.PI // extrusion front (+Z) → character front (−Z)
  return mesh
}

/** Returns a copy of a shape scaled uniformly (holes included). */
function scaleShape (shape, s) {
  if (s === 1) return shape
  const scaled = new Shape(shape.getPoints(8).map((p) => p.multiplyScalar(s)))
  for (const hole of shape.holes) scaled.holes.push(new Path(hole.getPoints(8).map((p) => p.multiplyScalar(s))))
  return scaled
}
