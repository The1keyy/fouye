import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { CharacterModel, HIP_HEIGHT } from '../src/player/CharacterModel.js'
import { config } from '../src/config.js'

const make = () => new CharacterModel({ config: config.character })

test('character is about 1.8 m tall, stands on y = 0, and stays within budget', () => {
  const model = make()
  model.root.updateMatrixWorld(true)
  const all = new Box3().setFromObject(model.root)
  assert.ok(Math.abs(all.min.y) < 1e-5, `feet should touch y=0, min.y=${all.min.y}`)
  assert.ok(all.max.y > 1.74 && all.max.y < 1.9, `top of the twists at ${all.max.y.toFixed(3)} m`)
  // Sculpted anatomy + Cuban links + extruded pendant: ~17k triangles (≈6% of the 300k scene budget).
  assert.ok(model.triangleCount < 18000, `triangles: ${model.triangleCount}`)
  assert.ok(model.meshes.length + model.pendant.meshes.length <= 30, `meshes (draw calls): ${model.meshes.length}`)
  model.dispose()
})

test('character faces −Z: eyes are in front of the head center', () => {
  const model = make()
  model.root.updateMatrixWorld(true)
  const headCenter = model.bones.head.getWorldPosition(new Vector3())
  const eyes = model.bones.eyes.getWorldPosition(new Vector3())
  assert.ok(eyes.z < headCenter.z - 0.06, `eyes z ${eyes.z} vs head ${headCenter.z}`)
})

test('eyes protrude past the sculpted eye sockets (visible, no z-fighting)', () => {
  const model = make()
  model.root.updateMatrixWorld(true)
  const face = new Box3().setFromObject(model.bones.eyes)
  const headZ = model.bones.head.getWorldPosition(new Vector3()).z
  assert.ok(face.min.z < headZ - 0.085, `eye front ${(face.min.z - headZ).toFixed(3)}`)
  model.dispose()
})

test('pendant hangs from its own bone in front of the chest; chain and gold use a metal material', () => {
  const model = make()
  model.root.updateMatrixWorld(true)
  const pendant = new Box3().setFromObject(model.pendant.object3D)
  const torsoZ = model.bones.torso.getWorldPosition(new Vector3()).z
  assert.ok(pendant.max.z < torsoZ - 0.12, 'in front of the chest')
  assert.ok(pendant.max.x - pendant.min.x > 0.1, `pendant width ${(pendant.max.x - pendant.min.x).toFixed(3)} m (readable)`)
  assert.equal(model.materials.gold.metalness, 1)
  assert.ok(model.meshes.some((m) => m.name === 'torso-gold'), 'Cuban chain present')
  model.dispose()
})

test('twists/bandana, eyes and pendant have their own bones (ready for sway, blink, swing)', () => {
  const model = make()
  assert.ok(model.bones.hair.children.length > 0)
  assert.ok(model.bones.eyes.children.length > 0)
  assert.ok(model.bones.pendant.children.length > 0)
  model.dispose()
})

test('hip height constant matches the built leg', () => {
  const model = make()
  model.root.updateMatrixWorld(true)
  const foot = model.feet[0].getWorldPosition(new Vector3())
  const hip = model.bones.legL.getWorldPosition(new Vector3())
  assert.ok(Math.abs(hip.y - foot.y - HIP_HEIGHT) < 1e-9)
  model.dispose()
})

test('the model is rendering-only (no animation methods)', () => {
  const model = make()
  assert.equal(typeof model.animate, 'undefined')
  assert.ok(model.bones.legL && model.bones.kneeL && model.bones.ankleL && model.feet.length === 2)
  model.dispose()
})
