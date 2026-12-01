import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { CharacterModel, HIP_HEIGHT } from '../src/player/CharacterModel.js'
import { config } from '../src/config.js'

const make = () => new CharacterModel({
  config: config.character,
  speeds: { walk: config.player.walkSpeed, sprint: config.player.sprintSpeed }
})

test('character is about 1.8 m tall, stands on y = 0, and stays within the triangle budget', () => {
  const model = make()
  model.root.updateMatrixWorld(true)
  const all = new Box3().setFromObject(model.root)
  // Helmet top = head pivot + helmet center offset + scaled icosahedron radius (the antenna sits above).
  const headPivot = model.bones.head.getWorldPosition(new Vector3()).y
  const helmetTop = headPivot + 0.16 + 0.165 * 1.06
  assert.ok(Math.abs(all.min.y) < 1e-6, `feet should touch y=0, min.y=${all.min.y}`)
  assert.ok(helmetTop > 1.75 && helmetTop < 1.85, `helmet top ${helmetTop.toFixed(3)} m`)
  assert.ok(all.max.y < 1.95, `antenna tip ${all.max.y.toFixed(3)} m`)
  assert.ok(model.triangleCount < 2000, `triangles: ${model.triangleCount}`)
  // 13 animated bones × (body + optional glow) = 19 meshes; unmerged it would be ~32.
  assert.ok(model.meshes.length <= 20, `meshes (draw calls): ${model.meshes.length}`)
  model.dispose()
})

test('character faces −Z (visor is in front of the head center)', () => {
  const model = make()
  model.root.updateMatrixWorld(true)
  const visor = new Box3().setFromObject(model.bones.head.children.find((m) => m.name === 'head-glow'))
  const head = new Box3().setFromObject(model.bones.head.children.find((m) => m.name === 'head-body'))
  assert.ok(visor.min.z < head.getCenter(new Vector3()).z - 0.1, 'visor should be toward −Z')
  model.dispose()
})

/**
 * Walks the model forward (−Z) at constant `speed` and measures how far each foot moves in world
 * space between consecutive frames while it is in stance. A perfect planted foot moves 0.
 */
function measureFootSlide (speed, hz = 60) {
  const model = make()
  const dt = 1 / hz
  const prev = [new Vector3(), new Vector3()]
  const cur = [new Vector3(), new Vector3()]
  const wasStance = [false, false]
  let maxSlide = 0
  let maxStanceHeight = 0
  let minFootY = Infinity
  let maxSwingHeight = 0
  for (let frame = 0; frame < hz * 5; frame++) {
    model.root.position.z -= speed * dt
    model.animate(dt, speed)
    model.root.updateMatrixWorld(true)
    const stance = [model._left.stance, model._right.stance]
    for (let i = 0; i < 2; i++) {
      model.feet[i].getWorldPosition(cur[i])
      if (frame > hz * 2) { // after the idle→walk blend has fully settled
        minFootY = Math.min(minFootY, cur[i].y)
        if (stance[i] && wasStance[i]) {
          maxSlide = Math.max(maxSlide, Math.hypot(cur[i].x - prev[i].x, cur[i].z - prev[i].z))
          maxStanceHeight = Math.max(maxStanceHeight, Math.abs(cur[i].y))
        }
        if (!stance[i]) maxSwingHeight = Math.max(maxSwingHeight, cur[i].y)
      }
      prev[i].copy(cur[i])
      wasStance[i] = stance[i]
    }
  }
  model.dispose()
  return { maxSlide, maxStanceHeight, minFootY, maxSwingHeight }
}

test('walk: planted feet do not slide and stay on the ground', () => {
  const r = measureFootSlide(config.player.walkSpeed)
  assert.ok(r.maxSlide < 1e-4, `stance foot slid ${r.maxSlide} m in one frame`)
  assert.ok(r.maxStanceHeight < 1e-4, `stance foot left the ground by ${r.maxStanceHeight} m`)
  assert.ok(r.minFootY > -1e-4, `a foot went below the ground: ${r.minFootY}`)
  assert.ok(r.maxSwingHeight > 0.08, `swing foot should lift (got ${r.maxSwingHeight.toFixed(3)} m)`)
})

test('sprint: planted feet do not slide (at 30, 60 and 144 Hz)', () => {
  for (const hz of [30, 60, 144]) {
    const r = measureFootSlide(config.player.sprintSpeed, hz)
    assert.ok(r.maxSlide < 1e-4, `${hz} Hz: stance foot slid ${r.maxSlide} m`)
    assert.ok(r.minFootY > -1e-4, `${hz} Hz: foot below ground ${r.minFootY}`)
  }
})

test('after stopping, the character settles back into the idle pose', () => {
  const model = make()
  for (let i = 0; i < 120; i++) model.animate(1 / 60, config.player.walkSpeed)
  for (let i = 0; i < 120; i++) model.animate(1 / 60, 0)
  assert.ok(model.walkWeight < 0.01, `walk weight ${model.walkWeight}`)
  assert.ok(Math.abs(model.bones.legL.rotation.x) < 0.01)
  assert.ok(Math.abs(model.bones.body.position.y) < 0.005)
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
