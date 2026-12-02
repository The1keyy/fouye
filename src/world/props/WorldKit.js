import {
  Box3, BoxGeometry, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, IcosahedronGeometry, InstancedMesh, Matrix4,
  Object3D, Quaternion, TubeGeometry, Vector3
} from 'three'
import { glowKey, PALETTE, ZONE_COLORS } from '../materials.js'

const _box = new Box3()
const _dummy = new Object3D()

/**
 * Prop-building kit shared by all zones. Every helper adds its geometry to the StaticBatch and,
 * if solid, registers an AABB collider, so "place a prop" is one call and props are always
 * collidable. Positions are world coordinates (meters, y up, floor at y = 0).
 */
export class WorldKit {
  /**
   * @param {object} opts
   * @param {import('../StaticBatch.js').StaticBatch} opts.batch
   * @param {import('../../physics/CollisionWorld.js').CollisionWorld|null} opts.collision
   * @param {import('three').Scene} opts.scene
   * @param {Record<string, import('three').Material>} opts.materials
   * @param {import('../Lighting.js').Lighting|null} opts.lighting
   */
  constructor ({ batch, collision, scene, materials, lighting }) {
    this.batch = batch
    this.collision = collision
    this.scene = scene
    this.materials = materials
    this.lighting = lighting
    this.tag = 'world'
    /** Positions for later systems: network nodes (Phase 7), terminals (Phase 6), spawn… */
    this.anchors = { nodes: {}, terminals: [], spots: {}, lights: {}, rackLights: null, doors: [] }
    /** Objects with update(dt, elapsed) (rotating rings, shader gates…). */
    this.animated = []
    /** Separate (non-batched) objects owned by the world, disposed with it. */
    this.objects = []
    this._racks = []
    this._rackLights = []
    this._rackLightGroups = []
  }

  /** Registers a solid AABB collider (world space). */
  solid (minX, minY, minZ, maxX, maxY, maxZ, blocksCamera = true) {
    if (!this.collision) return null
    _box.min.set(minX, minY, minZ)
    _box.max.set(maxX, maxY, maxZ)
    return this.collision.addBox(_box, { tag: this.tag, blocksCamera })
  }

  /**
   * Axis-aligned block standing on y (rotY must be a multiple of 90° for the collider to match).
   * @returns {WorldKit}
   */
  block ({ x, z, y = 0, w, h, d, color = PALETTE.panel, key = 'structure', solid = true, rotY = 0, blocksCamera = true }) {
    this.batch.add(key, new BoxGeometry(w, h, d), color, [x, y + h / 2, z], [0, rotY, 0])
    if (solid) {
      const swap = Math.abs(Math.sin(rotY)) > 0.5
      const hw = (swap ? d : w) / 2
      const hd = (swap ? w : d) / 2
      this.solid(x - hw, y, z - hd, x + hw, y + h, z + hd, blocksCamera)
    }
    return this
  }

  /** n-sided prism standing on y; collider = its inscribed square (generous enough to feel solid). */
  cylinder ({ x, z, y = 0, r, rTop = r, h, sides = 8, color = PALETTE.panel, key = 'structure', solid = true, rotY = 0 }) {
    this.batch.add(key, new CylinderGeometry(rTop, r, h, sides), color, [x, y + h / 2, z], [0, rotY + Math.PI / sides, 0])
    if (solid) {
      const s = Math.max(r, rTop) * 0.82
      this.solid(x - s, y, z - s, x + s, y + h, z + s)
    }
    return this
  }

  /** Thin glowing line on the floor (paths, zone borders). Not solid. */
  floorStrip ({ x1, z1, x2, z2, width = 0.1, zone = 'hub', y = 0.012 }) {
    const len = Math.hypot(x2 - x1, z2 - z1)
    const yaw = Math.atan2(x2 - x1, z2 - z1)
    this.batch.add(glowKey(zone), new BoxGeometry(width, 0.02, len), null, [(x1 + x2) / 2, y, (z1 + z2) / 2], [0, yaw, 0])
    return this
  }

