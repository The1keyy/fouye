import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Loop } from '../src/core/Loop.js'

/** Fake scheduler: records the callback so tests drive frames manually. */
function makeLoop (opts = {}) {
  const scheduler = { callback: null }
  const loop = new Loop({ setAnimationLoop: (cb) => { scheduler.callback = cb }, ...opts })
  return { loop, scheduler }
}

/** Simulates `seconds` of frames at `hz`, starting at time `t0` (ms). Returns the end time. */
function run (loop, hz, seconds, t0 = 0) {
  const frames = Math.round(hz * seconds)
  for (let i = 0; i <= frames; i++) loop.tick(t0 + (i * 1000) / hz)
  return t0 + (frames * 1000) / hz
}

test('frame-rate independence: the same rotation after 2 s at 30 Hz and at 144 Hz', () => {
  const speed = 0.8 // rad/s
  const results = [30, 60, 144].map((hz) => {
    const { loop } = makeLoop()
    const cube = { angle: 0 }
    loop.add({ update: (dt) => { cube.angle += speed * dt } })
    run(loop, hz, 2)
    return cube.angle
  })
  for (const angle of results) assert.ok(Math.abs(angle - 1.6) < 1e-9, `expected 1.6 rad, got ${angle}`)
})

test('first frame has dt = 0', () => {
  const { loop } = makeLoop()
  let first
  loop.add({ update: (dt) => { first ??= dt } })
  loop.tick(5000)
  assert.equal(first, 0)
})

test('dt is clamped to maxDelta after a long stall (e.g. hidden tab)', () => {
  const { loop } = makeLoop({ maxDelta: 0.1 })
  const deltas = []
  loop.add({ update: (dt) => deltas.push(dt) })
  loop.tick(0)
  loop.tick(16)
  loop.tick(60_000) // one minute later
  assert.equal(deltas[2], 0.1)
  assert.ok(Math.abs(loop.elapsed - 0.116) < 1e-9)
})

test('a backwards timestamp never produces a negative dt', () => {
  const { loop } = makeLoop()
  const deltas = []
  loop.add({ update: (dt) => deltas.push(dt) })
  loop.tick(1000)
  loop.tick(900)
  assert.equal(deltas[1], 0)
})

test('systems update in ascending order, ties in insertion order, then render runs', () => {
  const calls = []
  const { loop } = makeLoop({ render: () => calls.push('render') })
  loop.add({ update: () => calls.push('b0') }, 0)
  loop.add({ update: () => calls.push('c10') }, 10)
  loop.add({ update: () => calls.push('a-5') }, -5)
  loop.add({ update: () => calls.push('d0') }, 0)
  loop.tick(0)
  assert.deepEqual(calls, ['a-5', 'b0', 'd0', 'c10', 'render'])
})

test('removing a system during a frame stops it immediately, even later in the same frame', () => {
  const { loop } = makeLoop()
  const calls = []
  const victim = { update: () => calls.push('victim') }
  loop.add({ update: () => { calls.push('killer'); loop.remove(victim) } }, 0)
  loop.add(victim, 1)
  loop.tick(0)
  loop.tick(16)
  assert.deepEqual(calls, ['killer', 'killer'])
})

test('adding a system during a frame takes effect next frame', () => {
  const { loop } = makeLoop()
  const calls = []
  const late = { update: () => calls.push('late') }
  loop.add({ update: () => { calls.push('adder'); if (!calls.includes('added')) { calls.push('added'); loop.add(late) } } })
  loop.tick(0)
  loop.tick(16)
  assert.deepEqual(calls, ['adder', 'added', 'adder', 'late'])
})

test('the unsubscribe function from add() removes the system', () => {
  const { loop } = makeLoop()
  let hits = 0
  const remove = loop.add({ update: () => hits++ })
  loop.tick(0)
  remove()
  loop.tick(16)
  assert.equal(hits, 1)
})

test('add() rejects objects without update()', () => {
  const { loop } = makeLoop()
  assert.throws(() => loop.add({}), TypeError)
})

test('start/stop drive the scheduler; restart does not create a time jump', () => {
  const { loop, scheduler } = makeLoop()
  loop.start()
  assert.equal(typeof scheduler.callback, 'function')
  scheduler.callback(0)
  scheduler.callback(16)
  loop.stop()
  assert.equal(scheduler.callback, null)
  loop.start()
  scheduler.callback(10_000) // resumed much later: treated as a first frame
  assert.ok(Math.abs(loop.elapsed - 0.016) < 1e-9)
})

test('an exception stops the loop and is reported once', () => {
  const errors = []
  const { loop, scheduler } = makeLoop({ onError: (e) => errors.push(e.message) })
  loop.add({ update: () => { throw new Error('bad system') } })
  loop.start()
  scheduler.callback(0)
  assert.equal(loop.running, false)
  assert.equal(scheduler.callback, null)
  assert.deepEqual(errors, ['bad system'])
})
