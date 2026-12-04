import { test } from 'node:test'
import assert from 'node:assert/strict'
import { config } from '../src/config.js'
import { LEVELS } from '../src/content/challenges.js'
import { overPrivileged, POLICIES, PRINCIPALS, LEAST_PRIVILEGE } from '../src/content/iam.js'
import { TRAFFIC_TYPES } from '../src/content/firewall.js'
import { CloudInfrastructure, WEB_SERVERS } from '../src/simulation/infrastructure/CloudInfrastructure.js'
import { FirewallEngine } from '../src/simulation/firewall/FirewallEngine.js'
import { AttackScheduler, waveSchedule } from '../src/simulation/firewall/attackPatterns.js'
import { evaluate, IAMEngine } from '../src/simulation/iam/IAMEngine.js'
import { AccessRoutine } from '../src/simulation/iam/accessRoutine.js'
import { BringItOnline, L1_START } from '../src/simulation/challenges/BringItOnline.js'
import { HoldTheLine } from '../src/simulation/challenges/HoldTheLine.js'
import { LeastPrivilege, L3_START } from '../src/simulation/challenges/LeastPrivilege.js'
import { bestResult, scoreBringItOnline, scoreHoldTheLine, scoreLeastPrivilege } from '../src/simulation/challenges/scoring.js'

const C = config.challenges
const log = () => { const events = []; return { events, emit: (type, payload) => events.push({ type, ...payload }) } }
const finished = (events) => events.find((e) => e.type === 'challenge:finished')

// ---------------- scoring (10.2) ----------------

test('scoring: stars are cumulative criteria; completion is the first star', () => {
  const l = LEVELS[0].stars
  assert.equal(scoreBringItOnline({ servicePct: 85, databasePrivate: false }, C.bringItOnline, l).stars, 1)
  assert.equal(scoreBringItOnline({ servicePct: 95, databasePrivate: false }, C.bringItOnline, l).stars, 2)
  assert.equal(scoreBringItOnline({ servicePct: 85, databasePrivate: true }, C.bringItOnline, l).stars, 2)
  const three = scoreBringItOnline({ servicePct: 99, databasePrivate: true }, C.bringItOnline, l)
  assert.equal(three.stars, 3)
  assert.deepEqual(three.criteria.map((c) => c.label), l)
  assert.equal(scoreHoldTheLine({ lastLegitPct: 100, lastBlockedPct: 100, rules: 3 }, C.holdTheLine, []).stars, 3)
  assert.equal(scoreHoldTheLine({ lastLegitPct: 100, lastBlockedPct: 100, rules: 6 }, C.holdTheLine, []).stars, 2)
  assert.equal(scoreHoldTheLine({ lastLegitPct: 90, lastBlockedPct: 100, rules: 2 }, C.holdTheLine, []).stars, 1, 'a lean rule set only counts when the last wave was perfect')
  assert.equal(scoreLeastPrivilege({ fullAccess: 0, overPrivileged: 0 }, {}, []).stars, 3)
  assert.equal(scoreLeastPrivilege({ fullAccess: 1, overPrivileged: 1 }, {}, []).stars, 1)
})

test('scoring: the saved best keeps the most stars and never undoes a completion', () => {
  let b = bestResult(null, { success: false, stars: 0 })
  assert.deepEqual(b, { stars: 0, completed: false })
  b = bestResult(b, { success: true, stars: 2 })
  b = bestResult(b, { success: true, stars: 1 })
  b = bestResult(b, { success: false, stars: 0 })
  assert.deepEqual(b, { stars: 2, completed: true })
})

// ---------------- Level 1 ----------------

function level1 () {
  const infra = new CloudInfrastructure()
  const { events, emit } = log()
  const labels = {}
  let handler = null
  let asked = 0
  const m = new BringItOnline({
    def: LEVELS[0], config: C.bringItOnline, emit,
    services: { infra, setUseHandler: (f) => { handler = f }, setInteractLabel: (id, l) => { labels[id] = l }, askDatabaseAccess: () => asked++ }
  })
  const step = (s, dt = 0.05) => { for (let t = 0; t < s; t += dt) { infra.update(dt); m.update(dt) } }
  return { infra, m, events, labels, step, use: (id) => handler?.(id), asked: () => asked }
}

