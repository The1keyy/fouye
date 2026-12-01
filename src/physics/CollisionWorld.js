import { Box3, BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments } from 'three'
import { circleOverlapsFootprint, circleVsAABB, rayVsAABB } from './collide.js'

const _hit = { hit: false, nx: 0, nz: 0, depth: 0 }
const MAX_CONTACTS = 8

/**
 * Registry of static axis-aligned box colliders plus the queries the character needs.
 * No physics engine: the world is static, and a few dozen AABBs checked by brute force cost
 * microseconds. (A uniform grid is the upgrade path if the count ever reaches the thousands.)
 *
 * Character model: a vertical capsule simplified to a circle of `radius` in the XZ plane,
 * spanning feet y … y + height.
 *  - A box is a WALL for the character if it overlaps the body above the step height,
 *    i.e. box.max.y > feet + stepHeight and box.min.y < feet + height.
 *    Lower boxes are steps you can walk onto.
 *  - groundHeight / ceilingHeight answer "what's under / above me" for gravity and jumping.
 */
export class CollisionWorld {
  /**
   * @param {object} [opts]
   * @param {number|null} [opts.floorY=0] implicit infinite floor height (null = no floor)
   * @param {import('three').Scene} [opts.scene] needed only for the debug wireframes
   */
  constructor ({ floorY = 0, scene = null } = {}) {
    this.floorY = floorY
    this.scene = scene
    /** @type {Collider[]} */
    this.colliders = []

    // Contacts from the most recent moveCharacter/resolveCircle (pre-allocated, no per-frame garbage).
    this.contacts = Array.from({ length: MAX_CONTACTS }, () => ({ nx: 0, nz: 0 }))
    this.contactCount = 0

    this._debugLines = null
    this._debugDirty = true
  }

  /**
   * Adds a static box collider. The box is copied.
   * @param {{min:{x,y,z}, max:{x,y,z}}} box e.g. a THREE.Box3
   * @param {object} [opts]
   * @param {string} [opts.tag='solid'] label for debugging/removal ('solid', 'bounds', 'prop', …)
   * @param {boolean} [opts.blocksCamera=true] false for invisible walls the camera may pass through
   * @returns {Collider}
   */
  addBox (box, { tag = 'solid', blocksCamera = true } = {}) {
    const collider = {
      min: { x: box.min.x, y: box.min.y, z: box.min.z },
      max: { x: box.max.x, y: box.max.y, z: box.max.z },
      tag,
      blocksCamera
    }
    this.colliders.push(collider)
    this._debugDirty = true
    return collider
  }

  /**
   * Adds the world-space AABB of an object (and its children). Call after the object is positioned.
   * For rotated or round objects the AABB is a conservative (slightly larger) fit.
   * @param {import('three').Object3D} object
   * @param {Parameters<CollisionWorld['addBox']>[1] & { shrink?: number }} [opts] `shrink` (m) tightens
   *   the box on X/Z, useful for round shapes whose AABB corners stick out
   */
  addFromObject (object, opts = {}) {
    object.updateWorldMatrix(true, true)
    const box = new Box3().setFromObject(object)
    const s = opts.shrink ?? 0
    box.min.x += s; box.min.z += s
    box.max.x -= s; box.max.z -= s
    return this.addBox(box, opts)
  }

  /** @param {Collider} collider */
  remove (collider) {
    const i = this.colliders.indexOf(collider)
    if (i >= 0) this.colliders.splice(i, 1)
    this._debugDirty = true
  }

  /** Removes every collider with the given tag (e.g. when a zone or level unloads). */
  removeByTag (tag) {
    this.colliders = this.colliders.filter((c) => c.tag !== tag)
    this._debugDirty = true
  }

  /**
   * Moves a character horizontally by (dx, dz), resolving collisions along the way.
   *
   * CG CONCEPT: Tunneling and sub-stepping.
   * Collision is only checked at discrete positions. If an object moves farther in one step than
   * the thickness it could hit, it can jump from one side of a wall to the other without ever
   * overlapping it ("tunneling"). Splitting the move into sub-steps no longer than half the
   * radius guarantees every wall thicker than that is detected (a slow frame at dt = 0.1 s while
   * sprinting moves 0.62 m, i.e. 4 sub-steps).
   *
   * @param {{x:number,y:number,z:number}} position feet position, modified in place
   * @param {number} dx
   * @param {number} dz
   * @param {{radius:number, height:number, stepHeight:number}} body
   */
  moveCharacter (position, dx, dz, body) {
    this.contactCount = 0
    const distance = Math.hypot(dx, dz)
    const steps = Math.min(32, Math.max(1, Math.ceil(distance / (body.radius * 0.5))))
    for (let i = 0; i < steps; i++) {
      position.x += dx / steps
      position.z += dz / steps
      this._resolve(position, body.radius, position.y + body.stepHeight, position.y + body.height)
    }
  }

  /**
   * Pushes a circle at `position` (XZ) out of every box overlapping the vertical span [yMin, yMax].
   * @returns {number} number of contacts recorded in `this.contacts`
   */
  resolveCircle (position, radius, yMin, yMax) {
    this.contactCount = 0
    this._resolve(position, radius, yMin, yMax)
    return this.contactCount
  }

