import { test } from 'node:test'
import assert from 'node:assert/strict'
import { SecurityPendant, PENDANT_STATES } from '../src/player/SecurityPendant.js'
import { createTattooAtlas, ATLAS_REGIONS } from '../src/player/tattooAtlas.js'
import { config } from '../src/config.js'
import { EventBus } from '../src/core/EventBus.js'

const make = () => new SecurityPendant({ config: config.character.pendant })
const run = (p, seconds) => { for (let i = 0; i < seconds * 60; i++) p.update(1 / 60) }

test('idle pendant is plain gold (no emissive glow)', () => {
  const p = make()
  run(p, 1)
  assert.equal(p.state, 'idle')
  assert.equal(p.glowIntensity, 0)
  assert.equal(p.materials.shield.emissive.getHex(), 0x000000)
})

test('each security state glows in its own color', () => {
  for (const state of ['secure', 'traffic', 'threat']) {
    const p = make()
    p.setState(state)
    let peak = 0
    let color = 0
    for (let i = 0; i < 90; i++) {
      p.update(1 / 60)
      if (p.glowIntensity > peak) { peak = p.glowIntensity; color = p._color.getHex() }
    }
    assert.ok(peak > 0.5, `${state} glow ${peak}`)
    assert.equal(color, PENDANT_STATES[state].color, `${state} color`)
  }
})

test('timed states return to idle and fade back to gold', () => {
  const p = make()
  p.setState('threat', { duration: 0.5 })
  run(p, 0.3)
  assert.equal(p.state, 'threat')
  run(p, 1.5)
  assert.equal(p.state, 'idle')
  assert.ok(p.glowIntensity < 0.01)
})

test('unknown states are rejected', () => {
  assert.throws(() => make().setState('purple'), /unknown state/)
})

test('pendant geometry: cloud, keyhole backing, shield with a keyhole hole, bail ring', () => {
  const p = make()
  assert.equal(p.meshes.length, 4)
  assert.ok(p.meshes.every((m) => m.geometry.attributes.position.count > 0))
})

test('the Player forwards security:indicator events to the pendant', async () => {
  const { Scene } = await import('three')
  const { Player } = await import('../src/player/Player.js')
  const events = new EventBus()
  const input = { isActionDown: () => false, wasActionPressed: () => false }
  const player = new Player({ scene: new Scene(), input, config, events, getCameraYaw: () => 0 })
  events.emit('security:indicator', { state: 'secure' })
  assert.equal(player.model.pendant.state, 'secure')
  player.dispose()
  events.emit('security:indicator', { state: 'threat' }) // after dispose: no listener, no error
})

test('tattoo atlas: skin base, ink in the tattoo regions, clean plain-skin region', () => {
  const size = 256
  const tex = createTattooAtlas(config.character.palette, size)
  const data = tex.image.data
  const pixel = (u, v) => { const x = Math.floor(u * size); const y = Math.floor(v * size); const i = (y * size + x) * 4; return [data[i], data[i + 1], data[i + 2]] }
  const isSkin = ([r, g, b]) => Math.abs(r - 0x6f) < 3 && Math.abs(g - 0x41) < 3 && Math.abs(b - 0x28) < 3
  const inkCount = ([u0, v0, u1, v1]) => {
    let n = 0
    for (let y = Math.floor(v0 * size); y < Math.floor(v1 * size); y++) {
      for (let x = Math.floor(u0 * size); x < Math.floor(u1 * size); x++) {
        const i = (y * size + x) * 4
        if (data[i] < 0x40) n++
      }
    }
    return n
  }
  for (const name of ['torso', 'upperArmL', 'upperArmR', 'forearmL', 'forearmR']) assert.ok(inkCount(ATLAS_REGIONS[name]) > 20, `${name} has tattoos`)
  assert.equal(inkCount(ATLAS_REGIONS.plain), 0, 'plain skin has no ink')
  assert.ok(isSkin(pixel(0.66, 0.86)), 'plain region is skin colored')
  const [r] = pixel(0.25, 0.8) // bandana region
  assert.ok(r > 0x90, 'bandana region is red')
  assert.equal(tex.colorSpace, 'srgb')
})

test('an active state darkens the gold base so the glow color reads pure; idle restores gold', () => {
  const p = make()
  const gold = p.materials.shield.color.getHex()
  p.setState('threat')
  for (let i = 0; i < 20; i++) p.update(1 / 60)
  assert.notEqual(p.materials.shield.color.getHex(), gold)
  p.setState('idle')
  for (let i = 0; i < 90; i++) p.update(1 / 60)
  assert.equal(p.materials.shield.color.getHex(), gold)
})