test('Level 1: starts broken, and objectives only complete in order', () => {
  const { infra, m, step } = level1()
  m.start()
  for (const [id, s] of Object.entries(L1_START)) assert.equal(infra.status(id), s)
  infra.setStatus('loadBalancer', 'online') // switched on before inspecting it
  step(0.2)
  assert.equal(m.objective.id, 'inspectLb', 'switching on first does not skip the inspection')
  m.handle('interact:inspect', { kind: 'resource', id: 'loadBalancer' })
  step(0.2)
  assert.equal(m.objective.id, 'servers', 'the inspection completes, then the already-online load balancer counts')
})

test('Level 1: E at the database asks for network access; the choice decides the third star', () => {
  const { infra, m, labels, use, asked } = level1()
  m.start()
  assert.equal(labels.database, 'Power on')
  assert.equal(use('database'), true)
  assert.equal(use('web2'), false, 'other machines keep their normal E')
  assert.equal(asked(), 1)
  m.chooseDatabaseAccess('public')
  assert.equal(infra.status('database'), 'online')
  assert.equal(labels.database, 'Network access')
  m.chooseDatabaseAccess('private')
  assert.equal(m.dbAccess, 'private')
})

function playLevel1 ({ servers = 3, fixAfter = 5, access = 'private' } = {}) {
  const L = level1()
  const { infra, m, step } = L
  m.start()
  m.handle('interact:inspect', { kind: 'resource', id: 'loadBalancer' })
  infra.setStatus('loadBalancer', 'online')
  WEB_SERVERS.slice(0, servers).forEach((w) => infra.setStatus(w, 'online'))
  step(0.2)
  m.chooseDatabaseAccess(access)
  step(0.2)
  assert.equal(m.objective.id, 'probe')
  m.handle('traffic:answered', { seconds: 2 })
  assert.equal(m.objective.id, 'watch')
  step(C.bringItOnline.failAt + 0.1)
  const failedServer = WEB_SERVERS.find((w) => infra.status(w) === 'failed')
  assert.ok(failedServer, 'the twist fails a server')
  if (fixAfter !== null) { step(fixAfter); infra.setStatus(failedServer, 'online') }
  step(C.bringItOnline.watchTime)
  return { ...L, result: finished(L.events) }
}

test('Level 1: reacting to the failure passes with 3 stars; ignoring it fails the mission', () => {
  const good = playLevel1({ fixAfter: 5 })
  assert.equal(good.result.success, true)
  assert.equal(good.result.stars, 3, JSON.stringify(good.result.metrics))
  const ignored = playLevel1({ fixAfter: null })
  assert.equal(ignored.result.success, false, `answered ${ignored.m._servicePct().toFixed(1)} %`)
  assert.match(ignored.result.reasons[0], /answered/)
  const spare = playLevel1({ servers: 4, fixAfter: null })
  assert.equal(spare.result.success, true, 'a spare server running before the failure is enough')
  const exposed = playLevel1({ access: 'public' })
  assert.equal(exposed.result.stars, 2)
  assert.equal(exposed.result.criteria[2].met, false)
})

test('Level 1: its traffic fits the 3 servers it asks for (no overload drops, the test request can be answered); 2 cannot keep up', () => {
  // Regression (Phase 10): with the sandbox curve (780–1520 req/s) 3 servers (1260 req/s) were overloaded at
  // peaks, so a correct setup could have its test request dropped at random.
  const L = level1()
  L.m.start()
  for (const id of ['loadBalancer', 'web1', 'web2', 'web3', 'database']) L.infra.setStatus(id, 'online')
  let maxDrop = 0
  let twoServerShare = 0
  for (let t = 0; t < 300; t += 0.25) {
    L.infra.update(0.25)
    for (const w of WEB_SERVERS) maxDrop = Math.max(maxDrop, L.infra.dropFraction(w))
    twoServerShare = Math.max(twoServerShare, Math.min(1, 840 / L.infra.demand()))
  }
  assert.equal(maxDrop, 0, 'no web server ever drops a request with 3 online')
  assert.ok(twoServerShare < 0.82, `2 servers never carry more than ~82 % (${(100 * twoServerShare).toFixed(0)} %)`)
  L.m.dispose()
  assert.equal(L.infra.demandCurve.slow, 260, 'the sandbox demand curve comes back after the level')
})

