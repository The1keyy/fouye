import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FakeAudioContext } from './helpers/fakeAudio.js'
import { Voices } from '../src/audio/voices.js'
import { SFX } from '../src/audio/sfx.js'
import { config } from '../src/config.js'

/** The Phase 12.2 / 12.6 sound inventory (the brief's list → recipe names). */
export const INVENTORY = {
  ui: ['uiMove', 'uiSelect', 'uiOpen', 'uiClose', 'confirm', 'warning', 'error', 'objective', 'notify'],
  infrastructure: ['powerOn', 'powerOff', 'interact', 'inspect', 'requestSend', 'requestOk', 'requestFail', 'connect', 'serverFail'],
  security: ['ruleApplied', 'packetAllow', 'packetBlock', 'securityWarn', 'accessGranted', 'accessDenied', 'doorOpen', 'doorClose', 'breach', 'pendantSecure', 'pendantThreat'],
  challenge: ['missionIntro', 'objectiveDone', 'waveStart', 'missionSuccess', 'missionFail', 'star', 'unlock'],
  navigation: ['arrive', 'discover'],
  movement: ['step', 'stepRun', 'jump', 'land', 'paw', 'bark', 'barkHappy', 'pant']
}

/** Plays one recipe on a fake context and returns what it scheduled. */
function schedule (name) {
  const ac = new FakeAudioContext()
  const voices = new Voices({ ac, out: ac.createGain(), config: config.audio })
  voices.play(name)
  const sources = ac.sources
  const end = Math.max(...sources.map((s) => s.stopTime))
  const gains = ac.nodes.filter((n) => n.kind === 'gain' && n.gain.events.length)
  return { sources, end, gains, voices }
}

test('sfx: every sound in the brief has a recipe', () => {
  for (const [group, names] of Object.entries(INVENTORY)) {
    for (const n of names) assert.ok(SFX[n], `${group}: ${n}`)
  }
})

test('sfx: sounds are short, and frequent ones are the shortest', () => {
  const frequent = ['uiMove', 'packetAllow', 'packetBlock', 'step', 'stepRun', 'paw', 'pant']
  for (const name of Object.keys(SFX)) {
    const { end } = schedule(name)
    assert.ok(end < 1.6, `${name} lasts ${end.toFixed(2)} s`)
    if (frequent.includes(name)) assert.ok(end < 0.3, `${name} (frequent) lasts ${end.toFixed(2)} s`)
  }
})

test('sfx: frequent detail sounds are low priority so results are never dropped for them', () => {
  for (const n of ['uiMove', 'packetAllow', 'packetBlock', 'step', 'stepRun', 'paw', 'pant']) assert.equal(SFX[n].priority, 1, n)
  for (const n of ['error', 'missionSuccess', 'missionFail', 'breach', 'serverFail', 'star', 'unlock']) assert.equal(SFX[n].priority, 3, n)
})

test('sfx: opposite outcomes sound different (grant vs deny, allow vs block, success vs failure)', () => {
  const sig = (name) => {
    const { sources } = schedule(name)
    return sources.map((s) => `${s.kind}:${s.type ?? ''}:${Math.round(s.frequency?.events[0]?.value ?? 0)}`).join('|')
  }
  for (const [a, b] of [['accessGranted', 'accessDenied'], ['packetAllow', 'packetBlock'], ['missionSuccess', 'missionFail'], ['requestOk', 'requestFail'], ['powerOn', 'powerOff'], ['pendantSecure', 'pendantThreat'], ['doorOpen', 'doorClose']]) {
    assert.notEqual(sig(a), sig(b), `${a} vs ${b}`)
  }
})

test('sfx: no partial is scheduled before its voice starts and every source stops', () => {
  for (const name of Object.keys(SFX)) {
    const { sources } = schedule(name)
    for (const s of sources) {
      assert.ok(s.startTime >= 0.01 - 1e-9, `${name} starts after the lookahead`)
      assert.ok(s.stopTime > s.startTime, `${name} stops`)
    }
  }
})
