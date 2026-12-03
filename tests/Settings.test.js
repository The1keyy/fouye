import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Storage, SAVE_KEY } from '../src/utils/storage.js'
import { Settings, SETTINGS_SCHEMA, QUALITY_PRESETS, validate } from '../src/core/Settings.js'
import { EventBus } from '../src/core/EventBus.js'

/** In-memory localStorage stand-in. */
function memoryBackend (initial = {}) {
  const data = { ...initial }
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v) }, removeItem: (k) => { delete data[k] } }
}

test('storage: write merges sections and read returns them', () => {
  const backend = memoryBackend()
  const s = new Storage({ backend })
  s.write('settings', { a: 1 })
  s.write('progress', { stars: [3] })
  assert.deepEqual(s.read(), { version: 1, settings: { a: 1 }, progress: { stars: [3] } })
})

test('storage never throws: corrupted JSON, wrong version, unavailable or failing backend', () => {
  assert.deepEqual(new Storage({ backend: memoryBackend({ [SAVE_KEY]: '{oops' }) }).read(), {})
  assert.deepEqual(new Storage({ backend: memoryBackend({ [SAVE_KEY]: '{"version":99,"settings":{}}' }) }).read(), {})
  const none = new Storage({ backend: null })
  assert.deepEqual(none.read(), {})
  assert.equal(none.write('settings', {}), false)
  const broken = { getItem () { throw new Error('denied') }, setItem () { throw new Error('quota') }, removeItem () {} }
  assert.deepEqual(new Storage({ backend: broken }).read(), {})
  assert.equal(new Storage({ backend: broken }).write('settings', {}), false)
})

test('settings: defaults when nothing is stored', () => {
  const st = new Settings({ storage: new Storage({ backend: memoryBackend() }) })
  for (const [k, s] of Object.entries(SETTINGS_SCHEMA)) assert.equal(st.get(k), s.default, k)
})

test('settings survive a "reload" (new Settings on the same storage)', () => {
  const backend = memoryBackend()
  const a = new Settings({ storage: new Storage({ backend }) })
  a.set('quality', 'low')
  a.set('invertY', true)
  a.set('mouseSensitivity', 0.003)
  const b = new Settings({ storage: new Storage({ backend }) })
  assert.equal(b.get('quality'), 'low')
  assert.equal(b.get('invertY'), true)
  assert.equal(b.get('mouseSensitivity'), 0.003)
  assert.equal(b.preset, QUALITY_PRESETS.low)
})

test('validation clamps numbers, rejects bad types, ignores unknown keys in saves', () => {
  assert.equal(validate('mouseSensitivity', 99), SETTINGS_SCHEMA.mouseSensitivity.max)
  assert.equal(validate('mouseSensitivity', 'abc'), SETTINGS_SCHEMA.mouseSensitivity.default)
  assert.equal(validate('quality', 'ultra'), 'high')
  assert.equal(validate('mouseLook', 'yes'), true)
  const backend = memoryBackend({ [SAVE_KEY]: JSON.stringify({ version: 1, settings: { quality: 'ultra', hacked: 1, cameraTurnSpeed: -5 } }) })
  const st = new Settings({ storage: new Storage({ backend }) })
  assert.equal(st.get('quality'), 'high')
  assert.equal(st.get('cameraTurnSpeed'), SETTINGS_SCHEMA.cameraTurnSpeed.min)
  assert.equal(st.values.hacked, undefined)
  assert.throws(() => st.set('hacked', 1), /unknown setting/)
})

test('changes emit settings:changed; reset restores defaults', () => {
  const events = new EventBus()
  const seen = []
  events.on('settings:changed', (e) => seen.push(e.key))
  const st = new Settings({ storage: new Storage({ backend: memoryBackend() }), events })
  st.set('quality', 'medium')
  st.reset()
  assert.deepEqual(seen, ['quality', '*'])
  assert.equal(st.get('quality'), 'high')
})

test('navigation help (Phase 11C): defaults to Full, accepts the three levels, rejects anything else', () => {
  const backend = memoryBackend()
  const st = new Settings({ storage: new Storage({ backend }) })
  assert.equal(st.get('navAssist'), 'full')
  for (const level of ['minimal', 'off', 'full']) assert.equal(st.set('navAssist', level), level)
  assert.equal(validate('navAssist', 'everything'), 'full')
  st.set('navAssist', 'minimal')
  assert.equal(new Settings({ storage: new Storage({ backend }) }).get('navAssist'), 'minimal', 'persisted')
})

test('resetKeys restores only the listed settings (Reset camera settings, Phase 11D)', () => {
  const backend = memoryBackend()
  const events = new EventBus()
  const seen = []
  events.on('settings:changed', (e) => seen.push(e.key))
  const st = new Settings({ storage: new Storage({ backend }), events })
  st.set('cameraDistance', 12)
  st.set('cameraView', 'wide')
  st.set('quality', 'low')
  st.resetKeys(['cameraDistance', 'cameraView'])
  assert.equal(st.get('cameraDistance'), 5.5)
  assert.equal(st.get('cameraView'), 'standard')
  assert.equal(st.get('quality'), 'low', 'other settings untouched')
  assert.equal(new Settings({ storage: new Storage({ backend }) }).get('cameraDistance'), 5.5, 'persisted')
  assert.equal(seen.at(-1), '*')
})

test('accessibility settings (11F.5): defaults, validation and persistence', () => {
  const backend = new Map()
  const storage = new Storage({ backend: { getItem: (k) => backend.get(k) ?? null, setItem: (k, v) => backend.set(k, v), removeItem: (k) => backend.delete(k) } })
  const s = new Settings({ storage })
  assert.equal(s.get('textSize'), '100')
  assert.equal(s.get('highContrast'), false)
  assert.equal(s.get('colorVision'), 'standard')
  assert.equal(s.get('hudOpacity'), 1)
  assert.equal(s.get('showHelpStrip'), true)
  assert.equal(s.set('textSize', '150'), '150')
  assert.equal(s.set('textSize', '300'), '100', 'unknown size falls back to the default')
  assert.equal(s.set('hudOpacity', 0.1), 0.5, 'opacity is clamped so the HUD never disappears')
  s.set('highContrast', true)
  s.set('colorVision', 'safe')
  s.set('textSize', '125')
  const again = new Settings({ storage }) // a reload
  assert.equal(again.get('highContrast'), true)
  assert.equal(again.get('colorVision'), 'safe')
  assert.equal(again.get('textSize'), '125')
  again.reset()
  assert.equal(again.get('colorVision'), 'standard')
})
