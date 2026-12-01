import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { CharacterModel } from '../src/player/CharacterModel.js'
import { CharacterAnimator } from '../src/player/CharacterAnimator.js'
import { config } from '../src/config.js'

const speeds = { walk: config.player.walkSpeed, sprint: config.player.sprintSpeed }
const JUMP_SPEED = Math.sqrt(2 * config.player.gravity * config.player.jumpHeight)

function make () {
  const model = new CharacterModel({ config: config.character })
  const animator = new CharacterAnimator({ model, config: config.character, speeds })
  return { model, animator }
}

const motion = (over = {}) => ({ speed: 0, grounded: true, verticalVelocity: 0, jumpSpeed: JUMP_SPEED, justLanded: false, landingSpeed: 0, ...over })

/**
 * Walks the model forward (−Z) at constant `speed` and measures how far each foot moves in world
 * space between consecutive frames while it is in stance. A perfect planted foot moves 0.
 */
function measureFootSlide (speed, hz = 60) {
  const { model, animator } = make()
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
    animator.update(dt, motion({ speed }))
    model.root.updateMatrixWorld(true)
    const stance = [animator._left.stance, animator._right.stance]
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

test('idle: after stopping, the character settles back into the idle pose', () => {
  const { model, animator } = make()
  for (let i = 0; i < 120; i++) animator.update(1 / 60, motion({ speed: config.player.walkSpeed }))
  for (let i = 0; i < 120; i++) animator.update(1 / 60, motion())
  assert.ok(animator.walkWeight < 0.01, `walk weight ${animator.walkWeight}`)
  assert.ok(Math.abs(model.bones.legL.rotation.x) < 0.01)
  assert.ok(Math.abs(model.bones.body.position.y) < 0.005)
  model.dispose()
})

test('idle is alive: breathing and head movement change over time', () => {
  const { model, animator } = make()
  animator.update(0.5, motion())
  const torsoY = model.bones.torso.position.y
  const headY = model.bones.head.rotation.y
  animator.update(0.7, motion())
  assert.notEqual(model.bones.torso.position.y, torsoY)
  assert.notEqual(model.bones.head.rotation.y, headY)
  model.dispose()
})

test('jump: airborne pose tucks the knees and lifts both feet', () => {
  const { model, animator } = make()
  for (let i = 0; i < 30; i++) animator.update(1 / 60, motion({ grounded: false, verticalVelocity: JUMP_SPEED * 0.6 }))
  model.root.updateMatrixWorld(true)
  const feet = model.feet.map((f) => f.getWorldPosition(new Vector3()))
  assert.ok(animator.airWeight > 0.99)
  assert.ok(feet[0].y > 0.2, `lead foot lifted ${feet[0].y.toFixed(3)} m`)
  assert.ok(feet[1].y > 0.05, `trail foot lifted ${feet[1].y.toFixed(3)} m`)
  assert.ok(model.bones.kneeL.rotation.x < -0.5, 'lead knee bent')
  assert.ok(Math.abs(model.bones.armL.rotation.z) > 0.4, 'arms spread for balance')
  model.dispose()
})

test('jump: legs extend toward the ground while falling (prepare to land)', () => {
  const { model, animator } = make()
  for (let i = 0; i < 30; i++) animator.update(1 / 60, motion({ grounded: false, verticalVelocity: JUMP_SPEED }))
  model.root.updateMatrixWorld(true)
  const rising = model.feet[0].getWorldPosition(new Vector3()).y
  for (let i = 0; i < 30; i++) animator.update(1 / 60, motion({ grounded: false, verticalVelocity: -JUMP_SPEED }))
  model.root.updateMatrixWorld(true)
  const falling = model.feet[0].getWorldPosition(new Vector3()).y
  assert.ok(falling < rising - 0.15, `rising ${rising.toFixed(3)} → falling ${falling.toFixed(3)}`)
})

test('landing: the body dips and recovers, knees bend, feet stay on the ground', () => {
  const { model, animator } = make()
  for (let i = 0; i < 30; i++) animator.update(1 / 60, motion({ grounded: false, verticalVelocity: -JUMP_SPEED }))
  animator.update(1 / 60, motion({ justLanded: true, landingSpeed: JUMP_SPEED }))
  let deepest = 0
  let minFoot = Infinity
  for (let i = 0; i < 40; i++) {
    animator.update(1 / 60, motion())
    model.root.updateMatrixWorld(true)
    deepest = Math.min(deepest, model.bones.body.position.y)
    for (const f of model.feet) minFoot = Math.min(minFoot, f.getWorldPosition(new Vector3()).y)
  }
  assert.ok(deepest < -0.05, `hips dipped ${deepest.toFixed(3)} m`)
  assert.ok(minFoot > -1e-4, `feet went below ground ${minFoot}`)
  assert.equal(animator.dip, 0, 'dip finished')
  assert.ok(Math.abs(model.bones.body.position.y) < 0.01, 'recovered to standing height')
})

test('gait phase freezes in the air (no running in mid-air)', () => {
  const { animator } = make()
  animator.update(1 / 60, motion({ speed: 3 }))
  const phase = animator.phase
  for (let i = 0; i < 20; i++) animator.update(1 / 60, motion({ speed: 3, grounded: false, verticalVelocity: 2 }))
  assert.equal(animator.phase, phase)
})

test('pendant swings: back when accelerating, forward when braking, kicks on landing, settles', () => {
  const { model, animator } = make()
  let speed = 0
  for (let i = 0; i < 30; i++) { speed = Math.min(6.2, speed + 0.4); animator.update(1 / 60, motion({ speed })) }
  const accelerating = animator.pendantX
  for (let i = 0; i < 120; i++) animator.update(1 / 60, motion({ speed: 6.2 }))
  for (let i = 0; i < 12; i++) { speed = Math.max(0, speed - 0.5); animator.update(1 / 60, motion({ speed })) }
  const braking = animator.pendantX
  assert.ok(accelerating <= 0.01, `accelerating → back toward the chest (${accelerating.toFixed(3)})`)
  assert.ok(braking > 0.1, `braking → swings forward (${braking.toFixed(3)})`)
  for (let i = 0; i < 300; i++) animator.update(1 / 60, motion())
  assert.ok(Math.abs(animator.pendantX) < 0.02, 'settles at rest')
  animator.update(1 / 60, motion({ justLanded: true, landingSpeed: JUMP_SPEED }))
  for (let i = 0; i < 6; i++) animator.update(1 / 60, motion())
  assert.ok(animator.pendantX > 0.05, 'landing kicks it')
  for (let i = 0; i < 60; i++) animator.update(1 / 60, motion({ speed: 3, turnRate: 3 }))
  assert.ok(Math.abs(animator.pendantZ) > 0.05, 'swings sideways when turning')
  model.dispose()
})
