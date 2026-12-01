import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Vector3 } from 'three'
import { PlayerController } from '../src/player/PlayerController.js'
import { CollisionWorld } from '../src/physics/CollisionWorld.js'
import { config } from '../src/config.js'

const cfg = { ...config.player, spawn: { x: 0, z: 0 } }
const box = (x0, y0, z0, x1, y1, z1) => new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1))

/** Controllable fake input: `held` key codes; `tap(code)` makes a press visible for one frame. */
function makeInput () {
  const held = new Set()
  let pressed = new Set()
  const has = (set, action) => config.input.bindings[action].some((c) => set.has(c))
  return {
    held,
    tap: (code) => pressed.add(code),
    isActionDown: (a) => has(held, a),
    wasActionPressed: (a) => has(pressed, a),
    endFrame: () => { pressed = new Set() }
  }
}

function setup (colliders = [], spawn = { x: 0, z: 0 }) {
  const collision = new CollisionWorld()
  for (const b of colliders) collision.addBox(b)
  const input = makeInput()
  const c = new PlayerController({ input, getCameraYaw: () => 0, config: { ...cfg, spawn }, collision })
  const run = (seconds, hz = 60, each) => {
    for (let i = 0; i < Math.round(seconds * hz); i++) {
      c.update(1 / hz)
      input.endFrame()
      each?.(c)
    }
  }
  return { c, input, collision, run }
}

test('walking into a wall stops at the wall', () => {
  const { c, input, run } = setup([box(-5, 0, -4, 5, 3, -3)]) // wall face at z = -3
  input.held.add('ArrowUp')
  run(3)
  assert.ok(Math.abs(c.position.z - (-3 + cfg.radius)) < 1e-6, `z = ${c.position.z}`)
  assert.ok(c.speed < 0.01, 'velocity into the wall is removed')
})

test('moving diagonally into a wall slides along it at the full sideways speed', () => {
  const { c, input, run } = setup([box(-50, 0, -4, 50, 3, -3)])
  input.held.add('ArrowUp'); input.held.add('ArrowRight')
  run(3)
  assert.ok(c.position.x > 3, `slid to x = ${c.position.x}`)
  assert.ok(c.position.z >= -3 + cfg.radius - 1e-6)
})

test('no tunneling through a thin wall while sprinting at dt = 0.1 s', () => {
  const { c, input, run } = setup([box(-5, 0, -3.05, 5, 3, -2.95)])
  input.held.add('ArrowUp'); input.held.add('ShiftLeft')
  run(3, 10)
  assert.ok(c.position.z > -2.95, `went through: z = ${c.position.z}`)
})

test('jump reaches the configured height and lands back on y = 0', () => {
  const { c, input, run } = setup()
  let apex = 0
  input.tap('Space')
  run(2, 60, (p) => { apex = Math.max(apex, p.position.y) })
  assert.ok(Math.abs(apex - cfg.jumpHeight) / cfg.jumpHeight < 0.03, `apex ${apex.toFixed(3)} m`)
  assert.equal(c.position.y, 0)
  assert.equal(c.grounded, true)
})

test('jump height is frame-rate independent (30 Hz vs 144 Hz within 5%)', () => {
  const apexAt = (hz) => {
    const { input, run } = setup()
    let apex = 0
    input.tap('Space')
    run(2, hz, (p) => { apex = Math.max(apex, p.position.y) })
    return apex
  }
  const a = apexAt(30)
  const b = apexAt(144)
  assert.ok(Math.abs(a - b) / b < 0.05, `30 Hz ${a.toFixed(3)} vs 144 Hz ${b.toFixed(3)}`)
})

test('justJumped and justLanded fire exactly once per jump', () => {
  const { input, run } = setup()
  let jumps = 0
  let lands = 0
  let landingSpeed = 0
  input.tap('Space')
  run(2, 60, (p) => { if (p.justJumped) jumps++; if (p.justLanded) { lands++; landingSpeed = p.landingSpeed } })
  assert.equal(jumps, 1)
  assert.equal(lands, 1)
  assert.ok(landingSpeed > 4, `landing speed ${landingSpeed}`)
})

test('no double jump: pressing Space in mid-air does nothing', () => {
  const { c, input, run } = setup()
  input.tap('Space')
  run(0.3)
  const vyBefore = c.velocity.y
  input.tap('Space')
  run(1 / 60)
  assert.ok(c.velocity.y < vyBefore, 'velocity kept decreasing (no second launch)')
})

