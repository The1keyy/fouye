import { test } from 'node:test'
import assert from 'node:assert/strict'
import { TrafficSimulation } from '../src/simulation/network/trafficGen.js'
import { createCampusGraph, SERVER_ROWS } from '../src/world/network/campusNetwork.js'

const SERVERS = Object.keys(SERVER_ROWS)

function setup ({ demand = 1200, ambient = true } = {}) {
  const status = {}
  const drop = {}
  const infra = { status: (id) => status[id], demand: () => demand, dropFraction: (id) => drop[id] ?? 0 }
  const sim = new TrafficSimulation({ graph: createCampusGraph(), infra, servers: SERVERS })
  sim.ambient = ambient
  const run = (seconds, dt = 1 / 60) => { for (let t = 0; t < seconds; t += dt) sim.update(dt) }
  return { sim, status, drop, run }
}

test('ambient traffic flows: requests come back as responses, density follows demand', () => {
  const { sim, run } = setup()
  run(30)
  assert.ok(sim.stats.spawned > 300)
  assert.ok(sim.stats.delivered > 50, `delivered ${sim.stats.delivered}`)
  assert.equal(sim.stats.dropped, 0)
  assert.ok(sim.active.length > 50 && sim.active.length <= 400, `${sim.active.length} alive`)
  const types = new Set(sim.active.map((p) => p.type))
  for (const t of ['request', 'response', 'data']) assert.ok(types.has(t), `has ${t}`)
})

test('the load balancer spreads requests evenly over healthy servers', () => {
  const { sim, run } = setup()
  run(20)
  const counts = SERVERS.map((s) => sim.routedTo[s])
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, counts.join(','))
})

test('turning a server off reroutes traffic immediately; only packets already on its own cable are lost (≤ 1.3 s)', () => {
  const { sim, status, run } = setup()
  run(15)
  status.web2 = 'offline'
  const before = sim.routedTo.web2
  const onItsCable = sim.headingTo('web2').filter((p) => p.leg === 'toServer' && p.linkId === 'switch-web2').length
  const atSwitchOrBefore = sim.active.filter((p) => p.leg === 'toServer' && p.server === 'web2' && p.linkId !== 'switch-web2').length
  run(1)
  assert.equal(sim.routedTo.web2, before, 'no new request routed to web2 (rerouted at once)')
  assert.ok(atSwitchOrBefore === 0 || sim.active.every((p) => !(p.server === 'web2' && p.leg === 'toServer' && p.linkId !== 'switch-web2')), 'retried at the switch')
  run(0.3)
  assert.equal(sim.headingTo('web2').filter((p) => p.leg === 'toServer').length, 0, 'none still heading there after 1.3 s')
  assert.ok((sim.stats.droppedAt.web2 ?? 0) <= onItsCable, 'lost only what was already on its cable')
  run(5)
  assert.equal(sim.routedTo.web2, before)
  assert.ok(sim.routedTo.web1 > 0 && sim.routedTo.web3 > 0 && sim.routedTo.web4 > 0)
})

test('an offline component drops packets AT that component (where the player can see it)', () => {
  const { sim, status, run } = setup()
  status.loadBalancer = 'offline'
  run(15)
  assert.ok(sim.stats.droppedAt.loadBalancer > 20)
  assert.equal(sim.stats.delivered, 0)
  status.loadBalancer = 'online'
  status.gateway = 'failed'
  run(5)
  assert.ok(sim.stats.droppedAt.gateway > 5)
})

test('database down → servers still answer, but with errors; data packets die at the database', () => {
  const { sim, status, run } = setup()
  status.database = 'offline'
  run(30)
  assert.ok(sim.stats.errors > 10, `errors ${sim.stats.errors}`)
  assert.ok(sim.stats.delivered > 10, 'requests that need no database still succeed')
  assert.ok(sim.stats.droppedAt.database > 5)
})

test('overload: a server drops the share of requests above its capacity', () => {
  const { sim, drop, run } = setup()
  for (const s of SERVERS) drop[s] = 0.5
  run(30)
  const dropped = SERVERS.reduce((n, s) => n + (sim.stats.droppedAt[s] ?? 0), 0)
  const routed = SERVERS.reduce((n, s) => n + sim.routedTo[s], 0)
  assert.ok(Math.abs(dropped / routed - 0.5) < 0.12, `${dropped}/${routed}`)
})

test('F sends exactly one probe per call, which reports its full trace', () => {
  const { sim, run } = setup({ ambient: false })
  const results = []
  sim.onProbeResult = (r) => results.push(r)
  sim.sendProbe()
  assert.equal(sim.active.length, 1)
  run(40)
  assert.equal(results.length, 1)
  const r = results[0]
  assert.equal(r.ok, true)
  assert.deepEqual(r.trace.slice(0, 5), ['internet', 'gateway', 'edgeRouter', 'loadBalancer', 'switchFront'])
  assert.ok(r.trace.includes('database') && r.trace.includes(r.server))
  assert.equal(r.trace[r.trace.length - 1], 'internet')
})

test('a probe blocked by an offline component says where and why', () => {
  const { sim, status, run } = setup({ ambient: false })
  let result = null
  sim.onProbeResult = (r) => { result = r }
  for (const s of SERVERS) status[s] = 'offline'
  sim.sendProbe()
  run(20)
  assert.deepEqual([result.ok, result.blockedAt, result.reason], [false, 'loadBalancer', 'no healthy servers'])
  status.web1 = 'online'
  status.database = 'failed'
  sim.sendProbe()
  run(25)
  assert.deepEqual([result.ok, result.blockedAt, result.reason], [false, 'database', 'failed'])
})

test('pool: dead packets are recycled, never more than capacity alive', () => {
  const { sim, run } = setup({ demand: 20000 })
  run(20)
  assert.ok(sim.active.length <= 400)
  const spawned = sim.stats.spawned
  assert.ok(sim._pool.length + sim.active.length <= 400 + 1)
  assert.ok(spawned > 400, 'objects reused')
})

test('prewarm fills the network before the first frame', () => {
  const { sim } = setup()
  sim.prewarm(25)
  assert.ok(sim.active.length > 100, `${sim.active.length} packets`)
  assert.ok(sim.active.some((p) => p.server && p.type === 'response'), 'responses already on the way back')
})
