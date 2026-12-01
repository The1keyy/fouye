import {
  BufferAttribute, BufferGeometry, Color, CylinderGeometry, Euler, Float32BufferAttribute, Group, Matrix4, Mesh,
  Quaternion, Vector3
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/*
 * Procedural character kit shared by the player, the dog and future NPCs.
 *
 * CG CONCEPT: Draw-call batching by merging geometry.
 * Each Mesh is one draw call (plus one per shadow pass). A character made of ~100 parts would cost
 * ~200 calls. All parts on the same bone that share a material are merged into ONE BufferGeometry
 * (mergeGeometries). Per-part colors become a vertex-color attribute, and painted parts index into
 * one shared texture atlas, so a handful of materials cover the whole figure.
 *
 * CG CONCEPT: Procedural modeling with surfaces of revolution ("sculpt").
 * Instead of stacking boxes, body parts are generated from a *radius function* r(u, t): around the
 * part (u, 0…1) and along it (t, 0…1). Bumps in r(u, t) make muscles, a jaw, cheekbones, fabric
 * folds; the result is one continuous smooth mesh with clean UVs (u, t) for painting tattoos.
 */

const _matrix = new Matrix4()
const _quat = new Quaternion()
const _euler = new Euler()
const _pos = new Vector3()
const _scale = new Vector3()
const _color = new Color()

/** Creates a named Group ("bone") under `parent` at a local offset. */
export function bone (name, parent, x = 0, y = 0, z = 0) {
  const group = new Group()
  group.name = name
  group.position.set(x, y, z)
  parent.add(group)
  return group
}

/** Gaussian bump: 1 at the center, falling to ~0 a few sigmas away. Used to shape muscles. */
export function bump (x, center, sigma) {
  const d = (x - center) / sigma
  return Math.exp(-0.5 * d * d)
}

/** Angular distance between two u coordinates on a ring (0…1 wraps), in u units (0…0.5). */
export function uDist (u, center) {
  const d = Math.abs(u - center) % 1
  return d > 0.5 ? 1 - d : d
}

/** Radius of an ellipse with half-axes (a along X, b along Z) in the direction of ring coordinate u. */
export function ellipseRadius (u, a, b) {
  const theta = u * Math.PI * 2
  const c = Math.cos(theta)
  const s = Math.sin(theta)
  return 1 / Math.sqrt((c * c) / (a * a) + (s * s) / (b * b))
}

/**
 * Builds a smooth closed-or-open surface of revolution around +Y from a radius function.
 *
 * Ring convention (shared with the tattoo atlas): u = 0 points to −X (the character's left),
 * u = 0.25 → −Z (FRONT), u = 0.5 → +X (right), u = 0.75 → +Z (BACK). t = 0 at y = 0, t = 1 at y = height.
 * UVs are (u, t), so a texture region maps around and along the part.
 *
 * @param {object} opts
 * @param {number} opts.height
 * @param {(u: number, t: number) => number} opts.radius radius at ring position u and height t
 * @param {number} [opts.radial=16] segments around
 * @param {number} [opts.rings=8] segments along
 * @param {(u: number, t: number) => [number, number]} [opts.offset] optional (x, z) shift per vertex
 * @returns {BufferGeometry} indexed, with smooth normals and uv
 */
export function sculpt ({ height, radius, radial = 16, rings = 8, offset = null }) {
  const positions = []
  const uvs = []
  const indices = []
  for (let i = 0; i <= rings; i++) {
    const t = i / rings
    for (let j = 0; j <= radial; j++) {
      const u = j / radial
      const theta = u * Math.PI * 2
      const r = Math.max(radius(u, t), 0)
      let x = -Math.cos(theta) * r
      let z = -Math.sin(theta) * r
      if (offset) { const [ox, oz] = offset(u, t); x += ox; z += oz }
      positions.push(x, t * height, z)
      uvs.push(u, t)
    }
  }
  const row = radial + 1
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * row + j
      const b = a + row
      // Counter-clockwise seen from outside → normals point outward (verified in tests/lowpoly.test.js).
      indices.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  // The u = 0 and u = 1 columns are duplicated vertices (for the UV seam); average their normals so
  // the seam doesn't show as a shading crease.
  const n = geometry.attributes.normal
  for (let i = 0; i <= rings; i++) {
    const a = i * row
    const b = a + radial
    const x = (n.getX(a) + n.getX(b)) / 2
    const y = (n.getY(a) + n.getY(b)) / 2
    const z = (n.getZ(a) + n.getZ(b)) / 2
    const len = Math.hypot(x, y, z) || 1
    n.setXYZ(a, x / len, y / len, z / len)
    n.setXYZ(b, x / len, y / len, z / len)
  }
  return geometry
}

/**
 * Sculpted limb hanging down from its joint (joint at y = 0, tip at y = −length).
 * `radius(u, t)` uses t = 0 at the TIP and t = 1 at the JOINT.
 */
export function sculptLimb (length, radius, radial = 12, rings = 8) {
  const geometry = sculpt({ height: length, radius, radial, rings })
  geometry.translate(0, -length, 0)
  return geometry
}

/** Rounded ellipsoid (smooth sphere scaled by rx, ry, rz) centered at the origin. */
export function ellipsoid (rx, ry, rz, radial = 12, rings = 8) {
  const geometry = sculpt({
    height: 2,
    radius: (u, t) => ellipseRadius(u, rx, rz) * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)),
    radial,
    rings
  })
  geometry.translate(0, -1, 0)
  geometry.scale(1, ry, 1)
  geometry.computeVertexNormals()
  return geometry
}

