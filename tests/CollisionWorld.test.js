import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, BoxGeometry, Mesh, MeshBasicMaterial, Vector3 } from 'three'
import { CollisionWorld } from '../src/physics/CollisionWorld.js'

const box = (x0, y0, z0, x1, y1, z1) => new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1))
const body = { radius: 0.35, height: 1.8, stepHeight: 0.3 }

test('addFromObject uses the world-space bounds of a positioned mesh', () => {
  const world = new CollisionWorld()
  const mesh = new Mesh(new BoxGeometry(2, 1, 4), new MeshBasicMaterial())
  mesh.position.set(10, 0.5, -3)
  const c = world.addFromObject(mesh)
  assert.deepEqual([c.min.x, c.min.y, c.min.z, c.max.x, c.max.y, c.max.z], [9, 0, -5, 11, 1, -1])
})

test('remove and removeByTag', () => {
  const world = new CollisionWorld()
  const a = world.addBox(box(0, 0, 0, 1, 1, 1))
  world.addBox(box(2, 0, 0, 3, 1, 1), { tag: 'bounds' })
  world.addBox(box(4, 0, 0, 5, 1, 1), { tag: 'bounds' })
  world.remove(a)
  assert.equal(world.colliders.length, 2)
  world.removeByTag('bounds')
  assert.equal(world.colliders.length, 0)
})

test('moveCharacter stops at a wall', () => {
  const world = new CollisionWorld()
  world.addBox(box(-5, 0, -1, 5, 3, 0)) // wall whose near face is at z = 0
  const p = { x: 0, y: 0, z: 2 }
  for (let i = 0; i < 100; i++) world.moveCharacter(p, 0, -0.1, body)
  assert.ok(Math.abs(p.z - body.radius) < 1e-9, `z = ${p.z}`)
  assert.equal(world.contactCount > 0, true)
  assert.equal(world.contacts[0].nz, 1)
})

test('a diagonal push into a wall slides along it', () => {
  const world = new CollisionWorld()
  world.addBox(box(-50, 0, -1, 50, 3, 0))
  const p = { x: 0, y: 0, z: 0.5 }
  for (let i = 0; i < 20; i++) world.moveCharacter(p, 0.1, -0.1, body)
  assert.ok(p.x > 1.9, `slid to x = ${p.x}`)
  assert.ok(p.z >= body.radius - 1e-9)
})

test('no tunneling: a 0.6 m move per frame cannot cross a 0.1 m wall', () => {
  const world = new CollisionWorld()
  world.addBox(box(-5, 0, -0.05, 5, 3, 0.05))
  const p = { x: 0, y: 0, z: 1 }
  for (let i = 0; i < 10; i++) world.moveCharacter(p, 0, -0.62, body) // sprint 6.2 m/s at dt = 0.1
  assert.ok(p.z > 0, `crossed the wall: z = ${p.z}`)
})

test('corner: two walls at once push out on both axes', () => {
  const world = new CollisionWorld()
  world.addBox(box(-5, 0, -1, 5, 3, 0))
  world.addBox(box(-1, 0, -5, 0, 3, 5))
  const p = { x: 0.1, y: 0, z: 0.1 }
  world.resolveCircle(p, body.radius, 0.3, 1.8)
  assert.ok(p.x >= body.radius - 1e-9 && p.z >= body.radius - 1e-9, `${p.x}, ${p.z}`)
})

test('low boxes (≤ step height) are not walls; boxes above the head are not walls', () => {
  const world = new CollisionWorld()
  world.addBox(box(-1, 0, -1, 1, 0.25, 1)) // step
  world.addBox(box(-1, 2.5, -1, 1, 3, 1)) // overhead
  const p = { x: 0, y: 0, z: 0 }
  world.resolveCircle(p, body.radius, p.y + body.stepHeight, p.y + body.height)
  assert.deepEqual([p.x, p.z], [0, 0])
})

test('groundHeight returns the highest walkable top under the circle', () => {
  const world = new CollisionWorld()
  world.addBox(box(-1, 0, -1, 1, 0.25, 1))
  world.addBox(box(-1, 0, -1, 1, 1.0, 1))
  assert.equal(world.groundHeight(0, 0, 0.2, 0 + 0.3), 0.25, 'the 1 m box is too high to be ground')
  assert.equal(world.groundHeight(0, 0, 0.2, 1.2), 1.0, 'from above, the 1 m top is ground')
  assert.equal(world.groundHeight(5, 5, 0.2, 10), 0, 'nothing below → floor')
  assert.equal(new CollisionWorld({ floorY: null }).groundHeight(0, 0, 0.2, 1), -Infinity)
})

test('ceilingHeight finds the lowest bottom above', () => {
  const world = new CollisionWorld()
  world.addBox(box(-1, 2.3, -1, 1, 3, 1))
  world.addBox(box(-1, 4, -1, 1, 5, 1))
  assert.equal(world.ceilingHeight(0, 0, 0.2, 1.8), 2.3)
  assert.equal(world.ceilingHeight(3, 3, 0.2, 1.8), Infinity)
})

test('raycast returns the nearest hit and honors the camera filter', () => {
  const world = new CollisionWorld()
  world.addBox(box(-1, 0, -6, 1, 3, -5))
  world.addBox(box(-1, 0, -3, 1, 3, -2), { tag: 'bounds', blocksCamera: false })
  const origin = { x: 0, y: 1, z: 0 }
  const dir = { x: 0, y: 0, z: -1 }
  assert.equal(world.raycast(origin, dir, 20), 5, 'the invisible wall is ignored by default')
  assert.equal(world.raycast(origin, dir, 20, () => true), 2)
  assert.equal(world.raycast(origin, dir, 4), null, 'beyond max distance')
})
