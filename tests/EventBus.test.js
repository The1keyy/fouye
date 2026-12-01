import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventBus } from '../src/core/EventBus.js'

test('emit delivers the payload to every subscriber in order', () => {
  const bus = new EventBus()
  const calls = []
  bus.on('a', (p) => calls.push(['first', p]))
  bus.on('a', (p) => calls.push(['second', p]))
  bus.emit('a', 42)
  assert.deepEqual(calls, [['first', 42], ['second', 42]])
})

test('emitting an event with no subscribers is a no-op', () => {
  const bus = new EventBus()
  assert.doesNotThrow(() => bus.emit('nobody-listens', {}))
})

test('events are isolated by name', () => {
  const bus = new EventBus()
  let hits = 0
  bus.on('a', () => hits++)
  bus.emit('b')
  assert.equal(hits, 0)
})

test('the unsubscribe function returned by on() removes the handler', () => {
  const bus = new EventBus()
  let hits = 0
  const unsubscribe = bus.on('a', () => hits++)
  bus.emit('a')
  unsubscribe()
  bus.emit('a')
  assert.equal(hits, 1)
  assert.equal(bus.listenerCount('a'), 0)
})

test('off() removes only the given handler', () => {
  const bus = new EventBus()
  const calls = []
  const h1 = () => calls.push(1)
  const h2 = () => calls.push(2)
  bus.on('a', h1)
  bus.on('a', h2)
  bus.off('a', h1)
  bus.emit('a')
  assert.deepEqual(calls, [2])
  assert.doesNotThrow(() => bus.off('a', () => {}))
  assert.doesNotThrow(() => bus.off('missing', h1))
})

test('once() fires exactly one time', () => {
  const bus = new EventBus()
  let hits = 0
  bus.once('a', () => hits++)
  bus.emit('a')
  bus.emit('a')
  assert.equal(hits, 1)
  assert.equal(bus.listenerCount('a'), 0)
})

test('a throwing handler is reported and does not stop other handlers', () => {
  const errors = []
  const bus = new EventBus({ onError: (err, event) => errors.push([err.message, event]) })
  const calls = []
  bus.on('a', () => calls.push(1))
  bus.on('a', () => { throw new Error('boom') })
  bus.on('a', () => calls.push(3))
  bus.emit('a')
  assert.deepEqual(calls, [1, 3])
  assert.deepEqual(errors, [['boom', 'a']])
})

test('unsubscribing during an emit does not skip the remaining handlers of that emit', () => {
  const bus = new EventBus()
  const calls = []
  let offB
  bus.on('a', () => { calls.push('A'); offB() })
  offB = bus.on('a', () => calls.push('B'))
  bus.emit('a') // B still runs this time (snapshot semantics)…
  bus.emit('a') // …but not next time
  assert.deepEqual(calls, ['A', 'B', 'A'])
})

test('subscribing during an emit takes effect on the next emit', () => {
  const bus = new EventBus()
  const calls = []
  bus.once('a', () => { calls.push('outer'); bus.on('a', () => calls.push('inner')) })
  bus.emit('a')
  bus.emit('a')
  assert.deepEqual(calls, ['outer', 'inner'])
})

test('on() rejects non-function handlers', () => {
  const bus = new EventBus()
  assert.throws(() => bus.on('a', null), TypeError)
})

test('clear() removes everything', () => {
  const bus = new EventBus()
  bus.on('a', () => {})
  bus.on('b', () => {})
  bus.clear()
  assert.equal(bus.listenerCount('a') + bus.listenerCount('b'), 0)
})
