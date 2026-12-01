import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  angleDelta, clamp, damp, dampAngle, dampFactor, degToRad, lerp, lerpAngle, smoothstep, wrapAngle
} from '../src/utils/math.js'

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `expected ${b}, got ${a}`)
const deg = degToRad

test('clamp, lerp, smoothstep basics', () => {
  assert.equal(clamp(5, 0, 1), 1)
  assert.equal(clamp(-5, 0, 1), 0)
  assert.equal(clamp(0.5, 0, 1), 0.5)
  close(lerp(2, 4, 0.25), 2.5)
  assert.equal(smoothstep(0), 0)
  assert.equal(smoothstep(1), 1)
  close(smoothstep(0.5), 0.5)
  assert.equal(smoothstep(2), 1)
})

test('wrapAngle maps into [-π, π)', () => {
  close(wrapAngle(0), 0)
  close(wrapAngle(deg(190)), deg(-170))
  close(wrapAngle(deg(-190)), deg(170))
  close(wrapAngle(deg(720 + 30)), deg(30))
  close(wrapAngle(Math.PI), -Math.PI)
})

test('angleDelta takes the short way around (350° → 10° is +20°)', () => {
  close(angleDelta(deg(350), deg(10)), deg(20))
  close(angleDelta(deg(10), deg(350)), deg(-20))
  close(angleDelta(deg(-170), deg(170)), deg(-20))
})

test('lerpAngle turns the short way across the ±180° seam', () => {
  // Halfway from 350° to 10° is 0° (≡ 360°), not 180°.
  close(wrapAngle(lerpAngle(deg(350), deg(10), 0.5)), 0)
  close(wrapAngle(lerpAngle(deg(170), deg(-170), 0.5)), -Math.PI)
})

test('dampFactor is 0 at dt = 0 and approaches 1 for large dt', () => {
  assert.equal(dampFactor(10, 0), 0)
  assert.ok(dampFactor(10, 10) > 0.999999)
  close(dampFactor(1, 1), 1 - Math.exp(-1))
})

test('damp is frame-rate independent: same result at 30 Hz and 144 Hz', () => {
  const simulate = (hz) => {
    let x = 0
    for (let i = 0; i < hz; i++) x = damp(x, 10, 6, 1 / hz) // 1 second
    return x
  }
  close(simulate(30), simulate(144), 1e-9)
  close(simulate(30), 10 * (1 - Math.exp(-6)), 1e-9)
})

test('dampAngle is frame-rate independent and wraps correctly', () => {
  const simulate = (hz) => {
    let a = deg(350)
    for (let i = 0; i < hz / 2; i++) a = dampAngle(a, deg(10), 8, 1 / hz)
    return wrapAngle(a)
  }
  close(simulate(30), simulate(144), 1e-9)
  // It moved toward +10° through 0°, never through 180°.
  const result = simulate(60)
  assert.ok(result > deg(-10) && result <= deg(10), `unexpected angle ${result}`)
})
