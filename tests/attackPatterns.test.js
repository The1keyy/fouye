import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AttackScheduler } from '../src/simulation/firewall/attackPatterns.js'
import { mulberry32 } from '../src/simulation/network/trafficGen.js'
import { TRAFFIC_TYPES } from '../src/content/firewall.js'

function setup () {
  const events = []
  const s = new AttackScheduler({ spawn: (e) => events.push({ ...e, t: s.time }), random: mulberry32(3) })
  const run = (sec, dt = 1 / 30) => { for (let t = 0; t < sec; t += dt) s.update(dt) }
  return { s, events, run }
}

test('ambient: steady HTTPS, some admin SSH, and an attack burst every 5–9 s', () => {
  const { events, run } = setup()
  run(60)
  const count = (type) => events.filter((e) => e.type === type).length
  assert.ok(Math.abs(count('https') - 54) <= 2, `https ${count('https')}`)
  assert.ok(count('ssh') >= 6 && count('ssh') <= 8, `ssh ${count('ssh')}`)
  const attacks = count('scan') + count('brute') + count('dbprobe')
  assert.ok(attacks >= 20, `attacks ${attacks}`)
  for (const e of events) {
    assert.ok(TRAFFIC_TYPES[e.type], `known type ${e.type}`)
    assert.ok(TRAFFIC_TYPES[e.type].ports.includes(e.port), `${e.type} uses port ${e.port}`)
  }
})

test('a port scan sweeps several ports in quick succession', () => {
  const { s, events, run } = setup()
  s.ambient = false
  s.burst('scan')
  run(2)
  const scan = events.filter((e) => e.type === 'scan')
  assert.deepEqual(scan.map((e) => e.port), [22, 80, 443, 3306])
  assert.ok(scan[3].t - scan[0].t < 1)
})

test('a test wave contains every traffic type and finishes within ~3.5 s', () => {
  const { s, events, run } = setup()
  s.ambient = false
  s.wave()
  run(4)
  assert.deepEqual([...new Set(events.map((e) => e.type))].sort(), ['brute', 'dbprobe', 'https', 'scan', 'ssh'])
  assert.equal(events.length, 5 + 2 + 4 + 6 + 3)
  assert.ok(Math.max(...events.map((e) => e.t)) < 3.5)
  assert.equal(s.wavesSent, 1)
})
