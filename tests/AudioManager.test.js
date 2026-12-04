import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FakeAudioContext, fakeDocument } from './helpers/fakeAudio.js'
import { AudioManager } from '../src/audio/AudioManager.js'
import { Voices, envelope } from '../src/audio/voices.js'
import { SFX } from '../src/audio/sfx.js'
import { Settings, AUDIO_KEYS, SETTINGS_SCHEMA } from '../src/core/Settings.js'
import { Storage } from '../src/utils/storage.js'
import { EventBus } from '../src/core/EventBus.js'
import { config } from '../src/config.js'

const tick = () => new Promise((resolve) => setImmediate(resolve))

function memoryBackend () {
  const data = {}
  return { data, getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v) }, removeItem: (k) => { delete data[k] } }
}

/** A manager wired to fakes; `press('mute')` makes the next update see the action. */
function setup ({ backend = memoryBackend(), enabled = true, createContext } = {}) {
  const events = new EventBus()
  const settings = new Settings({ storage: new Storage({ backend }), events })
  const doc = fakeDocument()
  const pressed = new Set()
  const input = { wasActionPressed: (a) => pressed.delete(a) }
  const contexts = []
  const audio = new AudioManager({
    events, input, settings, config: config.audio, doc, enabled,
    createContext: createContext ?? (() => { const c = new FakeAudioContext(); contexts.push(c); return c }),
    getListener: (o) => Object.assign(o, { x: 1, y: 1.6, z: 2, fx: 0, fz: -1 })
  })
  return { audio, events, settings, doc, contexts, backend, press: (a) => pressed.add(a) }
}

const lastTarget = (param) => param.events.filter((e) => e.type === 'target').at(-1)?.value

test('audio: no context before a gesture; the first gesture creates exactly one', async () => {
  const { audio, doc, contexts } = setup()
  assert.equal(contexts.length, 0, 'autoplay protection: nothing is created at load')
  assert.equal(audio.play('confirm'), false, 'sounds before unlock are ignored, not queued')
  doc.fire('pointerdown')
  await tick()
  doc.fire('keydown')
  doc.fire('pointerdown')
  audio.unlock()
  await tick()
  assert.equal(contexts.length, 1)
  assert.equal(audio.stats().contexts, 1)
  assert.equal(audio.running, true)
  assert.equal(doc.count('pointerdown'), 0, 'gesture listeners are removed once running')
  assert.equal(doc.count('keydown'), 0)
})

test('audio: disabled (?noaudio) never creates a context or listens for gestures', () => {
  const { audio, doc, contexts } = setup({ enabled: false })
  assert.equal(doc.count('pointerdown'), 0)
  audio.unlock()
  assert.equal(contexts.length, 0)
  assert.equal(audio.play('confirm'), false)
})

test('audio: a browser without Web Audio disables sound without throwing', () => {
  const { audio, doc } = setup({ createContext: () => { throw new Error('no audio') } })
  doc.fire('pointerdown')
  assert.equal(audio.enabled, false)
  assert.equal(doc.count('pointerdown'), 0)
  assert.doesNotThrow(() => audio.update(0.016))
})

test('audio: bus gains follow the sliders (squared), ramped, and mute silences only the master', async () => {
  const { audio, settings, doc } = setup()
  doc.fire('pointerdown')
  await tick()
  const b = audio.buses
  assert.ok(Math.abs(lastTarget(b.master.gain) - 0.8 ** 2) < 1e-9)
  assert.ok(Math.abs(lastTarget(b.music.gain) - config.audio.mix.music * 0.6 ** 2) < 1e-9)
  settings.set('sfxVolume', 0.5)
  assert.ok(Math.abs(lastTarget(b.sfx.gain) - config.audio.mix.sfx * 0.25) < 1e-9)
  assert.ok(b.sfx.gain.events.some((e) => e.type === 'hold' || e.type === 'cancel'), 'ramps restart from the current value')
  settings.set('muted', true)
  assert.equal(lastTarget(b.master.gain), 0)
  assert.ok(lastTarget(b.sfx.gain) > 0, 'mute keeps the bus levels (unmute restores them)')
  assert.equal(b.master.gain.events.filter((e) => e.type === 'set').length, 0, 'no instant jumps: every change is a ramp')
})

