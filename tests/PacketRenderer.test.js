import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Scene, Vector3 } from 'three'
import { World } from '../src/world/World.js'
import { CollisionWorld } from '../src/physics/CollisionWorld.js'
import { PacketRenderer } from '../src/visuals/PacketRenderer.js'
import { NETWORK_LINKS, polylineLength } from '../src/world/network/campusNetwork.js'
import { config } from '../src/config.js'

const scene = new Scene()
const world = new World({ scene, collision: new CollisionWorld(), config })

test('the world builds one cable curve per network link, through the layout points', () => {
  assert.equal(world.network.curves.size, NETWORK_LINKS.length)
  for (const link of NETWORK_LINKS) {
    const len = world.network.lengths[link.id]
    assert.ok(len >= polylineLength(link.points) - 1e-6, `${link.id}: a curve is never shorter than its polyline`)
    assert.ok(len < polylineLength(link.points) * 1.15, `${link.id}: and not much longer`)
    const start = world.network.curves.get(link.id).getPointAt(0)
    assert.ok(Math.abs(start.x - link.points[0][0]) < 1e-6 && Math.abs(start.z - link.points[0][1]) < 1e-6)
  }
})

test('300 packets = one InstancedMesh draw; each sits exactly on its cable (+ lift), both directions', () => {
  const r = new PacketRenderer({ scene, curves: world.network.curves, config: config.network.packets })
  const ids = [...world.network.curves.keys()]
  const packets = Array.from({ length: 300 }, (_, i) => ({
    linkId: ids[i % ids.length], dir: i % 2 ? -1 : 1, s: (i * 0.137) % 1, type: 'request', state: 'moving', fade: 1, seed: i / 300
  }))
  r.update(packets, 1.5, { x: 0, z: 0 })
  assert.equal(r.mesh.count, 300)
  assert.equal(scene.children.filter((o) => o.name === 'packets').length, 1, 'one mesh')
  const m = new Matrix4()
  const pos = new Vector3()
  const expected = new Vector3()
  for (const i of [0, 1, 57, 299]) {
    const p = packets[i]
    r.mesh.getMatrixAt(i, m)
    pos.setFromMatrixPosition(m)
    world.network.curves.get(p.linkId).getPointAt(p.dir > 0 ? p.s : 1 - p.s, expected)
    expected.y += config.network.packets.lift
    assert.ok(pos.distanceTo(expected) < 1e-5, `packet ${i} off its cable by ${pos.distanceTo(expected)}`)
  }
  r.update([], 2)
  assert.equal(r.mesh.count, 0, 'nothing drawn when idle')
  r.dispose()
})
