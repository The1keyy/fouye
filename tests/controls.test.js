import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CONTROL_GROUPS, keyLabel, promptFor, resolveControls } from '../src/content/controls.js'
import { config } from '../src/config.js'

test('keyLabel produces readable labels', () => {
  assert.equal(keyLabel('ArrowUp'), '↑')
  assert.equal(keyLabel('KeyE'), 'E')
  assert.equal(keyLabel('ShiftLeft'), 'Shift')
  assert.equal(keyLabel('Escape'), 'Esc')
  assert.equal(keyLabel('Digit3'), '3')
})

test('every bound action appears in the controls guide, and every guide action is bound', () => {
  const guided = new Set(CONTROL_GROUPS.flatMap((g) => g.controls.flatMap((c) => c.actions ?? [])))
  for (const action of Object.keys(config.input.bindings)) assert.ok(guided.has(action), `${action} missing from guide`)
  for (const action of guided) assert.ok(config.input.bindings[action], `guide lists unbound action ${action}`)
})

test('resolveControls follows the live bindings (rebinding updates the guide)', () => {
  const rebound = { ...config.input.bindings, interact: ['KeyG'] }
  const all = resolveControls(rebound).flatMap((g) => g.controls)
  assert.deepEqual(all.find((c) => c.label.startsWith('Interact')).keys, ['G'])
  const move = all.find((c) => c.label.startsWith('Move'))
  assert.deepEqual(move.keys, ['↑', '←', '↓', '→'])
})

test('availableOnly hides controls that are not implemented yet', () => {
  const shown = resolveControls(config.input.bindings, { availableOnly: true }).flatMap((g) => g.controls)
  assert.ok(shown.every((c) => c.available))
  assert.ok(shown.some((c) => c.label.startsWith('Interact')), 'interact is available since 6.1')
  assert.ok(shown.some((c) => c.label.startsWith('Send a test')), 'execute (F) is available since 7.3')
  assert.ok(shown.some((c) => c.label.startsWith('Open the Security Console')), 'S is available since Phase 8')
  assert.ok(shown.some((c) => c.label.startsWith('Mute')), 'mute (M) is available since Phase 12 (audio)')
})

test('promptFor builds HUD prompts from bindings', () => {
  assert.equal(promptFor(config.input.bindings, 'interact', 'Open console'), '[E] Open console')
  assert.equal(promptFor(config.input.bindings, 'sprint', 'Sprint'), '[Shift] Sprint')
})
