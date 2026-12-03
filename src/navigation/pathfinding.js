/**
 * Route finding on the campus waypoint graph (Phase 11C). Pure (no three.js, no DOM): unit tested.
 *
 * A route from any floor position to a destination is
 *   player → (entry waypoint) → … shortest graph path … → (exit waypoint) → target point.
 * The entry/exit waypoints are the ones with a clear straight line (no collider in the way) that make
 * the whole trip shortest; if the target is directly visible, the route is a single straight segment.
 * So arrows bend around buildings instead of pointing through walls.
 */

/** 2D obstacle box on the floor plane. @typedef {{ minX: number, minZ: number, maxX: number, maxZ: number }} Box2 */

/**
 * Floor-plan boxes from collision AABBs: only what blocks a walking player (between the knees and the
 * head; low steps and overhead beams don't). Perimeter walls included.
 * @param {{ min: { x: number, y: number, z: number }, max: { x: number, y: number, z: number } }[]} colliders
 * @param {{ stepHeight?: number, headHeight?: number }} [opts]
 * @returns {Box2[]}
 */
export function obstaclesFrom (colliders, { stepHeight = 0.3, headHeight = 1.8 } = {}) {
  const out = []
  for (const c of colliders) {
    if (c.max.y <= stepHeight + 0.05 || c.min.y >= headHeight) continue
    out.push({ minX: c.min.x, minZ: c.min.z, maxX: c.max.x, maxZ: c.max.z })
  }
  return out
}

/**
 * True when a body of `radius` can walk the straight line a → b without touching a box
 * (each box is grown by the radius; slab test of the segment against it).
 * @param {number[]} a [x, z]
 * @param {number[]} b [x, z]
 * @param {Box2[]} boxes
 * @param {number} [radius]
 */
export function segmentClear (a, b, boxes, radius = 0.35) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  for (const o of boxes) {
    let t0 = 0
    let t1 = 1
    let hit = true
    for (const [p, d, lo, hi] of [[a[0], dx, o.minX - radius, o.maxX + radius], [a[1], dz, o.minZ - radius, o.maxZ + radius]]) {
      if (Math.abs(d) < 1e-9) {
        if (p <= lo || p >= hi) { hit = false; break }
        continue
      }
      let ta = (lo - p) / d
      let tb = (hi - p) / d
      if (ta > tb) [ta, tb] = [tb, ta]
      t0 = Math.max(t0, ta)
      t1 = Math.min(t1, tb)
      if (t0 >= t1) { hit = false; break }
    }
    if (hit) return false
  }
  return true
}

// CG CONCEPT: Closest-point search against axis-aligned boxes (Minkowski-expanded by the player radius).
// Every collider is a 2D AABB; growing it by the body radius turns "does a circle fit here?" into "is the
// point outside every box?". A marked spot is clamped to the platform; if it is blocked, rings of candidate
// points (every 0.5 m, ~8 per meter of radius) spread outward and the closest free one wins, so routes never
// end inside buildings or water.
/**
 * Nearest walkable floor point to `p` (Phase 11F: a spot marked on the campus map): `p` itself if a walker fits
 * there, else the closest free point on growing rings around it (inside buildings, props or the water → just
 * outside them), within the platform `bounds`. null if nothing free within `maxRadius`.
 * @param {number[]} p [x, z]
 * @param {Box2[]} boxes
 * @param {{ radius?: number, maxRadius?: number, bounds?: number }} [opts]
 * @returns {number[] | null}
 */
export function snapToWalkable (p, boxes, { radius = 0.45, maxRadius = 8, bounds = 58 } = {}) {
  const free = (x, z) => Math.abs(x) <= bounds && Math.abs(z) <= bounds && segmentClear([x, z], [x + 0.001, z], boxes, radius)
  const x0 = Math.max(-bounds, Math.min(bounds, p[0]))
  const z0 = Math.max(-bounds, Math.min(bounds, p[1]))
  if (free(x0, z0)) return [x0, z0]
  for (let r = 0.5; r <= maxRadius; r += 0.5) {
    const n = Math.max(8, Math.round(r * 8))
    let best = null
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const x = x0 + Math.cos(a) * r
      const z = z0 + Math.sin(a) * r
      if (free(x, z) && (!best || Math.hypot(x - p[0], z - p[1]) < Math.hypot(best[0] - p[0], best[1] - p[1]))) best = [x, z]
    }
    if (best) return best
  }
  return null
}

/** Length of a polyline [[x, z], …] in meters. */
export function pathLength (points) {
  let len = 0
  for (let i = 1; i < points.length; i++) len += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
  return len
}

/**
 * Evenly spaced samples along a polyline (floor chevrons): position + unit direction of travel.
 * @param {number[][]} points
 * @param {{ start?: number, end?: number, spacing: number, offset?: number }} opts distances in meters;
 *   `offset` shifts every sample forward (0…spacing) so the row can scroll
 * @returns {{ x: number, z: number, dx: number, dz: number, s: number }[]} `s` = distance from the start
 */
