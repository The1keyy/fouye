import { Mesh } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { bake } from '../utils/lowpoly.js'

/**
 * Collects every static scenery part (walls, racks' trims, signs, railings…) and merges them
 * into ONE mesh per material at the end.
 *
 * CG CONCEPT: Static batching.
 * The CPU cost of rendering is dominated by draw calls (state changes + driver work per mesh), not
 * by triangle count. A campus of ~1,000 boxes as separate meshes would mean ~2,000 draw calls with
 * shadows; merged per material it's a handful. The trade-off: merged geometry can't move
 * independently, so animated parts (rotating rings, energy gates) stay separate.
 */
export class StaticBatch {
  constructor () {
    /** @type {Map<string, import('three').BufferGeometry[]>} */
    this.parts = new Map()
    this.partCount = 0
  }

  /**
   * @param {string} key material key
   * @param {import('three').BufferGeometry} geometry consumed (disposed after baking)
   * @param {number|null} color sRGB hex for vertex-colored materials, null for unlit glow materials
   * @param {number[]} [position]
   * @param {number[]} [rotation]
   * @param {number[]} [scale]
   */
  add (key, geometry, color, position, rotation, scale) {
    if (!this.parts.has(key)) this.parts.set(key, [])
    // Glow materials ignore vertex colors; skip the attribute so all parts of a key merge cleanly.
    this.parts.get(key).push(bake(geometry, key.startsWith('glow') ? null : color, position, rotation, scale))
    this.partCount++
  }

  /**
   * Merges and returns one mesh per material key.
   * @param {Record<string, import('three').Material>} materials
   * @returns {Mesh[]}
   */
  build (materials) {
    const meshes = []
    for (const [key, geometries] of this.parts) {
      const merged = mergeGeometries(geometries, false)
      geometries.forEach((g) => g.dispose())
      if (!merged) throw new Error(`StaticBatch: could not merge '${key}'`)
      merged.computeBoundingSphere()
      const mesh = new Mesh(merged, materials[key])
      const glow = key.startsWith('glow')
      mesh.castShadow = !glow // emissive strips are thin decorations
      mesh.receiveShadow = !glow
      mesh.name = `static-${key}`
      meshes.push(mesh)
    }
    this.parts.clear()
    return meshes
  }
}
