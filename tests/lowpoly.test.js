import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { bake, ellipseRadius, ellipsoid, sculpt, sculptLimb, twistStrand, uDist } from '../src/utils/lowpoly.js'

test('sculpt: normals point outward and UVs cover 0…1', () => {
  const g = sculpt({ height: 1, radius: () => 0.5, radial: 16, rings: 4 })
  const p = g.attributes.position
  const n = g.attributes.normal
  for (let i = 0; i < p.count; i++) {
    const radial = new Vector3(p.getX(i), 0, p.getZ(i)).normalize()
    const normal = new Vector3(n.getX(i), n.getY(i), n.getZ(i))
    assert.ok(normal.dot(radial) > 0.9, `vertex ${i} normal points inward`)
  }
  const uv = g.attributes.uv
  let maxU = 0
  let maxV = 0
  for (let i = 0; i < uv.count; i++) { maxU = Math.max(maxU, uv.getX(i)); maxV = Math.max(maxV, uv.getY(i)) }
  assert.equal(maxU, 1)
  assert.equal(maxV, 1)
})

test('sculpt ring convention: u = 0.25 is the front (−Z), u = 0.75 the back (+Z)', () => {
  const g = sculpt({ height: 1, radius: (u) => (uDist(u, 0.25) < 0.01 ? 0.8 : 0.5), radial: 16, rings: 1 })
  const p = g.attributes.position
  let front = 0
  for (let i = 0; i < p.count; i++) front = Math.min(front, p.getZ(i))
  assert.ok(Math.abs(front + 0.8) < 1e-6, `front bump at z = ${front}`)
})

test('sculptLimb hangs from the joint; ellipsoid has the requested extents', () => {
  const limb = sculptLimb(0.3, () => 0.05)
  limb.computeBoundingBox()
  assert.ok(Math.abs(limb.boundingBox.max.y) < 1e-6 && Math.abs(limb.boundingBox.min.y + 0.3) < 1e-6) // float32 positions
  const e = ellipsoid(0.1, 0.2, 0.05, 24, 16)
  e.computeBoundingBox()
  const b = e.boundingBox
  assert.ok(Math.abs(b.max.y - 0.2) < 1e-6 && Math.abs(b.max.x - 0.1) < 0.002 && Math.abs(b.max.z - 0.05) < 0.002)
})

test('ellipseRadius gives the half-axes along X and Z', () => {
  assert.ok(Math.abs(ellipseRadius(0, 0.3, 0.1) - 0.3) < 1e-9)
  assert.ok(Math.abs(ellipseRadius(0.25, 0.3, 0.1) - 0.1) < 1e-9)
})

test('twistStrand is a closed, rounded rope', () => {
  const g = twistStrand(0.3, 0.03, 0.02)
  g.computeBoundingBox()
  assert.ok(g.boundingBox.min.y < -0.29)
  assert.ok(g.boundingBox.max.x > 0.025)
})

test('bake squeezes UVs into an atlas region and adds vertex colors', () => {
  const g = bake(sculpt({ height: 1, radius: () => 1, radial: 4, rings: 1 }), 0xff0000, [0, 0, 0], [0, 0, 0], [1, 1, 1], [0.5, 0.5, 0.75, 1])
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    assert.ok(uv.getX(i) >= 0.5 && uv.getX(i) <= 0.75 && uv.getY(i) >= 0.5 && uv.getY(i) <= 1)
  }
  assert.ok(g.attributes.color)
  assert.equal(g.index, null)
})
