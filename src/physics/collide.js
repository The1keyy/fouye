/**
 * Pure collision math (no three.js, no DOM), unit tested in Node.
 * Boxes are any object with `min` and `max` {x, y, z} (a THREE.Box3 qualifies).
 * Results are written into caller-supplied `out` objects, so per-frame calls allocate nothing.
 *
 * CG CONCEPT: Axis-aligned bounding boxes (AABBs).
 * An AABB is a box whose faces line up with the world X/Y/Z axes, so it's described by just two
 * corners (min, max). Overlap tests become a few comparisons per axis, which is why AABBs are the
 * workhorse of real-time collision. The cost is fit: a rotated or round object is approximated
 * by the smallest axis-aligned box that contains it.
 */

/**
 * Circle (in the XZ plane) vs the XZ footprint of an AABB.
 * Used for the player's vertical capsule seen from above.
 *
 * CG CONCEPT: Minimum translation vector (MTV).
 * When two shapes overlap, the MTV is the *shortest* push that separates them. For a circle vs a
 * rectangle: find the point of the rectangle closest to the circle's center (clamp the center to
 * the rectangle). The MTV points from that point to the center, with length radius − distance.
 * Pushing along it removes only the component of motion *into* the wall, so the remaining
 * sideways motion becomes natural wall sliding.
 * Special case: if the center is inside the rectangle, there's no unique closest point, so push
 * out through the nearest side.
 *
 * @param {number} cx circle center x
 * @param {number} cz circle center z
 * @param {number} r circle radius
 * @param {{min:{x:number,z:number}, max:{x:number,z:number}}} box
 * @param {{hit:boolean, nx:number, nz:number, depth:number}} out normal (nx, nz) points out of the box
 * @returns {typeof out}
 */
export function circleVsAABB (cx, cz, r, box, out) {
  const px = cx < box.min.x ? box.min.x : cx > box.max.x ? box.max.x : cx
  const pz = cz < box.min.z ? box.min.z : cz > box.max.z ? box.max.z : cz
  const dx = cx - px
  const dz = cz - pz
  const distSq = dx * dx + dz * dz

  if (distSq >= r * r) { // touching exactly is not an overlap (avoids zero-depth contacts)
    out.hit = false
    out.nx = out.nz = out.depth = 0
    return out
  }

  out.hit = true
  if (distSq > 1e-12) {
    const dist = Math.sqrt(distSq)
    out.nx = dx / dist
    out.nz = dz / dist
    out.depth = r - dist
    return out
  }

  // Center inside the rectangle: leave through the closest side.
  const left = cx - box.min.x
  const right = box.max.x - cx
  const back = cz - box.min.z
  const front = box.max.z - cz
  const minDist = Math.min(left, right, back, front)
  out.nx = out.nz = 0
  if (minDist === left) out.nx = -1
  else if (minDist === right) out.nx = 1
  else if (minDist === back) out.nz = -1
  else out.nz = 1
  out.depth = minDist + r
  return out
}

/**
 * Ray vs AABB using the slab method.
 *
 * CG CONCEPT: Ray casting (slab method).
 * A ray is origin + t·direction. A box is the intersection of three "slabs" (the space between two
 * parallel planes per axis). For each axis compute the t where the ray enters and exits that slab.
 * The ray is inside the box where it's inside all three slabs at once: from the *largest* entry t to
 * the *smallest* exit t. If that interval is empty, or behind the origin, there's no hit.
 * Division by a zero direction component yields ±Infinity, which the comparisons handle correctly
 * (a ray parallel to a slab either always or never lies inside it).
 *
 * @param {{x:number,y:number,z:number}} origin
 * @param {{x:number,y:number,z:number}} dir direction (need not be normalized; t is in units of |dir|)
 * @param {{min:{x:number,y:number,z:number}, max:{x:number,y:number,z:number}}} box
 * @param {number} [maxT=Infinity] ignore hits farther than this
 * @returns {number | null} entry distance t ≥ 0 (0 if the origin is inside the box), or null
 */
export function rayVsAABB (origin, dir, box, maxT = Infinity) {
  let tMin = 0
  let tMax = maxT
  for (const axis of AXES) {
    const o = origin[axis]
    const d = dir[axis]
    if (Math.abs(d) < 1e-12) {
      if (o < box.min[axis] || o > box.max[axis]) return null // parallel and outside this slab
      continue
    }
    const inv = 1 / d
    let t1 = (box.min[axis] - o) * inv
    let t2 = (box.max[axis] - o) * inv
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp }
    if (t1 > tMin) tMin = t1
    if (t2 < tMax) tMax = t2
    if (tMin > tMax) return null
  }
  return tMin
}

const AXES = ['x', 'y', 'z']

/**
 * True if the XZ circle overlaps the box footprint (cheap test, no MTV).
 */
export function circleOverlapsFootprint (cx, cz, r, box) {
  const px = cx < box.min.x ? box.min.x : cx > box.max.x ? box.max.x : cx
  const pz = cz < box.min.z ? box.min.z : cz > box.max.z ? box.max.z : cz
  const dx = cx - px
  const dz = cz - pz
  return dx * dx + dz * dz < r * r
}