// ---------------- Level 2 ----------------

function level2 () {
  const engine = new FirewallEngine({ rules: [] })
  const { events, emit } = log()
  const player = { position: { x: 0, z: 0 } }
  let consoleOpen = false
  const firewall = { engine, waveHandler: null, scheduler: null }
  const m = new HoldTheLine({
    def: LEVELS[1], config: C.holdTheLine, emit,
    services: { firewall, gate: { x: 24, z: 0 }, player, isConsoleOpen: () => consoleOpen }
  })
  // Packets are judged as they spawn (the travel time to the gate doesn't matter here).
  firewall.scheduler = new AttackScheduler({
    random: () => 0.5,
    spawn: ({ type, port }) => {
      const t = TRAFFIC_TYPES[type]
      const v = engine.check({ protocol: t.protocol, port, source: t.source })
      m.handle('firewall:verdict', { type, malicious: t.malicious, allowed: v.action === 'ALLOW', text: `${type} ${port} ${v.action}` })
    }
  })
  const step = (s, dt = 0.05) => { for (let t = 0; t < s; t += dt) { firewall.scheduler.update(dt); m.update(dt) } }
  return { engine, m, events, player, step, openConsole: () => { consoleOpen = true } }
}

function toWaves ({ engine, m, player, step, openConsole }) {
  m.start()
  assert.equal(engine.rules.length, 1, 'starts wide open')
  player.position.x = 22
  step(0.1)
  step(8) // the unscored demo wave
  assert.equal(m.objective.id, 'console')
  openConsole()
  step(0.1)
  assert.equal(m.objective.id, 'wave1')
}

test('Level 2: waves add traffic types; blocking everything is never a pass', () => {
  assert.deepEqual([...new Set(waveSchedule(1).map((p) => p.type))].sort(), ['https', 'scan'])
  assert.deepEqual([...new Set(waveSchedule(2).map((p) => p.type))].sort(), ['brute', 'https', 'scan', 'ssh'])
  assert.ok(waveSchedule(3).some((p) => p.type === 'dbprobe'))
  const L = level2()
  toWaves(L)
  L.engine.setRules([]) // block everything (default deny)
  assert.equal(L.m.execute(), true, 'F sends the wave')
  L.step(8)
  assert.equal(L.m.objective.id, 'wave1')
  assert.equal(L.m.strikes, 1)
  assert.match(L.events.filter((e) => e.type === 'hud:toast').at(-1).text, /Too strict/)
})

test('Level 2: a correct, lean rule set holds all three waves for 3 stars', () => {
  const L = level2()
  toWaves(L)
  L.engine.setRules([
    { action: 'DENY', protocol: 'ANY', port: 'ANY', source: 'BAD_RANGE' },
    { action: 'ALLOW', protocol: 'TCP', port: 443, source: 'INTERNET' },
    { action: 'ALLOW', protocol: 'TCP', port: 22, source: 'ADMIN_OFFICE' }
  ])
  for (let n = 1; n <= 3; n++) { L.m.execute(); L.step(8) }
  const r = finished(L.events)
  assert.equal(r.success, true)
  assert.equal(r.stars, 3)
})

test('Level 2: rules that only fit wave 1 fail wave 2 (admins locked out), and 3 failed waves end the mission', () => {
  const L = level2()
  toWaves(L)
  L.engine.setRules([{ action: 'ALLOW', protocol: 'TCP', port: 443, source: 'INTERNET' }]) // visitors only
  L.m.execute(); L.step(8)
  assert.equal(L.m.objective.id, 'wave2')
  for (let i = 0; i < 3; i++) { L.m.execute(); L.step(8) }
  const r = finished(L.events)
  assert.equal(r.success, false)
  assert.match(r.reasons[0], /Too strict/)
})