  /**
   * Height of the highest walkable surface under a circle, not higher than `maxY`.
   * `maxY` = feet + stepHeight, so surfaces above the knees aren't "ground" (they're walls).
   * @returns {number} ground height (floorY if nothing is below, −Infinity if there's no floor)
   */
  groundHeight (x, z, radius, maxY) {
    let ground = this.floorY ?? -Infinity
    for (const c of this.colliders) {
      const top = c.max.y
      if (top > ground && top <= maxY && circleOverlapsFootprint(x, z, radius, c)) ground = top
    }
    return ground
  }

  /**
   * Height of the lowest surface above a circle that starts at or above `minY` (for head bumps).
   * @returns {number} ceiling height or +Infinity
   */
  ceilingHeight (x, z, radius, minY) {
    let ceiling = Infinity
    for (const c of this.colliders) {
      const bottom = c.min.y
      if (bottom < ceiling && bottom >= minY && circleOverlapsFootprint(x, z, radius, c)) ceiling = bottom
    }
    return ceiling
  }

  /**
   * Nearest ray hit among colliders.
   * @param {{x,y,z}} origin
   * @param {{x,y,z}} direction normalized
   * @param {number} maxDistance
   * @param {(c: Collider) => boolean} [filter] defaults to colliders that block the camera
   * @returns {number | null} hit distance or null
   */
  raycast (origin, direction, maxDistance, filter = (c) => c.blocksCamera) {
    let nearest = null
    for (const c of this.colliders) {
      if (!filter(c)) continue
      const t = rayVsAABB(origin, direction, c, nearest ?? maxDistance)
      if (t !== null && (nearest === null || t < nearest)) nearest = t
    }
    return nearest
  }

  /**
   * Debug: toggleable wireframes of every collider, merged into ONE LineSegments (1 draw call).
   * Orange = solid, red = invisible walls (blocksCamera: false).
   * @param {import('../core/Debug.js').Debug} debug
   */
  addDebugControls (debug) {
    const view = { showColliders: false, count: 0 }
    const folder = debug.addFolder('Collision')
    folder.add(view, 'showColliders').name('show colliders').onChange((v) => {
      if (v) this._ensureDebugLines()
      if (this._debugLines) this._debugLines.visible = v
    })
    folder.add(view, 'count').name('collider count').listen().disable()
    this._debugView = view
  }

  /** Keeps the debug wireframes in sync when colliders change. Cheap when nothing changed. */
  update () {
    if (this._debugView) this._debugView.count = this.colliders.length
    if (this._debugLines?.visible && this._debugDirty) this._rebuildDebugLines()
  }

  dispose () {
    if (this._debugLines) {
      this._debugLines.removeFromParent()
      this._debugLines.geometry.dispose()
      this._debugLines.material.dispose()
      this._debugLines = null
    }
    this.colliders = []
  }

  /** @private */
  _resolve (position, radius, yMin, yMax) {
    // A few passes so corners (two walls at once) settle.
    for (let pass = 0; pass < 3; pass++) {
      let moved = false
      for (const c of this.colliders) {
        if (c.max.y <= yMin || c.min.y >= yMax) continue // below the step height or above the head
        circleVsAABB(position.x, position.z, radius, c, _hit)
        if (!_hit.hit) continue
        position.x += _hit.nx * _hit.depth
        position.z += _hit.nz * _hit.depth
        moved = true
        if (this.contactCount < MAX_CONTACTS) {
          const contact = this.contacts[this.contactCount++]
          contact.nx = _hit.nx
          contact.nz = _hit.nz
        }
      }
      if (!moved) break
    }
  }

  /** @private */
  _ensureDebugLines () {
    if (this._debugLines || !this.scene) return
    this._debugLines = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.85 }))
    this._debugLines.renderOrder = 999 // drawn on top so hidden colliders are visible too
    this._debugLines.frustumCulled = false
    this._debugLines.name = 'debug-colliders'
    this.scene.add(this._debugLines)
    this._rebuildDebugLines()
  }

  /** @private */
  _rebuildDebugLines () {
    const positions = []
    const colors = []
    for (const c of this.colliders) {
      const [r, g, b] = c.blocksCamera ? [1, 0.6, 0.15] : [1, 0.25, 0.3]
      const { min: a, max: z } = c
      const corners = [
        [a.x, a.y, a.z], [z.x, a.y, a.z], [z.x, a.y, z.z], [a.x, a.y, z.z],
        [a.x, z.y, a.z], [z.x, z.y, a.z], [z.x, z.y, z.z], [a.x, z.y, z.z]
      ]
      for (const [i, j] of BOX_EDGES) {
        positions.push(...corners[i], ...corners[j])
        colors.push(r, g, b, r, g, b)
      }
    }
    const geometry = this._debugLines.geometry
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
    geometry.computeBoundingSphere()
    this._debugDirty = false
  }
}

const BOX_EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]

/**
 * @typedef {object} Collider
 * @property {{x:number,y:number,z:number}} min
 * @property {{x:number,y:number,z:number}} max
 * @property {string} tag
 * @property {boolean} blocksCamera
 */
