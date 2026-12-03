import test from 'node:test'
import assert from 'node:assert/strict'
import { KeyHelp } from '../src/modes/KeyHelp.js'
import { config } from '../src/config.js'

function rig ({ tutorial = false } = {}) {
  const pressed = new Set()
  const toasts = []
  const player = { speed: 0 }
  let target = null
  const help = new KeyHelp({
    input: { wasActionPressed: (a) => pressed.has(a) },
    events: { emit: (name, t) => toasts.push(t) },
    player,
    getTarget: () => target,
    bindings: config.input.bindings,
    isTutorialActive: () => tutorial
  })
  const frame = (actions = [], dt = 1 / 60) => { pressed.clear(); actions.forEach((a) => pressed.add(a)); help.update(dt) }
  return { help, toasts, player, frame, setTarget: (t) => { target = t } }
}

test('W then A while standing still → move-with-the-arrow-keys hint, with the bound key labels', () => {
  const r = rig()
  r.frame(['toggleNetworkView'])
  r.frame([], 0.3)
  r.frame(['openSecurity'])
  const hint = r.toasts.find((t) => /arrow keys/.test(t.title))
  assert.ok(hint, 'hint shown')
  assert.match(hint.title, /↑/)
  assert.match(hint.text, /W A S D are action keys/)
})

test('a single action key, a deliberate toggle (A A), or keys pressed while walking give no wrong-key hint', () => {
  const r = rig()
  r.frame(['toggleNetworkView']); r.frame([], 0.5); r.frame(['toggleNetworkView'])
  assert.equal(r.toasts.length, 0, 'A twice = deliberate network-view toggle')
  r.player.speed = 3
  r.frame(['openSecurity']); r.frame(['resourceInfo'])
  assert.equal(r.toasts.length, 0, 'walking: the keys are being used as actions')
})

test('W with nothing in reach → "Nothing to inspect here"; twice quickly → wrong-key hint; rate-limited', () => {
  const r = rig()
  r.frame(['inspect'])
  assert.equal(r.toasts.at(-1).title, 'Nothing to inspect here')
  r.frame([], 0.4); r.frame(['inspect'])
  assert.match(r.toasts.at(-1).title, /arrow keys/)
  const n = r.toasts.length
  r.frame(['inspect']); r.frame(['openSecurity']) // within the cooldown
  assert.equal(r.toasts.filter((t) => /arrow keys/.test(t.title)).length, 1, 'cooldown')
  assert.ok(r.toasts.length <= n + 1)
  // With a target, W is a real inspect: no help.
  const r2 = rig(); r2.setTarget({ id: 'gateway' })
  r2.frame(['inspect']); r2.frame(['inspect'])
  assert.equal(r2.toasts.length, 0)
})

test('silent while the tutorial runs (it has its own hints); at most 3 hints per session', () => {
  const t = rig({ tutorial: true })
  t.frame(['inspect']); t.frame(['openSecurity'])
  assert.equal(t.toasts.length, 0)
  const r = rig()
  for (let i = 0; i < 6; i++) { r.frame(['toggleNetworkView']); r.frame(['openSecurity']); r.frame([], 31) }
  assert.equal(r.toasts.filter((x) => /arrow keys/.test(x.title)).length, 3)
})
