import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world/World.js'
import { CollisionWorld } from '../src/physics/CollisionWorld.js'
import { config } from '../src/config.js'
import { DESTINATIONS } from '../src/content/wayfinding.js'
import { NAV_EDGES } from '../src/navigation/campusNav.js'
import { buildMapModel, districtAt, mapTransform } from '../src/ui/map/mapModel.js'

const collision = new CollisionWorld()
const world = new World({ scene: new Scene(), collision, config })
const m = buildMapModel({ colliders: collision.colliders, terminals: world.anchors.terminals, platformSize: config.world.platformSize })

test('the map is built from the world: every terminal, destination, walkable path and district', () => {
  assert.equal(m.terminals.length, world.anchors.terminals.length)
  assert.equal(m.destinations.length, DESTINATIONS.length)
  assert.equal(m.paths.length, NAV_EDGES.length)
  assert.deepEqual(m.districts.map((d) => d.zone).sort(), ['compute', 'gateway', 'identity', 'security'])
})

test('buildings and props come from the colliders, inside the platform; the water is drawn as water', () => {
  const inside = (b) => b.minX >= -60 && b.maxX <= 60 && b.minZ >= -60 && b.maxZ <= 60
  assert.ok(m.buildings.length > 5 && m.buildings.every(inside))
  assert.ok(m.props.length > 20 && m.props.every(inside))
  const lb = m.buildings.concat(m.props).find((b) => b.minX < -27 && b.maxX > -27 && b.minZ < 0 && b.maxZ > 0)
  assert.ok(lb, 'the load balancer tower is on the map')
  const waterBox = (b) => b.minX >= m.water.x0 - 0.01 && b.maxX <= m.water.x1 + 0.01 && b.minZ >= m.water.z0 - 0.01 && (b.maxX - b.minX) * (b.maxZ - b.minZ) > 20
  assert.equal(m.buildings.filter(waterBox).length, 0, 'the water collider is not drawn as a building')
})

test('transform: north-up (−z up), round trip, districts and the plaza found by position', () => {
  const T = mapTransform({ cx: 10, cz: -5, scale: 3, w: 200, h: 100 })
  assert.deepEqual(T.toPx(10, -5), [100, 50])
  const [px, pz] = T.toPx(0, -20)
  assert.ok(pz < 50, 'north is up')
  const [x, z] = T.toWorld(px, pz)
  assert.ok(Math.abs(x) < 1e-9 && Math.abs(z + 20) < 1e-9)
  assert.equal(districtAt(m, 0, 3), 'hub')
  assert.equal(districtAt(m, -40, 0), 'compute')
  assert.equal(districtAt(m, 30, -40), null)
})