test('audio: M toggles mute, persists it and confirms it visually', () => {
  const backend = memoryBackend()
  const { audio, events, press } = setup({ backend })
  const toasts = []
  events.on('hud:toast', (t) => toasts.push(t))
  press('mute')
  audio.update(0.016)
  assert.equal(audio.muted, true)
  assert.equal(toasts.at(-1).tag, 'sound')
  assert.match(toasts.at(-1).title, /off/i)
  const again = setup({ backend })
  assert.equal(again.audio.muted, true, 'mute survives a reload')
  press('mute')
  audio.update(0.016)
  assert.equal(audio.muted, false)
})

test('audio: restore audio defaults resets only the audio settings', () => {
  const { settings } = setup()
  settings.set('musicVolume', 0.1)
  settings.set('muted', true)
  settings.set('quality', 'low')
  settings.resetKeys(AUDIO_KEYS)
  for (const k of AUDIO_KEYS) assert.equal(settings.get(k), SETTINGS_SCHEMA[k].default)
  assert.equal(settings.get('quality'), 'low')
})

test('audio: pause ducks music and ambience; the main menu lowers ambience', async () => {
  const { audio, events, doc } = setup()
  doc.fire('pointerdown')
  await tick()
  events.emit('state:changed', { from: 'PLAYING', to: 'PLAYING' })
  const music = lastTarget(audio.buses.music.gain)
  const amb = lastTarget(audio.buses.ambience.gain)
  const sfx = lastTarget(audio.buses.sfx.gain)
  events.emit('state:changed', { from: 'PLAYING', to: 'PAUSED' })
  assert.ok(Math.abs(lastTarget(audio.buses.music.gain) - music * config.audio.duck.paused) < 1e-9)
  assert.ok(Math.abs(lastTarget(audio.buses.ambience.gain) - amb * config.audio.duck.paused) < 1e-9)
  assert.equal(lastTarget(audio.buses.sfx.gain), sfx, 'menu clicks stay audible while paused')
  events.emit('state:changed', { from: 'PAUSED', to: 'MENU' })
  assert.ok(Math.abs(lastTarget(audio.buses.ambience.gain) - amb * config.audio.duck.menuAmbience) < 1e-9)
})

test('audio: a hidden tab suspends the context and a visible one resumes it', async () => {
  const { audio, doc } = setup()
  doc.fire('pointerdown')
  await tick()
  doc.hidden = true
  doc.fire('visibilitychange')
  await tick()
  assert.equal(audio.ac.state, 'suspended')
  doc.hidden = false
  doc.fire('visibilitychange')
  await tick()
  assert.equal(audio.ac.state, 'running')
})

test('audio: the listener follows the player at a throttled rate', async () => {
  const { audio, doc } = setup()
  doc.fire('pointerdown')
  await tick()
  for (let i = 0; i < 60; i++) audio.update(1 / 60)
  const n = audio.ac.listener.positionX.events.length
  assert.ok(n >= 9 && n <= 11, `about ${config.audio.listenerHz} updates per second (got ${n})`)
  assert.equal(audio.ac.listener.positionZ.events.at(-1).value, 2)
})

test('audio: modules start once (when the context exists), get modes, and are disposed', async () => {
  const { audio, events, doc } = setup()
  const calls = { start: 0, mode: [], dispose: 0 }
  audio.use({ name: 'probe', start: () => calls.start++, setMode: (m) => calls.mode.push(m), dispose: () => calls.dispose++ })
  assert.equal(calls.start, 0, 'not before unlock')
  doc.fire('pointerdown')
  await tick()
  audio.unlock()
  events.emit('state:changed', { from: 'MENU', to: 'PLAYING' })
  assert.equal(calls.start, 1)
  assert.deepEqual(calls.mode, ['BOOT', 'PLAYING'])
  audio.dispose()
  assert.equal(calls.dispose, 1)
  assert.equal(audio.ac, null)
  events.emit('settings:changed', { key: 'muted' })
  assert.doesNotThrow(() => audio.update(0.016))
})

// ---------------- voices ----------------

const voicesOn = (ac, recipes) => new Voices({ ac, out: ac.createGain(), config: config.audio, recipes })