/**
 * A rope-like twisted strand (barrel twist / loc): a tapered tube whose radius is modulated by a
 * helix, r·(1 + k·sin(2θ + twist·t)), which reads as two plies twisted together. Hangs from y = 0.
 */
export function twistStrand (length, radiusTop, radiusTip, turns = 3, radial = 6, rings = 8) {
  return sculptLimb(length, (u, t) => {
    const base = radiusTip + (radiusTop - radiusTip) * t
    const rounded = Math.sqrt(Math.min(1, t * 6)) // rounded tip
    return base * rounded * (1 + 0.3 * Math.sin(u * Math.PI * 4 + t * turns * Math.PI * 2))
  }, radial, rings)
}

/**
 * Hexagonal (or n-sided) prism, rotated so a flat face points forward (−Z) rather than a corner.
 */
export function hex (radiusTop, radiusBottom, height, sides = 6, openEnded = false) {
  return new CylinderGeometry(radiusTop, radiusBottom, height, sides, 1, openEnded, Math.PI / sides)
}

/** A faceted limb segment hanging down from its joint (simple low-poly alternative to sculptLimb). */
export function limb (radiusTop, radiusBottom, length, sides = 6, openEnded = false) {
  const geometry = hex(radiusTop, radiusBottom, length, sides, openEnded)
  geometry.translate(0, -length / 2, 0)
  return geometry
}

/**
 * Bakes a transform (and optional flat vertex color / UV region) into a non-indexed copy of
 * `geometry`, ready to merge. Disposes the source geometry.
 * @param {BufferGeometry} geometry
 * @param {number|null} color sRGB hex for a vertex-color material, or null
 * @param {number[]} [position]
 * @param {number[]} [rotation] Euler XYZ
 * @param {number[]} [scale]
 * @param {number[]} [uvRect] [u0, v0, u1, v1]: squeeze the part's 0…1 UVs into this atlas region
 */
export function bake (geometry, color, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1], uvRect = null) {
  const baked = geometry.index ? geometry.toNonIndexed() : geometry
  if (baked !== geometry) geometry.dispose()
  _matrix.compose(_pos.fromArray(position), _quat.setFromEuler(_euler.fromArray(rotation)), _scale.fromArray(scale))
  baked.applyMatrix4(_matrix)
  if (color !== null && color !== undefined) {
    // Vertex colors are authored in sRGB (like CSS hex); Color.setHex converts to linear for lighting.
    _color.setHex(color)
    const count = baked.attributes.position.count
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) _color.toArray(colors, i * 3)
    baked.setAttribute('color', new BufferAttribute(colors, 3))
  }
  const uv = baked.attributes.uv
  if (uvRect && uv) {
    const [u0, v0, u1, v1] = uvRect
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0))
  }
  // Keep only the attributes every part has, so parts can be merged.
  for (const name of Object.keys(baked.attributes)) {
    if (!['position', 'normal', 'uv', 'color'].includes(name)) baked.deleteAttribute(name)
  }
  if (!baked.attributes.uv) baked.setAttribute('uv', new BufferAttribute(new Float32Array(baked.attributes.position.count * 2), 2))
  return baked
}

/**
 * Merges a bone's parts into one mesh per material key and parents the meshes to the bone.
 * @param {import('three').Object3D} target bone
 * @param {Record<string, import('three').Material>} materials material per key
 * @param {Record<string, Array>} partsByKey key → parts `[geometry, colorHex|null, position?, rotation?, scale?, uvRect?]`
 * @param {Mesh[]} [collect] receives the created meshes
 */
export function attachParts (target, materials, partsByKey, collect = []) {
  for (const [key, parts] of Object.entries(partsByKey)) {
    if (!parts || parts.length === 0) continue
    const material = materials[key]
    if (!material) throw new Error(`attachParts: no material '${key}'`)
    const geometries = parts.map(([geo, color, p, r, s, uvRect]) => bake(geo, color, p, r, s, uvRect))
    const merged = mergeGeometries(geometries, false)
    geometries.forEach((g) => g.dispose())
    if (!merged) throw new Error(`attachParts: could not merge '${key}' parts on ${target.name}`)
    const mesh = new Mesh(merged, material)
    mesh.castShadow = true
    mesh.receiveShadow = false // small curved parts self-shadowing produce acne
    mesh.name = `${target.name}-${key}`
    target.add(mesh)
    collect.push(mesh)
  }
  return collect
}

/** Sum of triangles across meshes built by attachParts (non-indexed geometry). */
export function countTriangles (meshes) {
  return meshes.reduce((sum, m) => sum + m.geometry.attributes.position.count / 3, 0)
}