test('holding Space does not auto-repeat jumps (one jump per press)', () => {
  const { input, run } = setup()
  let jumps = 0
  input.tap('Space') // the press
  input.held.add('Space') // then held down
  run(3, 60, (p) => { if (p.justJumped) jumps++ })
  assert.equal(jumps, 1)
})

test('jump buffer: a press just before landing jumps again on touchdown', () => {
  const { c, input, run } = setup()
  input.tap('Space')
  const airtime = (2 * c.jumpSpeed) / cfg.gravity
  run(airtime - 0.06) // ~60 ms before landing
  input.tap('Space')
  let jumps = 0
  run(0.3, 60, (p) => { if (p.justJumped) jumps++ })
  assert.equal(jumps, 1)
})

test('a running jump lands on top of a 1 m box and stands on it', () => {
  const { c, input, run } = setup([box(-1, 0, -3, 1, 1.0, -1)], { x: 0, z: 2 })
  input.held.add('ArrowUp')
  // Run toward the box (front face at z = -1) and take off ~0.8 m before it.
  for (let i = 0; i < 300 && c.position.z > -0.2; i++) run(1 / 60)
  input.tap('Space')
  run(0.35)
  input.held.clear() // stop pushing so we don't run off the far side
  run(1.5)
  assert.ok(Math.abs(c.position.y - 1.0) < 1e-9, `standing at y = ${c.position.y}`)
  assert.equal(c.grounded, true)
})

test('walks up a low step without jumping, and falls off a ledge', () => {
  const { c, input, run } = setup([box(-1, 0, -3, 1, 0.25, -1)])
  input.held.add('ArrowUp')
  run(0.5)
  assert.equal(c.position.y, 0.25, 'stepped up')
  run(1.5) // keep walking past the far edge (z = -3)
  assert.equal(c.position.y, 0, 'stepped back down to the floor')
})

test('walking off a high ledge falls with gravity (not instant snap)', () => {
  const { c, input, run } = setup([box(-1, 0, -2, 1, 1.0, 2)])
  c.teleport(0, 0, 1.0)
  input.held.add('ArrowRight')
  let fell = false
  run(1.5, 60, (p) => { if (!p.grounded && p.position.y > 0.05 && p.position.y < 0.95) fell = true })
  assert.ok(fell, 'passed through intermediate heights while airborne')
  assert.equal(c.position.y, 0)
})

test('coyote time: a jump right after running off a ledge still works', () => {
  const { c, input, run } = setup([box(-1, 0, -2, 1, 1.0, 2)])
  c.teleport(0.6, 0, 1.0)
  input.held.add('ArrowRight')
  let leftAt = -1
  let frame = 0
  run(0.5, 60, (p) => { frame++; if (leftAt < 0 && !p.grounded) leftAt = frame })
  assert.ok(leftAt > 0)
  // Re-run deterministically: jump 3 frames (50 ms) after leaving the ledge.
  const s = setup([box(-1, 0, -2, 1, 1.0, 2)])
  s.c.teleport(0.6, 0, 1.0)
  s.input.held.add('ArrowRight')
  let jumped = false
  for (let f = 1; f <= 60; f++) {
    if (f === leftAt + 3) s.input.tap('Space')
    s.c.update(1 / 60)
    s.input.endFrame()
    if (s.c.justJumped) jumped = true
  }
  assert.ok(jumped, 'jump accepted within the coyote window')
})

test('head bump: a low ceiling stops the jump early', () => {
  const { c, input, run } = setup([box(-2, 2.3, -2, 2, 3, 2)]) // ceiling bottom at 2.3 m
  input.tap('Space')
  let apex = 0
  run(1.5, 60, (p) => { apex = Math.max(apex, p.position.y) })
  assert.ok(apex <= 2.3 - cfg.height + 1e-9, `feet reached ${apex}`)
  assert.equal(c.position.y, 0)
})

test('fall safety: below fallResetY the player returns to the spawn point', () => {
  const collision = new CollisionWorld({ floorY: null }) // no floor at all
  const input = makeInput()
  const c = new PlayerController({ input, getCameraYaw: () => 0, config: { ...cfg, spawn: { x: 3, z: 4 } }, collision })
  c.teleport(20, 20, 5)
  c.grounded = false
  let respawned = false
  for (let i = 0; i < 300 && !respawned; i++) { c.update(1 / 60); respawned = c.respawned }
  assert.ok(respawned, 'respawned')
  assert.deepEqual([c.position.x, c.position.z], [3, 4])
})