test('voices: every recipe schedules envelopes that start and end at zero (no clicks)', () => {
  const ac = new FakeAudioContext()
  ac.state = 'running'
  const voices = voicesOn(ac)
  for (const name of Object.keys(SFX)) {
    const before = ac.nodes.length
    assert.equal(voices.play(name), true, name)
    const gains = ac.nodes.slice(before).filter((n) => n.kind === 'gain' && n.gain.events.length)
    assert.ok(gains.length > 0, `${name} has enveloped partials`)
    for (const g of gains) {
      const ev = g.gain.events
      assert.equal(ev[0].type, 'set'); assert.equal(ev[0].value, 0, `${name} starts at 0`)
      assert.equal(ev.at(-1).value, 0, `${name} ends at 0`)
      const peak = Math.max(...ev.map((e) => e.value))
      assert.ok(peak <= 0.7, `${name} partial peak ${peak} is moderate`)
    }
    voices.dispose()
  }
})

test('voices: a finished voice disconnects every node (no leaks)', () => {
  const ac = new FakeAudioContext()
  const out = ac.createGain()
  const voices = new Voices({ ac, out, config: config.audio })
  for (let i = 0; i < 5; i++) voices.play('missionSuccess')
  voices.play('confirm', { at: { x: 4, z: 2 } })
  assert.ok(ac.liveNodes > 10)
  ac.advance(5)
  assert.equal(voices.active.size, 0)
  assert.equal(ac.nodes.filter((n) => n !== out && n.kind !== 'destination' && n.outputs.size).length, 0)
})

test('voices: the voice limit steals lower-priority sounds (faded) and skips equal ones', () => {
  const ac = new FakeAudioContext()
  const voices = voicesOn(ac)
  for (let i = 0; i < config.audio.maxVoices; i++) voices.play('packetAllow')
  assert.equal(voices.active.size, config.audio.maxVoices)
  assert.equal(voices.play('packetAllow'), false, 'a full pool of equals: the new detail sound is dropped')
  assert.equal(voices.stats().skipped, 1)
  assert.equal(voices.play('missionFail'), true, 'important results always get through')
  assert.equal(voices.active.size, config.audio.maxVoices)
  const faded = ac.nodes.filter((n) => n.kind === 'gain' && n.gain.events.some((e) => e.type === 'target' && e.value === 0))
  assert.equal(faded.length, 1, 'the stolen voice fades instead of stopping hard')
})

test('voices: positional sounds use a linear-distance panner (silent beyond maxDistance)', () => {
  const ac = new FakeAudioContext()
  const voices = voicesOn(ac)
  voices.play('powerOn', { at: { x: -36, z: 1 } })
  const p = ac.nodes.find((n) => n.kind === 'panner')
  assert.equal(p.distanceModel, 'linear')
  assert.equal(p.maxDistance, config.audio.positional.maxDistance)
  assert.equal(p.positionX.value, -36)
})

test('voices: unknown names and empty recipes play nothing', () => {
  const ac = new FakeAudioContext()
  const voices = voicesOn(ac, { empty: { build: () => {} } })
  assert.equal(voices.play('nope'), false)
  assert.equal(voices.play('empty'), false)
  assert.equal(voices.active.size, 0)
})

test('envelope: linear attack, exponential decay to a floor, then exactly zero', () => {
  const ac = new FakeAudioContext()
  const g = ac.createGain()
  const end = envelope(g.gain, 1, 0.01, 0.2, 0.3)
  assert.deepEqual(g.gain.events.map((e) => e.type), ['set', 'linear', 'exp', 'set'])
  assert.ok(end > 1.21)
})

test('audio: a key that is not a user activation (Shift, Esc) does not create a context', async () => {
  const activation = { isActive: false }
  const events = new EventBus()
  const settings = new Settings({ storage: new Storage({ backend: memoryBackend() }), events })
  const doc = fakeDocument()
  let made = 0
  const audio = new AudioManager({ events, input: { wasActionPressed: () => false }, settings, config: config.audio, doc, activation, createContext: () => { made++; return new FakeAudioContext() } })
  doc.fire('keydown')
  assert.equal(made, 0)
  assert.equal(doc.count('keydown'), 1, 'still waiting for a real gesture')
  activation.isActive = true
  doc.fire('keydown')
  await tick()
  assert.equal(made, 1)
  assert.equal(audio.running, true)
})

test('audio: positional sounds out of earshot are not even scheduled', async () => {
  const { audio, doc } = setup()
  doc.fire('pointerdown')
  await tick()
  audio.update(0.2) // listener at (1, 2)
  assert.equal(audio.play('packetAllow', { at: { x: 200, z: 0 } }), false)
  assert.equal(audio.stats().culled, 1)
  assert.equal(audio.play('packetAllow', { at: { x: 5, z: 2 } }), true)
})
