import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FakeAudioContext, fakeDocument } from './helpers/fakeAudio.js'
import { AudioManager } from '../src/audio/AudioManager.js'
import { Music } from '../src/audio/music.js'
import { Ambience } from '../src/audio/ambience.js'
import { Settings } from '../src/core/Settings.js'
import { Storage } from '../src/utils/storage.js'
import { EventBus } from '../src/core/EventBus.js'
import { config } from '../src/config.js'

const tick = () => new Promise((resolve) => setImmediate(resolve))
const mem = () => { const d = {}; return { getItem: (k) => d[k] ?? null, setItem: (k, v) => { d[k] = String(v) }, removeItem: (k) => { delete d[k] } } }

async function running (pos = { x: 0, z: 0 }) {
  const events = new EventBus()
  const settings = new Settings({ storage: new Storage({ backend: mem() }), events })
  const doc = fakeDocument()
  const audio = new AudioManager({
    events, input: { wasActionPressed: () => false }, settings, config: config.audio, doc,
    createContext: () => new FakeAudioContext(),
    getListener: (o) => Object.assign(o, { x: pos.x, y: 1.6, z: pos.z, fx: 0, fz: -1 })
  })
  const music = audio.use(new Music())
  const ambience = audio.use(new Ambience())
  doc.fire('pointerdown')
  await tick()
  return { audio, events, music, ambience, pos, ac: audio.ac }
}

/** Running loop sources (oscillators and looping noise) that are not one-shots. */
const loops = (ac) => ac.sources.filter((s) => s.stopTime === null).length

test('music + ambience: built once; state changes and restarts never add loops', async () => {
  const { audio, events, music, ambience, ac } = await running()
  const before = loops(ac)
  assert.ok(before > 10)
  for (let i = 0; i < 20; i++) {
    for (const to of ['MENU', 'FREE_ROAM', 'PAUSED', 'FREE_ROAM']) events.emit('state:changed', { to })
    events.emit('challenge:started', {})
    audio.unlock()
    music.start({ ac, buses: audio.buses, config: config.audio })
    ambience.start({ ac, buses: audio.buses, voices: audio.voices, config: config.audio, audio })
  }
  assert.equal(loops(ac), before)
  assert.equal(music.stats().starts, 1)
  assert.equal(ambience.stats().starts, 1)
  assert.equal(audio.stats().contexts, 1)
})

test('music: chords glide (no retrigger) and plucks stay few; moods follow the state', async () => {
  const { audio, events, music, ac } = await running()
  assert.equal(music.mood, 'menu')
  const oscs = music.stats().oscillators
  for (let i = 0; i < 60 * 30; i++) { audio.update(1 / 60); ac.advance(1 / 60) }
  assert.equal(music.chord, 3, 'three chord changes in 30 s (one every chordTime = 9 s)')
  assert.equal(music.stats().oscillators, oscs, 'no new pad oscillators')
  assert.ok(music.notes[0][0].frequency.events.some((e) => e.type === 'target'), 'notes glide')
  assert.ok(music.stats().plucks <= 3)
  events.emit('state:changed', { to: 'FREE_ROAM' })
  assert.equal(music.mood, 'play')
  music.setMood('focus')
  events.emit('state:changed', { to: 'PAUSED' })
  events.emit('state:changed', { to: 'FREE_ROAM' })
  assert.equal(music.mood, 'focus', 'pausing a mission keeps its mood')
  events.emit('state:changed', { to: 'MENU' })
  assert.equal(music.mood, 'menu')
})

test('ambience: only nearby districts are connected; far ones fade and disconnect', async () => {
  const { audio, ambience, pos, ac } = await running({ x: 0, z: 0 })
  audio.update(0.2)
  assert.deepEqual(ambience.stats().audible, ['hub'])
  pos.x = -36; pos.z = 0
  for (let i = 0; i < 30; i++) { audio.update(0.1); ac.advance(0.1) }
  assert.deepEqual(ambience.stats().audible, ['compute'])
  const hub = ambience.beds.find((b) => b.id === 'hub')
  assert.equal(hub.panner.outputs.size, 0, 'the hub bed is disconnected once faded')
  for (const b of ambience.beds) assert.equal(b.panner.distanceModel, 'linear')
  pos.x = 44; pos.z = 33
  for (let i = 0; i < 30; i++) { audio.update(0.1); ac.advance(0.1) }
  assert.deepEqual(ambience.stats().audible, ['harborwalk'])
})

test('ambience: at most two beds overlap anywhere on the walkable campus', () => {
  const beds = Object.values(config.audio.beds)
  let worst = 0
  for (let x = -60; x <= 60; x += 2) {
    for (let z = -60; z <= 60; z += 2) {
      worst = Math.max(worst, beds.filter((b) => Math.hypot(x - b.at[0], z - b.at[1]) < b.reach).length)
    }
  }
  assert.ok(worst <= 2, `worst overlap ${worst}`)
})

test('music + ambience: dispose stops every loop and disconnects everything', async () => {
  const { audio, ac } = await running()
  audio.update(0.1)
  audio.dispose()
  assert.equal(ac.sources.filter((s) => s.stopTime === null).length, 0)
  assert.equal(ac.state, 'closed')
})
