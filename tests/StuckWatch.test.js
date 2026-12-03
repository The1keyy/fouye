import { test } from 'node:test'
import assert from 'node:assert/strict'
import { StuckWatch } from '../src/player/StuckWatch.js'
import { EventBus } from '../src/core/EventBus.js'
import { config } from '../src/config.js'

function setup () {
  const held = new Set()
  const player = { position: { x: 0, z: 0 } }
  const events = new EventBus()
  const seen = []
  events.on('player:stuck', (e) => seen.push(e))
  const w = new StuckWatch({ input: { isActionDown: (a) => held.has(a) }, player, events, config: config.player })
  const run = (s, move = 0) => { for (let i = 0; i < s * 60; i++) { player.position.z -= move / 60; w.update(1 / 60) } }
  return { held, player, seen, run }
}

test('pushing against a wall for a few seconds offers the reset once, then waits for the cooldown', () => {
  const { held, seen, run } = setup()
  held.add('moveForward')
  run(config.player.stuckTime + 0.1)
  assert.equal(seen.length, 1)
  run(10)
  assert.equal(seen.length, 1, 'cooldown: no nagging')
  run(config.player.stuckHintCooldown)
  assert.equal(seen.length, 2)
})

test('walking normally, or standing still without input, never triggers it', () => {
  const { held, seen, run } = setup()
  run(10)
  held.add('moveForward')
  run(10, 3.2)
  assert.equal(seen.length, 0)
})
