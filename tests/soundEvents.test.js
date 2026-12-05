import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { SoundEvents } from '../src/audio/soundEvents.js'
import { EventBus } from '../src/core/EventBus.js'
import { config } from '../src/config.js'

/** A fake AudioManager: records every play (name + options) on its own clock. */
function setup (locate = {}) {
  const events = new EventBus()
  const log = []
  const audio = { ac: { currentTime: 0 }, play: (name, opts = {}) => { log.push({ name, ...opts }); voices.lastPlayed = audio.ac.currentTime; return true }, music: { mood: null, setMood (m) { this.mood = m } } }
  const voices = { lastPlayed: -Infinity }
  const se = new SoundEvents({ events, locate })
  se.start({ voices, audio, config: config.audio })
  const step = (s) => { audio.ac.currentTime += s; se.update(s) }
  return { events, log, se, step, audio, names: () => log.map((l) => l.name) }
}

test('events: one interface sound per frame, the most meaningful wins', () => {
  const { events, step, names } = setup()
  events.emit('ui:activate', { kind: 'button' })
  events.emit('panel:close', { id: 'pause' })
  events.emit('ui:navigate', {})
  step(1 / 60)
  assert.deepEqual(names(), ['uiClose'])
  step(0.1)
  events.emit('ui:navigate', {})
  step(1 / 60)
  assert.deepEqual(names(), ['uiClose', 'uiMove'])
})

test('events: toasts get a generic sound only when nothing specific just played', () => {
  const { events, step, names } = setup()
  events.emit('challenge:objective', { completed: 'a' })
  events.emit('hud:toast', { kind: 'success', title: 'Objective done' })
  step(1 / 60)
  assert.deepEqual(names(), ['objectiveDone'], 'the specific sound covers the toast')
  step(1)
  events.emit('hud:toast', { kind: 'danger', title: 'x' })
  events.emit('hud:toast', { kind: 'info', title: 'y' })
  step(1 / 60)
  assert.equal(names().at(-1), 'error', 'the most severe of the frame')
  step(1)
  events.emit('hud:toast', { kind: 'info', title: 'z', routine: true })
  events.emit('hud:toast', { kind: 'info', title: 'Sound on', tag: 'sound' })
  step(1 / 60)
  assert.equal(names().length, 2, 'routine toasts and the mute toast are silent')
})

test('events: packet ticks are rate-limited and positional at the gate', () => {
  const gate = { x: 28, z: 0 }
  const { events, step, log } = setup({ gate: () => gate })
  for (let i = 0; i < 100; i++) { // a busy wave: 100 verdicts in 2 s
    events.emit('firewall:verdict', { allowed: i % 3 !== 0 })
    step(0.02)
  }
  const ticks = log.filter((l) => l.name.startsWith('packet'))
  assert.ok(ticks.length <= 2 * (2 / config.audio.events.packetGap) + 2, `${ticks.length} ticks`)
  assert.ok(ticks.some((t) => t.name === 'packetBlock') && ticks.some((t) => t.name === 'packetAllow'))
  assert.ok(ticks.every((t) => t.at === gate))
})

test('events: with a security console open, packets are heard quietly from anywhere', () => {
  const { events, step, log } = setup({ gate: () => ({ x: 28, z: 0 }) })
  events.emit('panel:open', { id: 'security-console' })
  step(0.5)
  events.emit('firewall:verdict', { allowed: false })
  const t = log.find((l) => l.name === 'packetBlock')
  assert.equal(t.at, undefined)
  assert.ok(t.gain < config.audio.events.packetGain)
})

test('events: the latest IAM decision is the one heard (rapid grant → deny → grant → deny)', () => {
  const { events, step, log } = setup({ door: (id) => ({ x: id.length, z: -40 }) })
  events.emit('iam:accessGranted', { doorId: 'vault0' })
  step(0.05)
  events.emit('iam:accessDenied', { doorId: 'vault0' })
  events.emit('iam:accessGranted', { doorId: 'vault0' })
  events.emit('iam:accessDenied', { doorId: 'vault0' })
  for (let i = 0; i < 30; i++) step(1 / 60)
  const decisions = log.filter((l) => l.name.startsWith('access')).map((l) => l.name)
  assert.deepEqual(decisions, ['accessGranted', 'accessDenied'], 'first now, then only the latest')
  // Like VaultDoorFX: the door never got to close between those decisions, so it opens once and closes once
  // (the final denial closes it at once, not after the open time).
  assert.deepEqual(log.filter((l) => l.name.startsWith('door')).map((l) => l.name), ['doorOpen', 'doorClose'])
})

