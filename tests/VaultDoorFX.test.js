import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group, Mesh, MeshBasicMaterial, Scene, BoxGeometry } from 'three'
import { VaultDoorFX } from '../src/visuals/VaultDoorFX.js'

function setup () {
  const scene = new Scene()
  const doors = ['vault0', 'vault1'].map((id, i) => {
    const leaf = new Group()
    leaf.position.set(i * 8, 2, -49.95)
    const ring = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ color: 0xb26bff }))
    const spokes = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ color: 0xb26bff }))
    return { id, x: i * 8, z: -49.15, leaf, ring, spokes }
  })
  return { scene, doors, fx: new VaultDoorFX({ scene, doors, baseColor: 0xb26bff }) }
}
const run = (fx, s) => { for (let t = 0; t < s; t += 1 / 60) fx.update(1 / 60, t) }

test('granted: the door slides open, the doorway glows green, the ring turns green; then it closes again', () => {
  const { doors, fx } = setup()
  fx.grant('vault0')
  run(fx, 1)
  const d = fx.doors[0]
  assert.ok(doors[0].leaf.position.x > 1.4, `slid ${doors[0].leaf.position.x.toFixed(2)} m`)
  assert.equal(d.portal.visible, true)
  const c = doors[0].ring.material.color
  assert.ok(c.g > c.r && c.g > c.b, 'ring reads green')
  assert.equal(doors[1].leaf.position.x, 8, 'the other door is untouched')
  run(fx, 2.5)
  assert.ok(Math.abs(doors[0].leaf.position.x) < 1e-6, 'closed again')
  assert.equal(d.portal.visible, false)
})

test('denied: shake + red padlock above the door, ring red; nothing left over afterwards', () => {
  const { scene, doors, fx } = setup()
  fx.deny('vault1')
  run(fx, 0.3)
  const d = fx.doors[1]
  assert.equal(d.lock.visible, true)
  assert.ok(d.lock.scale.x > 1, 'big enough to read from across the zone')
  const c = doors[1].ring.material.color
  assert.ok(c.r > c.g && c.r > c.b, 'ring reads red')
  run(fx, 2)
  assert.equal(d.lock.visible, false)
  assert.ok(Math.abs(doors[1].leaf.position.x - 8) < 1e-6, 'shake settled')
  assert.deepEqual(fx.stats, { granted: 0, denied: 1 })
  fx.dispose()
  assert.equal(scene.children.length, 0)
})
