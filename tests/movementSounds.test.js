import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MovementSounds, crossed } from '../src/audio/movementSounds.js'
import { EventBus } from '../src/core/EventBus.js'
import { config } from '../src/config.js'

/** Fake player/dog whose gait phase advances like the animators: phase += speed · dt / (2 · stride). */
function setup ({ random = () => 0.1, active = true } = {}) {
  const events = new EventBus()
  const log = []
  const player = { controller: { speed: 0, grounded: true }, animator: { phase: 0 } }
  const dog = { controller: { speed: 0, sitting: false, position: { x: 1, z: 2 } }, animator: { phase: 0, party: 0 } }
  const state = { active }
  const audio = { play: (name, opts = {}) => { log.push({ name, ...opts }); return true } }
  const m = new MovementSounds({ events, player, dog, isActive: () => state.active, random })
  m.start({ audio, config: config.audio })
  const run = (seconds, { speed = 0, dogSpeed = 0, grounded = true, dt = 1 / 60 } = {}) => {
    for (let t = 0; t < seconds; t += dt) {
      player.controller.speed = speed
      player.controller.grounded = grounded
      if (grounded && speed > 1e-4) player.animator.phase = (player.animator.phase + (speed * dt) / 2.8) % 1
      dog.controller.speed = dogSpeed
      if (dogSpeed > 1e-3) dog.animator.phase = (dog.animator.phase + (dogSpeed * dt) / 1.6) % 1
      m.update(dt)
    }
  }
  return { events, log, m, run, state, player, dog, count: (n) => log.filter((l) => l.name === n).length }
}

test('crossed: foot plants at phase 0 and 0.5, including the wrap', () => {
  assert.equal(crossed(0.45, 0.55), true)
  assert.equal(crossed(0.95, 0.05), true)
  assert.equal(crossed(0.1, 0.3), false)
})

test('steps: cadence follows speed (one per foot plant), run variant above runSpeed', () => {
  const walk = setup()
  walk.run(5, { speed: 3.2 }) // 3.2 m/s × 5 s / 2.8 m per cycle × 2 plants ≈ 11 steps
  assert.ok(Math.abs(walk.count('step') - 11) <= 1, `walk ${walk.count('step')}`)
  assert.equal(walk.count('stepRun'), 0)
  const sprint = setup()
  sprint.run(5, { speed: 6.2 })
  assert.ok(Math.abs(sprint.count('stepRun') - 22) <= 1, `run ${sprint.count('stepRun')}`)
})

test('steps: none while standing still, in the air, or outside gameplay', () => {
  const t = setup()
  t.run(3, { speed: 0 })
  t.run(1, { speed: 0.2 }) // drifting to a stop
  t.run(2, { speed: 5, grounded: false })
  assert.equal(t.count('step') + t.count('stepRun'), 0)
  t.state.active = false
  t.run(2, { speed: 3.2 })
  assert.equal(t.count('step'), 0, 'paused / menus: silent')
})

test('jump and landing: soft step-downs are silent, hard landings heavier', () => {
  const t = setup()
  t.events.emit('player:jumped')
  t.events.emit('player:landed', { speed: 1.2 })
  t.events.emit('player:landed', { speed: 6 })
  t.events.emit('player:landed', { speed: 14 })
  const lands = t.log.filter((l) => l.name === 'land')
  assert.equal(t.count('jump'), 1)
  assert.equal(lands.length, 2)
  assert.ok(lands[1].weight > lands[0].weight)
  assert.equal(lands[1].weight, 1)
})

test('Byte: paws while trotting, none when sitting or celebrating; positional at the dog', () => {
  const t = setup()
  t.run(4, { dogSpeed: 3 })
  const paws = t.count('paw')
  assert.ok(paws >= 12, `paws ${paws}`)
  assert.deepEqual([t.log[0].at.x, t.log[0].at.z], [1, 2])
  t.dog.controller.sitting = true
  t.run(2, { dogSpeed: 3 })
  t.dog.controller.sitting = false
  t.dog.animator.party = 1
  t.run(1, { dogSpeed: 3 })
  assert.equal(t.count('paw'), paws)
})

test('Byte: barks rarely — cooldown and chance; arrivals in a row never bark twice', () => {
  const yes = setup({ random: () => 0.1 })
  for (let i = 0; i < 10; i++) { yes.events.emit('nav:arrived', {}); yes.run(1) }
  assert.equal(yes.count('bark'), 1, 'one bark in 10 s of arrivals')
  yes.run(config.audio.dog.barkCooldown)
  yes.events.emit('nav:arrived', {})
  assert.equal(yes.count('bark'), 2)
  assert.ok(yes.m.stats().minBarkGap >= config.audio.dog.barkCooldown, 'two arrival barks never closer than the cooldown')
  const no = setup({ random: () => 0.9 })
  no.events.emit('nav:arrived', {})
  assert.equal(no.count('bark'), 0, 'the chance can say no')
})

test('Byte: pants after a long run, happy bark on mission success only', () => {
  const t = setup()
  t.run(4, { dogSpeed: 5 })
  t.run(1, { dogSpeed: 0 })
  assert.equal(t.count('pant'), config.audio.dog.pantCount)
  t.run(2, { dogSpeed: 0 })
  assert.equal(t.count('pant'), config.audio.dog.pantCount, 'once, not on every idle frame')
  t.events.emit('challenge:finished', { success: false })
  assert.equal(t.count('barkHappy'), 0)
  t.events.emit('challenge:finished', { success: true, stars: 3 })
  assert.equal(t.count('barkHappy'), 1)
  assert.equal(t.m.stats().happy, 1)
  assert.equal(t.m.stats().barks, 0, 'happy barks are counted apart from arrival barks')
})
