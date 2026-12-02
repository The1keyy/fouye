import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TrafficSimulation } from '../src/simulation/network/trafficGen.js'
import { createCampusGraph, SERVER_ROWS } from '../src/world/network/campusNetwork.js'
import { FirewallEngine } from '../src/simulation/firewall/FirewallEngine.js'
import { PRESETS, TRAFFIC_TYPES } from '../src/content/firewall.js'

function setup (rules) {
  const fw = new FirewallEngine({ rules })
  const infra = { status: () => undefined, demand: () => 0, dropFraction: () => 0 }
  const sim = new TrafficSimulation({ graph: createCampusGraph(), infra, servers: Object.keys(SERVER_ROWS) })
  sim.ambient = false
  const events = []
  sim.filters.set('firewall', (p) => fw.check(p.header).action === 'ALLOW')
  sim.onSecurity = (e, p) => events.push(`${e}:${p.type}`)
  const send = (type, port) => {
    const t = TRAFFIC_TYPES[type]
    sim.spawnSecurity(type, { protocol: t.protocol, port: port ?? t.ports[0], source: t.source, malicious: t.malicious })
  }
  const run = (s) => { for (let t = 0; t < s; t += 1 / 30) sim.update(1 / 30) }
  return { fw, sim, events, send, run }
}

test('the protected app is reached only through the firewall gate', () => {
  const g = createCampusGraph()
  assert.deepEqual(g.findPath('internet', 'app').nodes, ['internet', 'gateway', 'edgeRouter', 'firewall', 'app'])
  assert.equal(g.findPath('internet', 'app', { canPass: (id) => id !== 'firewall' }), null)
  assert.deepEqual(g.findPath('internet', 'web1').nodes.slice(0, 4), ['internet', 'gateway', 'edgeRouter', 'loadBalancer'], 'web traffic still goes to the load balancer')
})

test('recommended rules: legit traffic is delivered (and answered), every attack shatters at the gate', () => {
  const { sim, events, send, run } = setup(PRESETS.recommended.rules)
  send('https'); send('ssh'); send('scan', 443); send('brute'); send('dbprobe')
  run(35) // there and back: ~90 m each way at 9 m/s
  assert.deepEqual(events.filter((e) => e.startsWith('denied')).sort(), ['denied:brute', 'denied:dbprobe', 'denied:scan'])
  assert.deepEqual(events.filter((e) => e.startsWith('delivered')).sort(), ['delivered:https', 'delivered:ssh'])
  assert.ok(!events.some((e) => e.startsWith('breach')))
  assert.equal(sim.stats.droppedAt.firewall, 3)
  assert.equal(sim.stats.delivered, 2, 'responses made it back to the users')
})

test('wide-open rules: attacks get through and are reported as breaches at the app', () => {
  const { events, send, run } = setup(PRESETS.open.rules)
  send('brute'); send('dbprobe')
  run(20)
  assert.deepEqual(events.filter((e) => e.startsWith('breach')).sort(), ['breach:brute', 'breach:dbprobe'])
})

test('no rules: default deny blocks legitimate users too (a consequence the player can see)', () => {
  const { events, send, run } = setup(PRESETS.empty.rules)
  send('https')
  run(20)
  assert.deepEqual(events, ['denied:https'])
})
