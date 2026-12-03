import { Box3, Vector3 } from 'three'
import { Environment } from './Environment.js'
import { Lighting } from './Lighting.js'
import { createWorldMaterials } from './materials.js'
import { WorldKit } from './props/WorldKit.js'
import { StaticBatch } from './StaticBatch.js'
import { buildCompute } from './zones/ComputeZone.js'
import { buildHub } from './zones/HubZone.js'
import { buildIdentity } from './zones/IdentityZone.js'
import { buildSecurity } from './zones/SecurityZone.js'
import { buildSignMounts } from './props/signMounts.js'
import { campusBuildings } from './props/campusBuildings.js'
import { SIGNS } from '../content/signage.js'
import { CABLE_Y, NETWORK_LINKS, NETWORK_NODES } from './network/campusNetwork.js'

export const WORLD_TAG = 'world'

/**
 * The Cloud Campus: lighting rig, backdrop, the hub and three zones, perimeter, colliders.
 * Replaces the Phase 1–3 test scene.
 *
 * Build order: materials → lighting → environment → zones (via WorldKit: static parts go into one
 * StaticBatch, colliders into the CollisionWorld, anchors are recorded) → bounds → instancing →
 * merge the batch into one mesh per material.
 *
 * `anchors` exposes positions later phases need: `nodes` (network components), `terminals` (info
 * terminals), `spots.spawn`. `network` holds every cable's curve (Phase 7): packets ride the same curves.
 */
export class World {
  /**
   * @param {object} opts
   * @param {import('three').Scene} opts.scene
   * @param {import('../physics/CollisionWorld.js').CollisionWorld|null} opts.collision
   * @param {typeof import('../config.js').config} opts.config full config (world + lighting)
   * @param {import('three').Texture|null} [opts.environment] prefiltered environment map (IBL)
   */
  constructor ({ scene, collision, config, environment = null }) {
    this.scene = scene
    this.collision = collision
    this.config = config

    const { materials, glow } = createWorldMaterials()
    this.materials = materials
    this.glow = glow
    const batch = new StaticBatch()

    this.lighting = new Lighting({ scene, config: config.lighting, environment })
    this.environment = new Environment({ scene, config: config.world, batch })

    const kit = new WorldKit({ batch, collision, scene, materials, lighting: this.lighting })
    kit.tag = WORLD_TAG
    buildHub(kit)
    buildCompute(kit)
    buildSecurity(kit)
    buildIdentity(kit)
    campusBuildings(kit) // Phase 11E: academic buildings in the corners + the Harborwalk
    buildSignMounts(kit, SIGNS) // Phase 11C: posts, kiosks, gantries (the text is drawn by visuals/SignRenderer)
    this.network = this._buildNetwork(kit)
    this._buildBounds(kit)
    this.instanced = kit.finalizeInstances()

    this.partCount = batch.partCount
    this.staticMeshes = batch.build(materials)
    this.staticMeshes.forEach((m) => scene.add(m))
    this.kit = kit
    this.anchors = kit.anchors
  }

  /** The shadow area follows this object (set once the player exists). */
  set followTarget (object) {
    this.lighting.followTarget = object
  }

  /** @param {number} dt @param {number} elapsed */
  update (dt, elapsed) {
    this.environment.update(dt, elapsed)
    this.lighting.update(dt)
    for (const a of this.kit.animated) a.update(dt, elapsed)
    // "Breathing" neon: each zone's glow brightness pulses slowly, out of phase with the others.
    const amp = this.config.world.glowPulse
    let phase = 0
    for (const g of Object.values(this.glow)) {
      g.material.color.copy(g.base).multiplyScalar(g.intensity * (1 + amp * Math.sin(elapsed * 1.3 + phase)))
      phase += 1.7
    }
  }

  /** @param {import('../core/Debug.js').Debug} debug */
  addDebugControls (debug) {
    const f = debug.addFolder('World')
    const stats = {
      staticParts: this.partCount,
      staticMeshes: this.staticMeshes.length,
      colliders: this.collision?.colliders.filter((c) => c.tag === WORLD_TAG).length ?? 0,
      terminals: this.anchors.terminals.length
    }
    for (const key of Object.keys(stats)) f.add(stats, key).disable()
    f.add(this.config.world, 'glowPulse', 0, 0.5, 0.01).name('glow pulse')
    f.add(this.scene.fog, 'density', 0, 0.03, 0.0005).name('fog density')
    f.close()
    this.lighting.addDebugControls(debug)
    debug.ctx.renderer.addBloomDebugControls(debug)
  }

  /** World-space bounds of everything solid (for tests and the minimap later). */
  colliderBounds () {
    const box = new Box3()
    for (const c of this.collision?.colliders ?? []) {
      if (c.tag !== WORLD_TAG) continue
      box.expandByPoint(new Vector3(c.min.x, c.min.y, c.min.z))
      box.expandByPoint(new Vector3(c.max.x, c.max.y, c.max.z))
    }
    return box
  }

  dispose () {
    this.collision?.removeByTag(WORLD_TAG)
    for (const m of [...this.staticMeshes, ...this.kit.objects]) {
      m.removeFromParent()
      m.traverse((o) => {
        o.geometry?.dispose()
        if (o.material && !Object.values(this.materials).includes(o.material)) o.material.dispose?.()
      })
    }
    for (const material of Object.values(this.materials)) material.dispose()
    this.environment.dispose()
    this.lighting.dispose()
  }

  /**
   * Draws every network cable (one tube per link, merged into the zone glow batch) and keeps its
   * curve, its arc length and the node positions for the traffic simulation and the packet renderer.
   * @private
   */
  _buildNetwork (kit) {
    const curves = new Map()
    const lengths = {}
    for (const link of NETWORK_LINKS) {
      const points = link.points.map(([x, z]) => [x, CABLE_Y, z])
      const approx = points.reduce((len, p, i) => (i ? len + Math.hypot(p[0] - points[i - 1][0], p[2] - points[i - 1][2]) : 0), 0)
      const curve = kit.cable(points, { zone: link.zone, segments: Math.max(12, Math.round(approx * 1.5)) })
      curve.arcLengthDivisions = Math.max(200, Math.round(approx * 8)) // precise constant-speed lookup
      curve.updateArcLengths()
      curves.set(link.id, curve)
      lengths[link.id] = curve.getLength()
    }
    const nodes = Object.fromEntries(NETWORK_NODES.map((n) => [n.id, new Vector3(n.at[0], CABLE_Y, n.at[1])]))
    return { curves, lengths, nodes }
  }

  /**
   * Perimeter: visible railings just inside the platform edge, plus invisible walls (blocksCamera
   * false) so nothing can leave the platform. The railing has a gap where the gateway path meets
   * the arch.
   * @private
   */
  _buildBounds (kit) {
    const h = this.config.world.platformSize / 2
    const r = h - 0.6
    kit.railing({ x1: -r, z1: -r, x2: r, z2: -r })
    kit.railing({ x1: -r, z1: -r, x2: -r, z2: r })
    kit.railing({ x1: r, z1: -r, x2: r, z2: r })
    kit.railing({ x1: -r, z1: r, x2: -6.5, z2: r })
    kit.railing({ x1: 6.5, z1: r, x2: r, z2: r })
    const t = 1
    const H = 30
    kit.solid(-h - t, -1, -h - t, h + t, H, -h, false)
    kit.solid(-h - t, -1, h, h + t, H, h + t, false)
    kit.solid(-h - t, -1, -h, -h, H, h, false)
    kit.solid(h, -1, -h, h + t, H, h, false)
  }
}
