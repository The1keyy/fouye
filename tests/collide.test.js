import { test } from 'node:test'
import assert from 'node:assert/strict'
import { circleOverlapsFootprint, circleVsAABB, rayVsAABB } from '../src/physics/collide.js'

const box = { min: { x: 0, y: 0, z: 0 }, max: { x: 2, y: 1, z: 2 } }
const out = () => ({ hit: false, nx: 0, nz: 0, depth: 0 })
const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `expected ${b}, got ${a}`)

test('circle clearly outside → no hit', () => {
  assert.equal(circleVsAABB(5, 5, 0.5, box, out()).hit, false)
})

test('circle exactly touching an edge is not a hit (no zero-depth contacts)', () => {
  assert.equal(circleVsAABB(-0.5, 1, 0.5, box, out()).hit, false)
})

test('circle overlapping the left edge → push −X by the overlap', () => {
  const r = circleVsAABB(-0.2, 1, 0.5, box, out())
  assert.equal(r.hit, true)
  close(r.nx, -1); close(r.nz, 0); close(r.depth, 0.3)
})

test('circle overlapping the far (+Z) edge → push +Z', () => {
  const r = circleVsAABB(1, 2.3, 0.5, box, out())
  close(r.nx, 0); close(r.nz, 1); close(r.depth, 0.2)
})

test('circle at a corner → diagonal push toward the center', () => {
  const r = circleVsAABB(2.2, 2.2, 0.5, box, out())
  assert.equal(r.hit, true)
  close(r.nx, Math.SQRT1_2); close(r.nz, Math.SQRT1_2)
  close(r.depth, 0.5 - Math.hypot(0.2, 0.2))
})

test('circle just outside a corner (in the diagonal gap) → no hit', () => {
  // Distance to the corner is ~0.57 > r: a rectangle test would wrongly report a hit here.
  assert.equal(circleVsAABB(2.4, 2.4, 0.5, box, out()).hit, false)
})

test('center inside the box → leave through the nearest side', () => {
  const r = circleVsAABB(1.9, 1, 0.5, box, out())
  close(r.nx, 1); close(r.nz, 0)
  close(r.depth, 0.1 + 0.5) // 0.1 to the side + full radius
})

test('applying the MTV separates the shapes', () => {
  const pos = { x: 1.8, z: 2.1 }
  const r = circleVsAABB(pos.x, pos.z, 0.4, box, out())
  pos.x += r.nx * r.depth
  pos.z += r.nz * r.depth
  const after = circleVsAABB(pos.x, pos.z, 0.4 - 1e-9, box, out())
  assert.equal(after.hit, false)
})

test('circleOverlapsFootprint agrees with circleVsAABB', () => {
  for (const [x, z] of [[-0.2, 1], [2.4, 2.4], [1, 1], [3, 1], [2.2, 2.2]]) {
    assert.equal(circleOverlapsFootprint(x, z, 0.5, box), circleVsAABB(x, z, 0.5, box, out()).hit, `${x},${z}`)
  }
})

test('ray hits the front face at the right distance', () => {
  close(rayVsAABB({ x: -3, y: 0.5, z: 1 }, { x: 1, y: 0, z: 0 }, box), 3)
})

test('ray pointing away from the box misses', () => {
  assert.equal(rayVsAABB({ x: -3, y: 0.5, z: 1 }, { x: -1, y: 0, z: 0 }, box), null)
})

test('ray passing beside the box misses', () => {
  assert.equal(rayVsAABB({ x: -3, y: 0.5, z: 5 }, { x: 1, y: 0, z: 0 }, box), null)
})

test('ray parallel to a slab and outside it misses; inside it can hit', () => {
  assert.equal(rayVsAABB({ x: -1, y: 5, z: 1 }, { x: 1, y: 0, z: 0 }, box), null)
  close(rayVsAABB({ x: -1, y: 0.5, z: 1 }, { x: 1, y: 0, z: 0 }, box), 1)
})

test('diagonal ray through a corner region', () => {
  const t = rayVsAABB({ x: -1, y: 0.5, z: -1 }, { x: 1, y: 0, z: 1 }, box)
  close(t, 1)
})

test('origin inside the box → t = 0', () => {
  assert.equal(rayVsAABB({ x: 1, y: 0.5, z: 1 }, { x: 0, y: 0, z: 1 }, box), 0)
})

test('maxT ignores hits beyond the given distance', () => {
  assert.equal(rayVsAABB({ x: -3, y: 0.5, z: 1 }, { x: 1, y: 0, z: 0 }, box, 2), null)
  close(rayVsAABB({ x: -3, y: 0.5, z: 1 }, { x: 1, y: 0, z: 0 }, box, 3.5), 3)
})
