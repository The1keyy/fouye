import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventBus } from '../src/core/EventBus.js'
import { Tutorial } from '../src/modes/Tutorial.js'
import { TUTORIAL_STEPS } from '../src/content/tutorial.js'

function setup ({ flags = [] } = {}) {
  const events = new EventBus()
  const pressed = new Set()
  const input = { wasActionPressed: (a) => pressed.has(a) }
  const player = { position: { x: 0, z: 18 }, grounded: true }
  const rig = { yaw: 0, pitch: 0.32, targetDistance: 5.5 }
  const set = new Set(flags)
  const progress = { hasFlag: (f) => set.has(f), setFlag: (f) => { const n = !set.has(f); set.add(f); return n } }
  const navCalls = []
  const nav = { setDestination: (id) => { navCalls.push(id); return true } }
  const t = new Tutorial({ events, input, player, cameraRig: rig, nav, progress })
  const seen = []
  events.on('tutorial:step', (e) => seen.push(e))
  const tick = (n = 1, dt = 0.05) => { for (let i = 0; i < n; i++) { t.update(dt); pressed.clear() } }
  const press = (a) => { pressed.add(a); tick() }
  const settle = () => tick(25) // let the "Nice!" feedback pass
  return { events, t, player, rig, set, nav: navCalls, press, tick, settle, seen }
}
const id = (t) => t.step.id

test('starts on the first Free Roam for a new player; not for someone who finished it or the first steps', () => {
  const a = setup()
  a.events.emit('state:changed', { from: 'MENU', to: 'FREE_ROAM' })
  assert.equal(a.t.active, true)
  for (const flags of [['tutorial:done'], ['firstSteps:done']]) {
    const b = setup({ flags })
    b.events.emit('state:changed', { from: 'MENU', to: 'FREE_ROAM' })
    assert.equal(b.t.active, false, flags[0])
  }
})

test('information steps wait for Enter (and Backspace goes back); action steps never advance on Enter', () => {
  const { t, press } = setup()
  t.start()
  assert.equal(id(t), 'welcome')
  press('confirm')
  assert.equal(id(t), 'campus')
  press('back')
  assert.equal(id(t), 'welcome')
  press('confirm'); press('confirm')
  assert.equal(id(t), 'move')
  press('confirm')
  assert.equal(id(t), 'move', 'cannot skip an action with Enter')
})

test('the whole tutorial completes by doing each action, with feedback and a saved completion', () => {
  const { t, events, player, rig, press, tick, settle, set, nav, seen } = setup()
  t.start()
  press('confirm'); press('confirm')
  player.position.x = 5; tick(); settle()                                   // move ≥ 4 m
  assert.equal(id(t), 'jump')
  assert.ok(seen.some((e) => e.praise), 'praise shown')
  player.grounded = false; tick(); player.grounded = true; tick(); settle()  // jump + land
  rig.yaw = 0.6; tick(); rig.yaw = 1.2; tick(); settle()                    // rotate ≥ 1 rad
  rig.targetDistance = 3.5; tick(); settle()                                 // zoom
  rig.pitch = 0.7; tick(); settle()                                          // tilt
  assert.equal(id(t), 'overview')
  events.emit('camera:mode', { mode: 'overview' }); tick()
  assert.equal(id(t), 'overview', 'needs to come back too')
  events.emit('camera:mode', { mode: 'normal' }); tick(); settle()
  events.emit('panel:open', { id: 'campus-map' }); events.emit('panel:close', { id: 'campus-map' }); tick(); settle()
  assert.equal(id(t), 'navigate')
  assert.deepEqual(nav, ['loadBalancer'], 'guides to the load balancer')
  events.emit('nav:arrived', { id: 'loadBalancer' }); tick(); settle()
  events.emit('interact:inspect', { id: 'loadBalancer', kind: 'resource' }); tick(); settle()
  assert.equal(id(t), 'function')
  press('confirm')
  events.emit('traffic:probe', {}); tick(); settle()
  events.emit('traffic:answered', { seconds: 2.1, path: [] }); tick(); settle()
  assert.equal(id(t), 'results')
  assert.equal(t.result.ok, true)
  press('confirm')
  assert.equal(id(t), 'freeRoam')
  let ended = null
  events.on('tutorial:ended', (e) => { ended = e })
  press('confirm')
  assert.equal(t.active, false)
  assert.deepEqual(ended, { completed: true })
  assert.ok(set.has('tutorial:done'))
  assert.equal(TUTORIAL_STEPS.length, 16)
})

test('skip ends it for good; W A S D on the walking step shows the arrow-keys hint; idle shows the step hint', () => {
  const { t, press, tick, seen } = setup()
  t.start()
  press('confirm'); press('confirm')
  press('openSecurity') // S
  assert.match(seen.at(-1).hint, /arrow keys/)
  tick(19 * 20)
  assert.ok(seen.at(-1).hint, 'a hint after ~18 s')
  t.skip()
  assert.equal(t.active, false)
  assert.equal(t.completed, true)
})

test('`due` says the tutorial will start, before it starts (other guides stay quiet in that frame, 11G G1)', () => {
  const a = setup()
  assert.equal(a.t.due, true, 'new player')
  assert.equal(a.t.active, false)
  a.events.emit('state:changed', { from: 'MENU', to: 'FREE_ROAM' })
  a.t.skip()
  assert.equal(a.t.due, false, 'skipped: never due again')
  assert.equal(setup({ flags: ['firstSteps:done'] }).t.due, false, 'experienced player')
})