// ---------------- Level 3 ----------------

function level3 () {
  const { events, emit } = log()
  const iam = new IAMEngine({ policies: POLICIES, principals: PRINCIPALS.map((p) => ({ id: p.id, name: p.name })) })
  const doors = { vault0: { x: -6 }, vault1: { x: 0 }, vault2: { x: 6 } }
  const homes = { developer: { x: -4.5, z: -32 }, auditor: { x: 4.5, z: -32 }, intern: { x: -11, z: -33 }, backup: { x: 11, z: -33 } }
  let m = null
  let tabOpen = false
  const routine = new AccessRoutine({
    principals: PRINCIPALS, doors, homes, random: () => 0.5,
    onAttempt: (pid, action, doorId) => {
      const resource = { vault0: 'vault:storage', vault1: 'vault:database', vault2: 'vault:logs' }[doorId]
      const d = iam.check(pid, action, resource)
      m.handle(d.allowed ? 'iam:accessGranted' : 'iam:accessDenied', { principalId: pid, action, doorId })
      return d
    }
  })
  const ctl = {
    iam, routine,
    overPrivileged: () => PRINCIPALS.filter((p) => overPrivileged(p, (a, r) => evaluate(iam.principal(p.id), a, r, iam.policies).allowed)).map((p) => p.id)
  }
  iam.onChange = () => m?.handle('iam:policiesChanged', {})
  const player = { position: { x: 0, z: -20 } }
  m = new LeastPrivilege({ def: LEVELS[2], config: C.leastPrivilege, emit, services: { iam: ctl, terminal: { x: 0, z: -38.7 }, player, isIdentityTabOpen: () => tabOpen } })
  const step = (s, dt = 0.05) => { for (let t = 0; t < s; t += dt) { routine.update(dt); m.update(dt) } }
  const toJobs = () => { m.start(); player.position.z = -37; step(0.1); tabOpen = true; step(0.1); assert.equal(m.objective.id, 'jobs') }
  return { iam, m, events, step, toJobs }
}

test('Level 3: starts over-privileged with a broken job; removing everything fails the work shift', () => {
  const L = level3()
  L.toJobs()
  assert.deepEqual(L.iam.attachments(), L3_START)
  L.iam.setAttachments({})
  assert.equal(L.m.execute(), true)
  L.step(60)
  assert.equal(L.m.objective.id, 'jobs')
  assert.match(L.events.filter((e) => e.type === 'hud:toast').at(-1).text, /could not/)
})

test('Level 3: granting everything passes the shift but the stolen badge opens doors (a failed test)', () => {
  const L = level3()
  L.toJobs()
  L.iam.setAttachments({ developer: ['FullAccess'], auditor: ['FullAccess'], intern: ['FullAccess'], backup: ['FullAccess'] })
  L.m.execute(); L.step(60)
  assert.equal(L.m.objective.id, 'drill')
  L.m.execute(); L.step(60)
  assert.equal(L.m.strikes, 1)
  assert.equal(finished(L.events), undefined)
  assert.match(L.events.filter((e) => e.type === 'hud:toast').at(-1).text, /Database Vault/)
})

test('Level 3: least privilege completes with 3 stars; any change after the shift needs a new shift', () => {
  const L = level3()
  L.toJobs()
  L.iam.setAttachments(LEAST_PRIVILEGE)
  L.m.execute(); L.step(60)
  assert.equal(L.m.objective.id, 'drill')
  L.iam.attach('auditor', 'StorageRead')
  L.iam.detach('auditor', 'StorageRead')
  assert.equal(L.m.shiftOk, false, 'policies changed since the shift')
  L.m.execute(); L.step(60) // F runs the shift again first
  assert.equal(L.m.shiftOk, true)
  L.m.execute(); L.step(60)
  const r = finished(L.events)
  assert.equal(r.success, true)
  assert.equal(r.stars, 3)
})