  /** Railing with posts every ~2 m and a glowing top rail (solid, but low enough to look over). */
  railing ({ x1, z1, x2, z2, h = 1.05, zone = 'neutral', solid = true, blocksCamera = false }) {
    const len = Math.hypot(x2 - x1, z2 - z1)
    const yaw = Math.atan2(x2 - x1, z2 - z1)
    const posts = Math.max(2, Math.round(len / 2) + 1)
    for (let i = 0; i < posts; i++) {
      const t = i / (posts - 1)
      this.batch.add('metal', new BoxGeometry(0.08, h, 0.08), PALETTE.metal, [x1 + (x2 - x1) * t, h / 2, z1 + (z2 - z1) * t])
    }
    const mid = [(x1 + x2) / 2, 0, (z1 + z2) / 2]
    this.batch.add('metal', new BoxGeometry(0.06, 0.06, len), PALETTE.metal, [mid[0], h * 0.5, mid[2]], [0, yaw, 0])
    this.batch.add(glowKey(zone), new BoxGeometry(0.07, 0.05, len), null, [mid[0], h, mid[2]], [0, yaw, 0])
    if (solid) {
      const t = 0.12
      this.solid(Math.min(x1, x2) - t, 0, Math.min(z1, z2) - t, Math.max(x1, x2) + t, h, Math.max(z1, z2) + t, blocksCamera)
    }
    return this
  }

