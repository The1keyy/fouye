import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Scene, Vector3 } from 'three'
import { NpcCrowd } from '../src/visuals/NpcCrowd.js'
import { PRINCIPALS } from '../src/content/iam.js'

test('the whole team is 6 instanced meshes; legs swing in opposite directions while walking', () => {
  const scene = new Scene()
  const crowd = new NpcCrowd({ scene, people: PRINCIPALS })
  assert.equal(scene.children.filter((c) => c.name.startsWith('npc-')).length, 6)
  const avatars = PRINCIPALS.map((p, i) => ({ x: i * 2, z: -33, heading: Math.PI, moving: i === 0, walk: 0.3 }))
  crowd.update(avatars, 1)
  const m = new Matrix4()
  const foot = (index) => { crowd.parts.leg.getMatrixAt(index, m); return new Vector3(0, -0.8, 0).applyMatrix4(m) }
  const l = foot(0); const r = foot(1)
  assert.ok(Math.abs(l.z - r.z) > 0.2, 'walking: feet apart front/back')
  const l2 = foot(2); const r2 = foot(3)
  assert.ok(Math.abs(l2.z - r2.z) < 1e-6, 'standing still: feet together')
  // The Backup Service is a drone: floating torso, no visible limbs.
  const drone = PRINCIPALS.findIndex((p) => p.kind === 'service')
  crowd.parts.leg.getMatrixAt(drone * 2, m)
  const s = new Vector3().setFromMatrixScale(m)
  assert.equal(s.length(), 0)
  crowd.parts.torso.getMatrixAt(drone, m)
  assert.ok(new Vector3().setFromMatrixPosition(m).y > 0.9, 'hovering')
  crowd.dispose()
  assert.equal(scene.children.length, 0)
})
