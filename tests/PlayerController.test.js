import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { PlayerController } from '../src/player/PlayerController.js'
import { config } from '../src/config.js'

const cfg = { ...config.player, spawn: { x: 0, z: 0 } }

/** Fake InputManager: actions are held if any of their bound keys is in `codes`. */
const holding = (...codes) => ({
  isActionDown: (action) => config.input.bindings[action].some((code) => codes.includes(code)),
  wasActionPressed: () => false
})

function simulate ({ keys, yaw = 0, seconds = 1, hz = 60, controller }) {
  const c = controller ?? new PlayerController({ input: holding(...keys), getCameraYaw: () => yaw, config: cfg })
  c.input = holding(...keys)
  for (let i = 0; i < Math.round(seconds * hz); i++) c.update(1 / hz)
  return c
}

test('↑ moves away from the camera for any camera yaw', () => {
  for (const yaw of [0, 0.7, Math.PI / 2, Math.PI, -2.4]) {
    const c = simulate({ keys: ['ArrowUp'], yaw })
    const moved = c.position.clone().normalize()
    const cameraForward = new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))
    assert.ok(moved.dot(cameraForward) > 0.9999, `yaw ${yaw}: moved ${moved.toArray()}`)
  }
})

test('← / → strafe left/right relative to the camera', () => {
  const right = simulate({ keys: ['ArrowRight'] })
  const left = simulate({ keys: ['ArrowLeft'] })
  assert.ok(right.position.x > 1 && Math.abs(right.position.z) < 1e-9)
  assert.ok(left.position.x < -1)
})

test('diagonal movement is not faster than straight movement', () => {
  const straight = simulate({ keys: ['ArrowUp'], seconds: 2 })
  const diagonal = simulate({ keys: ['ArrowUp', 'ArrowRight'], seconds: 2 })
  assert.ok(Math.abs(straight.speed - cfg.walkSpeed) < 0.01, `straight ${straight.speed}`)
  assert.ok(Math.abs(diagonal.speed - cfg.walkSpeed) < 0.01, `diagonal ${diagonal.speed}`)
})

test('Shift sprints; releasing all keys decelerates to a full stop', () => {
  const c = simulate({ keys: ['ArrowUp', 'ShiftLeft'], seconds: 2 })
  assert.ok(Math.abs(c.speed - cfg.sprintSpeed) < 0.01, `sprint ${c.speed}`)
  assert.equal(c.sprinting, true)
  simulate({ keys: [], seconds: 2, controller: c })
  assert.equal(c.speed, 0)
  assert.equal(c.sprinting, false)
})

test('opposite keys cancel out', () => {
  const c = simulate({ keys: ['ArrowUp', 'ArrowDown'] })
  assert.equal(c.position.length(), 0)
})

test('the character turns to face its movement direction (slerp)', () => {
  const c = simulate({ keys: ['ArrowRight'], seconds: 1.5 })
  const facing = new Vector3(0, 0, -1).applyQuaternion(c.orientation)
  assert.ok(facing.dot(new Vector3(1, 0, 0)) > 0.999, `facing ${facing.toArray()}`)
})

test('turning around takes the short way and finishes', () => {
  const c = simulate({ keys: ['ArrowUp'], seconds: 1 })
  simulate({ keys: ['ArrowDown'], seconds: 1.5, controller: c })
  const facing = new Vector3(0, 0, -1).applyQuaternion(c.orientation)
  assert.ok(facing.dot(new Vector3(0, 0, 1)) > 0.999, `facing ${facing.toArray()}`)
})

test('distance covered is nearly frame-rate independent (30 Hz vs 144 Hz within 2%)', () => {
  const slow = simulate({ keys: ['ArrowUp'], hz: 30, seconds: 2 }).position.length()
  const fast = simulate({ keys: ['ArrowUp'], hz: 144, seconds: 2 }).position.length()
  assert.ok(Math.abs(slow - fast) / fast < 0.02, `30 Hz ${slow.toFixed(3)} m vs 144 Hz ${fast.toFixed(3)} m`)
})

test('WASD keys do not move the character (they are action keys)', () => {
  const c = simulate({ keys: ['KeyW', 'KeyA', 'KeyS', 'KeyD'] })
  assert.equal(c.position.length(), 0)
  assert.equal(c.speed, 0)
})

test('Shift alone (no direction) does not move or count as sprinting', () => {
  const c = simulate({ keys: ['ShiftLeft'] })
  assert.equal(c.position.length(), 0)
  assert.equal(c.sprinting, false)
})