test('events: a granted door closes after the open time', () => {
  const { events, step, names } = setup({ door: () => ({ x: 0, z: -40 }) })
  events.emit('iam:accessGranted', { doorId: 'vault1' })
  for (let i = 0; i < 60; i++) step(1 / 60)
  assert.ok(!names().includes('doorClose'))
  for (let i = 0; i < 60; i++) step(1 / 60)
  assert.deepEqual(names().filter((n) => n.startsWith('door')), ['doorOpen', 'doorClose'])
})

test('events: infrastructure — quiet setup is silent, failures are news, on/off at the component', () => {
  const at = { x: -36, z: 1 }
  const { events, step, log } = setup({ infra: () => at })
  events.emit('infra:stateChanged', { id: 'web1', from: 'online', to: 'offline', quiet: true })
  assert.equal(log.length, 0)
  events.emit('infra:stateChanged', { id: 'web1', from: 'online', to: 'offline' })
  step(0.5)
  events.emit('infra:stateChanged', { id: 'web1', from: 'offline', to: 'online' })
  step(0.5)
  events.emit('infra:stateChanged', { id: 'database', from: 'offline', to: 'online' })
  step(0.5)
  events.emit('infra:stateChanged', { id: 'web2', from: 'online', to: 'failed' })
  assert.deepEqual(log.map((l) => l.name), ['powerOff', 'powerOn', 'connect', 'serverFail'])
  assert.equal(log[0].at, at)
  assert.equal(log[3].at, undefined, 'a failure is heard from anywhere')
})

test('events: mission results — success, rising stars, unlock; failure has no stars; moods follow', () => {
  const { events, log, audio } = setup()
  events.emit('challenge:started', { level: 1 })
  assert.equal(audio.music.mood, 'focus')
  events.emit('challenge:finished', { success: true, stars: 3 })
  events.emit('challenge:unlocked', { level: 2 })
  assert.equal(log.filter((l) => l.name === 'star').length, 0, 'stars wait for the results screen (13.4)')
  events.emit('challenge:results', { level: 1, success: true, stars: 3 })
  const stars = log.filter((l) => l.name === 'star')
  assert.equal(stars.length, 3)
  assert.ok(stars[0].delay < stars[1].delay && stars[1].pitch > stars[0].pitch)
  assert.ok(log.find((l) => l.name === 'unlock').delay > stars[2].delay)
  events.emit('challenge:ended', { level: 1 })
  assert.equal(audio.music.mood, 'play')
  log.length = 0
  events.emit('challenge:finished', { success: false, stars: 0 })
  events.emit('challenge:results', { level: 1, success: false, stars: 0 })
  assert.deepEqual(log.map((l) => l.name), ['missionFail'])
})

test('events: cooldowns stop repeats (arrivals, pendant changes, rule edits)', () => {
  const { events, step, names, se } = setup()
  for (let i = 0; i < 5; i++) { events.emit('nav:arrived', {}); events.emit('security:indicator', { state: 'threat' }); events.emit('firewall:rulesChanged', { byPlayer: true }); step(0.05) }
  assert.equal(names().filter((n) => n === 'arrive').length, 1)
  assert.equal(names().filter((n) => n === 'pendantThreat').length, 1)
  assert.ok(names().filter((n) => n === 'ruleApplied').length <= 2)
  assert.ok(se.stats().dropped > 0)
  events.emit('firewall:rulesChanged', { byPlayer: false })
  step(1)
  assert.ok(names().filter((n) => n === 'ruleApplied').length <= 2, 'a mission loading rules is silent')
})

test('events: dispose unsubscribes everything', () => {
  const { events, log, se } = setup()
  se.dispose()
  events.emit('nav:arrived', {})
  events.emit('challenge:finished', { success: true, stars: 3 })
  assert.equal(log.length, 0)
})

test('architecture: no system imports audio code (only Game.js wires it)', () => {
  const files = []
  const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js')) files.push(p) } }
  walk('src')
  const offenders = files.filter((f) => !f.startsWith(join('src', 'audio')) && f !== join('src', 'Game.js') && /from '.*\/audio\//.test(readFileSync(f, 'utf8')))
  assert.deepEqual(offenders, [])
})
