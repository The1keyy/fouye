import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SIGNS, arrowAngle } from '../src/content/signage.js'
import { packAtlas, signFaces } from '../src/visuals/signLayout.js'

const faces = signFaces(SIGNS)

test('every sign the brief asks for exists, with a name and a function line on each face', () => {
  const titles = new Set(faces.flatMap((f) => [f.content.title, ...(f.content.rows ?? []).map((r) => r.title)]))
  for (const name of ['Central Hub', 'Future UMass Boston Plaza', 'Compute Zone', 'Security Zone', 'Identity Zone', 'Internet Gateway',
    'Web Servers', 'Load Balancer', 'Database Area', 'Public Subnet', 'Private Subnet', 'Firewall', 'IAM Terminal', 'Object Storage']) {
    assert.ok(titles.has(name), `missing sign: ${name}`)
  }
  for (const f of faces) {
    assert.ok(f.content.icon && f.content.title, f.id)
    assert.ok(f.content.text || f.content.badge || f.content.rows, `${f.id}: no function line`)
  }
})

test('arrows are relative to the reader: a directory facing south shows identity ahead, compute left, gateway behind', () => {
  const at = [0, 2, 14]
  assert.equal(arrowAngle(at, 0, [0, -30], Math.PI / 2), 0)
  assert.equal(arrowAngle(at, 0, [-30, 0], Math.PI / 2), -Math.PI / 2)
  assert.equal(arrowAngle(at, 0, [30, 0], Math.PI / 2), Math.PI / 2)
  assert.equal(Math.abs(arrowAngle(at, 0, [0, 44], Math.PI / 2)), Math.PI)
  // The back face (reader faces the other way) mirrors left and right.
  assert.equal(arrowAngle(at, Math.PI, [-30, 0], Math.PI / 2), Math.PI / 2)
})

test('titles are planned large enough to read at 15 m; faces pack into one 2048² atlas without losing sharpness', () => {
  for (const f of faces.filter((x) => !x.content.rows)) assert.ok(f.titleEm >= 0.27, `${f.id}: title ${f.titleEm.toFixed(2)} m`)
  // Same retry as SignRenderer: shrink 3 % at a time until it fits; titles must stay ≥ 44 px in the texture (scale ≥ 0.75).
  let scale = 1
  let packed = null
  while (!(packed = packAtlas(faces, scale)) && scale > 0.4) scale *= 0.97
  assert.ok(packed && scale >= 0.75, `atlas scale ${scale.toFixed(2)}`)
  assert.ok(packed.height <= 2048)
  const r = packed.rects
  for (let i = 0; i < r.length; i++) {
    for (let j = i + 1; j < r.length; j++) {
      const a = r[i]
      const b = r[j]
      if (a === b) continue // identical faces deliberately share one rectangle
      assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${faces[i].id} overlaps ${faces[j].id} in the atlas`)
    }
  }
})

test('no two sign faces occupy the same space (no overlapping signs)', () => {
  for (let i = 0; i < faces.length; i++) {
    for (let j = i + 1; j < faces.length; j++) {
      const a = faces[i]
      const b = faces[j]
      const d = Math.hypot(a.center[0] - b.center[0], a.center[2] - b.center[2])
      const dy = Math.abs(a.center[1] - b.center[1])
      const sameSign = a.id.split(':')[0] === b.id.split(':')[0]
      if (sameSign) continue
      assert.ok(d > 0.5 || dy > (a.h + b.h) / 2, `${a.id} and ${b.id} overlap`)
    }
  }
})
