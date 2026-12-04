import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world/World.js'
import { CollisionWorld } from '../src/physics/CollisionWorld.js'
import { config } from '../src/config.js'
import { NAV_EDGES, NAV_NODES, PLAZA_ANCHOR, zoneAt } from '../src/navigation/campusNav.js'
import { DESTINATIONS } from '../src/content/wayfinding.js'
import { NavGraph, obstaclesFrom, pathLength, sampleAlong, segmentClear, snapToWalkable } from '../src/navigation/pathfinding.js'

let cached = null
function campus () {
  if (cached) return cached
  const collision = new CollisionWorld()
  const world = new World({ scene: new Scene(), collision, config })
  const obstacles = obstaclesFrom(collision.colliders)
  cached = { world, collision, obstacles, graph: new NavGraph(NAV_NODES, NAV_EDGES, obstacles) }
  return cached
}

test('segmentClear: boxes are grown by the radius; misses and hits', () => {
  const box = [{ minX: -1, minZ: -1, maxX: 1, maxZ: 1 }]
  assert.equal(segmentClear([-5, 0], [5, 0], box), false)
  assert.equal(segmentClear([-5, 2], [5, 2], box, 0.35), true)
  assert.equal(segmentClear([-5, 1.2], [5, 1.2], box, 0.35), false, 'within the radius')
  assert.equal(segmentClear([-5, -5], [-4, -4], box), true, 'segment ends before the box')
})

test('every waypoint stands on free ground and every edge is walkable (no route through a building)', () => {
  const { obstacles } = campus()
  for (const [id, p] of Object.entries(NAV_NODES)) {
    assert.ok(segmentClear(p, [p[0] + 0.01, p[1]], obstacles, 0.45), `waypoint ${id} touches a collider`)
  }
  for (const [a, b] of NAV_EDGES) {
    assert.ok(segmentClear(NAV_NODES[a], NAV_NODES[b], obstacles, 0.4), `edge ${a}–${b} crosses a collider`)
  }
})

test('the waypoint graph is connected', () => {
  const { graph } = campus()
  for (const id of Object.keys(NAV_NODES)) assert.ok(graph.shortestPath('spawn', id), `no path spawn → ${id}`)
})

test('routes bend around obstacles: spawn → database goes through the server aisle and the subnet gap', () => {
  const { graph } = campus()
  const r = graph.route([0, 18], [-52.4, -2.6])
  assert.ok(r.ids.includes('aisleWest') && r.ids.includes('subnetGap'), r.ids.join(' > '))
  for (let i = 1; i < r.points.length; i++) assert.ok(graph.clear(r.points[i - 1], r.points[i]), `leg ${i} blocked`)
  assert.ok(Math.abs(pathLength(r.points) - r.length) < 0.01)
})

test('a visible target is a single straight leg', () => {
  const { graph } = campus()
  const r = graph.route([0, 18], [0, 30])
  assert.equal(r.points.length, 2)
  assert.equal(r.ids.length, 0)
})

test('zoneAt: districts, hub default, hysteresis at the border', () => {
  assert.equal(zoneAt(0, 18), 'hub')
  assert.equal(zoneAt(-40, 0), 'compute')
  assert.equal(zoneAt(40, 0), 'security')
  assert.equal(zoneAt(0, -40), 'identity')
  assert.equal(zoneAt(0, 44), 'gateway')
  assert.equal(zoneAt(40, 31), 'harborwalk', 'the waterfront is not the Security Zone (11G, G7)')
  assert.equal(zoneAt(42, 40), 'harborwalk', 'the Overlook pier')
  assert.equal(zoneAt(40, 10), 'security')
  assert.equal(zoneAt(-21, 0), 'hub')
  assert.equal(zoneAt(-21, 0, 'compute'), 'compute', 'just outside the border: still compute')
  assert.equal(zoneAt(-19, 0, 'compute'), 'hub', 'past the pad: back in the hub')
  // Walking from Security or the Gateway onto the Harborwalk (11G.4: the hysteresis used to keep the old name).
  assert.equal(zoneAt(42, 31.6, 'security'), 'harborwalk')
  assert.equal(zoneAt(42, 40, 'gateway'), 'harborwalk')
  assert.equal(zoneAt(23, 20, 'security'), 'security', 'the border pad still works next to the Harborwalk')
})

test('arriving at a district entrance means standing in that district (11G.4)', () => {
  for (const d of DESTINATIONS.filter((x) => ['compute', 'security', 'identity'].includes(x.id))) {
    // The farthest arrival point toward the hub (the direction you approach from).
    const len = Math.hypot(d.target[0], d.target[1])
    const x = d.target[0] - (d.target[0] / len) * d.radius
    const z = d.target[1] - (d.target[1] / len) * d.radius
    assert.equal(zoneAt(x, z), d.zone, `${d.id}: arrival at (${x.toFixed(1)}, ${z.toFixed(1)}) is in ${zoneAt(x, z)}`)
  }
})

test('sampleAlong spaces samples evenly around corners and points them along the path', () => {
  const pts = [[0, 0], [0, 4], [3, 4]]
  const s = sampleAlong(pts, { spacing: 1, start: 0.5 })
  assert.equal(s.length, 7)
  assert.deepEqual([s[0].x, s[0].z, s[0].dx, s[0].dz], [0, 0.5, 0, 1])
  assert.deepEqual([s[4].dx, s[4].dz], [1, 0], 'after the corner the direction turns')
  assert.ok(Math.abs(s[4].x - 0.5) < 1e-9)
})

test('the Phase 11E plaza anchor is the hub center and its approach waypoint exists', () => {
  assert.deepEqual([PLAZA_ANCHOR.x, PLAZA_ANCHOR.z], [0, 0])
  assert.ok(NAV_NODES[PLAZA_ANCHOR.approach])
})

test('snapToWalkable: a free point stays; points inside buildings, props or the water move just outside', () => {
  const { obstacles } = campus()
  assert.deepEqual(snapToWalkable([0, 20], obstacles), [0, 20])
  const inside = [[-27, 0, 'load balancer'], [-40, 33, 'academic hall'], [45, 50, 'water'], [0, 0, 'Beacon']]
  for (const [x, z, what] of inside) {
    const s = snapToWalkable([x, z], obstacles, { maxRadius: 12 })
    assert.ok(s, `${what}: snapped`)
    assert.ok(segmentClear(s, [s[0] + 0.01, s[1]], obstacles, 0.4), `${what}: snapped point is walkable`)
  }
  const off = snapToWalkable([90, -90], obstacles)
  assert.ok(Math.abs(off[0]) <= 58 && Math.abs(off[1]) <= 58, 'clamped to the platform')
})
