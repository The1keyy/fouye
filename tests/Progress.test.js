import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Progress } from '../src/core/Progress.js'
import { Storage } from '../src/utils/storage.js'
import { EventBus } from '../src/core/EventBus.js'
import { TERMINALS } from '../src/content/terminals.js'

function memoryBackend () {
  const map = new Map()
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: (k) => map.delete(k), map }
}

test('a terminal counts once: discover() is true only the first time, and emits once', () => {
  const events = new EventBus()
  const seen = []
  events.on('terminal:discovered', (e) => seen.push(e))
  const p = new Progress({ storage: new Storage({ backend: memoryBackend() }), terminals: TERMINALS, events })
  assert.equal(p.count, 0)
  assert.equal(p.total, 16)
  assert.equal(p.discover('compute-lb'), true)
  assert.equal(p.discover('compute-lb'), false)
  assert.equal(p.discover('no-such-terminal'), false)
  assert.equal(p.count, 1)
  assert.deepEqual(seen, [{ id: 'compute-lb', count: 1, total: 16 }])
})

test('discoveries persist across a reload and keep the settings section intact', () => {
  const backend = memoryBackend()
  const storage = new Storage({ backend })
  storage.write('settings', { quality: 'low' })
  new Progress({ storage, terminals: TERMINALS }).discover('identity-mfa')
  const reloaded = new Progress({ storage: new Storage({ backend }), terminals: TERMINALS })
  assert.equal(reloaded.isDiscovered('identity-mfa'), true)
  assert.equal(reloaded.count, 1)
  assert.equal(new Storage({ backend }).read().settings.quality, 'low', 'settings untouched')
})

test('saved ids that no longer exist (or garbage) are ignored', () => {
  const backend = memoryBackend()
  backend.setItem('fouye:v1', JSON.stringify({ version: 1, progress: { discoveredTerminals: ['hub-cloud', 'removed-terminal', 42, null, 'hub-cloud'] } }))
  const p = new Progress({ storage: new Storage({ backend }), terminals: TERMINALS })
  assert.equal(p.count, 1)
  backend.setItem('fouye:v1', JSON.stringify({ version: 1, progress: { discoveredTerminals: 'nope' } }))
  assert.equal(new Progress({ storage: new Storage({ backend }), terminals: TERMINALS }).count, 0)
})

test('unlocked glossary terms come only from read terminals, sorted, with their source', () => {
  const p = new Progress({ storage: new Storage({ backend: memoryBackend() }), terminals: TERMINALS })
  assert.deepEqual(p.unlockedTerms(), [])
  p.discover('identity-mfa')
  p.discover('compute-lb')
  const terms = p.unlockedTerms()
  assert.deepEqual(terms.map((t) => t.term), ['Authentication', 'Authorization', 'Health check', 'Load balancer', 'MFA'])
  assert.equal(terms.find((t) => t.term === 'MFA').source, 'Authentication & MFA')
  p.reset()
  assert.equal(p.count, 0)
})

test('milestone flags persist and are validated', () => {
  const backend = memoryBackend()
  const p = new Progress({ storage: new Storage({ backend }), terminals: TERMINALS })
  assert.equal(p.setFlag('firstSteps:inspect'), true)
  assert.equal(p.setFlag('firstSteps:inspect'), false)
  const again = new Progress({ storage: new Storage({ backend }), terminals: TERMINALS })
  assert.equal(again.hasFlag('firstSteps:inspect'), true)
  backend.setItem('fouye:v1', JSON.stringify({ version: 1, progress: { flags: [1, 'ok', null] } }))
  assert.deepEqual([...new Progress({ storage: new Storage({ backend }), terminals: TERMINALS }).flags], ['ok'])
})