export function sampleAlong (points, { start = 0, end = Infinity, spacing, offset = 0 }) {
  const out = []
  let s = start + offset
  let seg = 0
  let segStart = 0
  const total = Math.min(end, pathLength(points))
  while (s <= total && seg < points.length - 1) {
    const [ax, az] = points[seg]
    const [bx, bz] = points[seg + 1]
    const len = Math.hypot(bx - ax, bz - az)
    if (s > segStart + len) {
      segStart += len
      seg++
      continue
    }
    const t = len ? (s - segStart) / len : 0
    out.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: len ? (bx - ax) / len : 0, dz: len ? (bz - az) / len : 1, s })
    s += spacing
  }
  return out
}

/**
 * The campus waypoint graph.
 */
export class NavGraph {
  /**
   * @param {Record<string, number[]>} nodes id → [x, z]
   * @param {string[][]} edges two-way [a, b] pairs
   * @param {Box2[]} [obstacles] floor-plan boxes for line-of-sight tests
   * @param {number} [radius] walker radius (m)
   */
  constructor (nodes, edges, obstacles = [], radius = 0.35) {
    this.nodes = nodes
    this.obstacles = obstacles
    this.radius = radius
    /** @type {Map<string, { id: string, cost: number }[]>} */
    this.adj = new Map(Object.keys(nodes).map((id) => [id, []]))
    for (const [a, b] of edges) {
      if (!nodes[a] || !nodes[b]) throw new Error(`NavGraph: unknown node in edge ${a}–${b}`)
      const cost = dist(nodes[a], nodes[b])
      this.adj.get(a).push({ id: b, cost })
      this.adj.get(b).push({ id: a, cost })
    }
  }

  /** Clear straight line between two floor points? */
  clear (a, b) {
    return segmentClear(a, b, this.obstacles, this.radius)
  }

  /**
   * Shortest node path (A*, straight-line heuristic).
   * @returns {{ ids: string[], cost: number } | null}
   */
  shortestPath (from, to) {
    if (from === to) return { ids: [from], cost: 0 }
    const goal = this.nodes[to]
    const g = new Map([[from, 0]])
    const prev = new Map()
    const open = new Set([from])
    const f = new Map([[from, dist(this.nodes[from], goal)]])
    while (open.size) {
      let cur = null
      for (const id of open) if (cur === null || f.get(id) < f.get(cur)) cur = id
      if (cur === to) break
      open.delete(cur)
      for (const { id, cost } of this.adj.get(cur)) {
        const tentative = g.get(cur) + cost
        if (tentative < (g.get(id) ?? Infinity)) {
          prev.set(id, cur)
          g.set(id, tentative)
          f.set(id, tentative + dist(this.nodes[id], goal))
          open.add(id)
        }
      }
    }
    if (!g.has(to)) return null
    const ids = [to]
    while (ids[0] !== from) ids.unshift(prev.get(ids[0]))
    return { ids, cost: g.get(to) }
  }

  /** Waypoints with a clear line to a point (nearest first). */
  visibleNodes (p) {
    return Object.keys(this.nodes)
      .map((id) => ({ id, d: dist(p, this.nodes[id]) }))
      .sort((a, b) => a.d - b.d)
      .filter(({ id }) => this.clear(p, this.nodes[id]))
  }

  /**
   * Route from a floor point to a target point.
   * @param {number[]} from [x, z]
   * @param {number[]} target [x, z]
   * @param {{ exitNodes?: string[] }} [opts] candidate exit waypoints (default: those that see the target)
   * @returns {{ points: number[][], length: number, ids: string[] }}
   */
  route (from, target, { exitNodes = null } = {}) {
    if (this.clear(from, target)) return { points: [from, target], length: dist(from, target), ids: [] }
    let entries = this.visibleNodes(from).slice(0, 6)
    if (!entries.length) entries = [this.nearest(from)].map((id) => ({ id, d: dist(from, this.nodes[id]) }))
    let exits = (exitNodes ?? this.visibleNodes(target).slice(0, 6).map((e) => e.id)).map((id) => ({ id, d: dist(target, this.nodes[id]) }))
    if (!exits.length) exits = [{ id: this.nearest(target), d: dist(target, this.nodes[this.nearest(target)]) }]
    let best = null
    for (const en of entries) {
      for (const ex of exits) {
        const p = this.shortestPath(en.id, ex.id)
        if (!p) continue
        const cost = en.d + p.cost + ex.d
        if (!best || cost < best.cost) best = { cost, ids: p.ids }
      }
    }
    if (!best) return { points: [from, target], length: dist(from, target), ids: [] }
    const points = [from, ...best.ids.map((id) => this.nodes[id]), target]
    return { points, length: best.cost, ids: best.ids }
  }

  /** Nearest waypoint by straight distance (fallback when nothing is visible). */
  nearest (p) {
    let best = null
    let bestD = Infinity
    for (const [id, q] of Object.entries(this.nodes)) {
      const d = dist(p, q)
      if (d < bestD) { bestD = d; best = id }
    }
    return best
  }
}

function dist (a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}