  /** Glowing cable (tube) along a smooth curve through points [[x, y, z], …]. Not solid. */
  cable (points, { zone = 'compute', radius = 0.045, segments = 48 } = {}) {
    const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)))
    this.batch.add(glowKey(zone), new TubeGeometry(curve, segments, radius, 5, false), null)
    return curve
  }

  /**
   * Info terminal: pedestal + angled glowing screen + frame. Registered as an anchor for Phase 6.
   * @param {number} yaw facing direction (0 = screen faces −Z… i.e. toward a player standing at −Z)
   */
  terminal ({ id, zone, x, z, yaw = 0, title = '' }) {
    const facing = new Vector3(Math.sin(yaw), 0, Math.cos(yaw)) // direction the screen faces
    this.batch.add('structure', new CylinderGeometry(0.22, 0.32, 1.05, 6), PALETTE.panel, [x, 0.525, z], [0, yaw, 0])
    const sx = x + facing.x * 0.05
    const sz = z + facing.z * 0.05
    this.batch.add('metal', new BoxGeometry(0.9, 0.6, 0.08), PALETTE.metalDark, [sx, 1.25, sz], [-0.5, yaw, 0], [1, 1, 1])
    this.batch.add(glowKey(zone), new BoxGeometry(0.78, 0.48, 0.02), null, [sx + facing.x * 0.045, 1.25 + 0.02, sz + facing.z * 0.045], [-0.5, yaw, 0])
    this.batch.add(glowKey(zone), new BoxGeometry(0.5, 0.02, 0.5), null, [x, 0.012, z]) // floor marker
    this.solid(x - 0.35, 0, z - 0.35, x + 0.35, 1.5, z + 0.35)
    this.anchors.terminals.push({ id, zone, title, position: new Vector3(x, 0, z), yaw })
    return this
  }

  /** Straight stairs rising toward +dir to `height`, steps ≤ 0.25 m (walkable without jumping). */
  stairs ({ x, z, width, height, dir = [0, -1], stepHeight = 0.22, stepDepth = 0.5, color = PALETTE.panelLight }) {
    const steps = Math.ceil(height / stepHeight)
    for (let i = 0; i < steps; i++) {
      const h = Math.min(height, (i + 1) * stepHeight)
      const cx = x + dir[0] * (i + 0.5) * stepDepth
      const cz = z + dir[1] * (i + 0.5) * stepDepth
      const w = dir[0] === 0 ? width : stepDepth
      const d = dir[0] === 0 ? stepDepth : width
      this.block({ x: cx, z: cz, w, h, d, color })
    }
    return this
  }

  /** Low-poly planter with a faceted tree (hub decoration). */
  planter ({ x, z, zone = 'hub' }) {
    this.cylinder({ x, z, r: 0.9, h: 0.55, sides: 6, color: PALETTE.panel })
    this.batch.add(glowKey(zone), new CylinderGeometry(0.93, 0.93, 0.05, 6), null, [x, 0.56, z], [0, Math.PI / 6, 0])
    this.batch.add('structure', new CylinderGeometry(0.08, 0.12, 1.4, 5), PALETTE.trim, [x, 1.25, z])
    this.batch.add('structure', new IcosahedronGeometry(0.85, 0), 0x1f6b5a, [x, 2.4, z], [0.3, x, 0], [1, 1.2, 1])
    this.batch.add('structure', new ConeGeometry(0.6, 1.2, 5), 0x24806a, [x, 3.2, z])
    return this
  }

  /** Direction sign pylon with a glowing panel in a zone color. */
  sign ({ x, z, yaw = 0, zone }) {
    this.block({ x, z, w: 0.3, h: 3.2, d: 0.3, color: PALETTE.trim, key: 'metal' })
    this.batch.add('structure', new BoxGeometry(1.6, 0.7, 0.12), PALETTE.panel, [x, 2.7, z], [0, yaw, 0])
    this.batch.add(glowKey(zone), new BoxGeometry(1.4, 0.5, 0.13), null, [x, 2.7, z], [0, yaw, 0])
    return this
  }

  /**
   * Server rack (instanced later): body + front light strips. Colliders are added per row by the caller.
   * `group` tags its light strips with the server they belong to (status colors).
   * @param {number} yaw facing of the rack front
   */
  rack ({ x, z, yaw = 0, h = 2.2, group = null }) {
    _dummy.position.set(x, h / 2, z)
    _dummy.rotation.set(0, yaw, 0)
    _dummy.scale.set(0.9, h, 1.1)
    _dummy.updateMatrix()
    this._racks.push(_dummy.matrix.clone())
    const fx = Math.sin(yaw) * 0.56
    const fz = Math.cos(yaw) * 0.56
    for (const ly of [0.55, 1.1, 1.65]) {
      _dummy.position.set(x + fx, ly, z + fz)
      _dummy.scale.set(0.7, 0.05, 0.02)
      _dummy.updateMatrix()
      this._rackLights.push(_dummy.matrix.clone())
      this._rackLightGroups.push(group)
    }
    return this
  }

  /** Point light at a landmark (if the lighting rig exists). */
  light (x, y, z, zoneColor, intensity, distance) {
    return this.lighting?.addPointLight(x, y, z, zoneColor, intensity, distance) ?? null
  }

  /** Adds a non-batched object (animated or special material) to the scene and tracks it. */
  addObject (object, update = null) {
    this.scene.add(object)
    this.objects.push(object)
    if (update) this.animated.push({ update })
    return object
  }

  /**
   * CG CONCEPT: GPU instancing. All racks share one geometry; each instance adds only a 4×4 matrix,
   * so ~30 racks (and ~90 light strips) cost two draw calls.
   * @returns {InstancedMesh[]}
   */
  finalizeInstances () {
    const out = []
    if (this._racks.length) {
      const racks = new InstancedMesh(new BoxGeometry(1, 1, 1), this.materials.rack, this._racks.length)
      this._racks.forEach((m, i) => racks.setMatrixAt(i, m))
      racks.castShadow = racks.receiveShadow = true
      racks.name = 'racks'
      racks.computeBoundingSphere()
      out.push(this.addObject(racks))
      const lights = new InstancedMesh(new BoxGeometry(1, 1, 1), this.materials.rackLight, this._rackLights.length)
      const cyan = new Color(ZONE_COLORS.compute)
      this._rackLights.forEach((m, i) => { lights.setMatrixAt(i, m); lights.setColorAt(i, cyan) })
      lights.name = 'rack-lights'
      lights.computeBoundingSphere()
      out.push(this.addObject(lights))
      this.anchors.rackLights = lights // status colors (Phase 6.4)
      this.anchors.rackLightGroups = this._rackLightGroups // instance i belongs to server group[i] (Phase 7)
    }
    return out
  }
}

/** Helper: matrix from position/rotation/scale (used by prop builders). */
export function compose (position, rotation = [0, 0, 0], scale = [1, 1, 1]) {
  const q = new Quaternion().setFromEuler(_dummy.rotation.set(...rotation))
  return new Matrix4().compose(new Vector3(...position), q, new Vector3(...scale))
}
