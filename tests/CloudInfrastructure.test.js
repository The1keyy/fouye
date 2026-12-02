import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CloudInfrastructure, COMPONENTS, WEB_GROUP, WEB_SERVERS } from '../src/simulation/infrastructure/CloudInfrastructure.js'
import { INFRASTRUCTURE } from '../src/content/infrastructure.js'

test('everything starts online and serving, with plausible load and no drops', () => {
  const m = new CloudInfrastructure()
  for (let t = 0; t < 60; t += 0.5) {
    m.update(0.5)
    for (const id of WEB_SERVERS) assert.equal(m.info(id).dropped, 0, `${id} drops nothing with 4 servers at t=${t}`)
  }
  for (const id of Object.keys(COMPONENTS)) {
    const i = m.info(id)
    assert.equal(i.status, 'online')
    assert.equal(i.serving, true)
    assert.ok(i.load > 0.05 && i.load <= 1, `${id} load ${i.load}`)
  }
  for (const id of Object.keys(COMPONENTS)) assert.ok(INFRASTRUCTURE[id], `content for ${id}`)
})

test('E cycles power: online → offline → online; failed → online (restart); events report from/to', () => {
  const changes = []
  const m = new CloudInfrastructure({ onChange: (e) => changes.push(e) })
  assert.equal(m.togglePower('loadBalancer'), 'offline')
  assert.equal(m.togglePower('loadBalancer'), 'online')
  m.setStatus('database', 'failed')
  assert.equal(m.togglePower('database'), 'online')
  assert.equal(m.setStatus('database', 'online'), false, 'no event when unchanged')
  assert.deepEqual(changes.map((c) => `${c.id}:${c.from}>${c.to}`), ['loadBalancer:online>offline', 'loadBalancer:offline>online', 'database:online>failed', 'database:failed>online'])
  assert.throws(() => m.setStatus('nope', 'online'))
  assert.throws(() => m.setStatus('gateway', 'exploded'))
})

test('a component that is down starves everything downstream (but not upstream)', () => {
  const m = new CloudInfrastructure()
  m.setStatus('loadBalancer', 'offline')
  m.update(0.5)
  assert.ok(m.info('gateway').throughput > 0, 'upstream unaffected')
  for (const id of [...WEB_SERVERS, 'database', 'storage']) assert.equal(m.info(id).throughput, 0, `${id} idle`)
  assert.equal(m.info('web2').status, 'online', 'still running…')
  assert.equal(m.info('web2').serving, false, '…but idle')
  assert.equal(m.blockedBy('database'), 'loadBalancer')
  m.setStatus('gateway', 'failed')
  assert.equal(m.blockedBy('database'), 'gateway', 'the first broken link on the path is reported')
})

test('horizontal scaling: the load balancer splits traffic over online servers; fewer servers → busier → drops', () => {
  const m = new CloudInfrastructure()
  m.time = 20 // quiet moment (~840 req/s)
  m.update(0)
  const four = m.info('web1').load
  m.setStatus('web4', 'offline')
  const three = m.info('web1').load
  assert.ok(Math.abs(three / four - 4 / 3) < 0.01, `each of 3 servers carries 4/3 the load (${four.toFixed(2)} → ${three.toFixed(2)})`)
  assert.equal(m.dropFraction('web1'), 0, 'no drops while under capacity')
  m.time = 7.5 // busy moment (~1500 req/s)
  m.setStatus('web3', 'offline')
  m.update(0)
  const i = m.info('web1')
  assert.equal(i.load, 1, 'two servers saturate at the peak')
  assert.ok(m.dropFraction('web1') > 0.2, `drops ${m.dropFraction('web1').toFixed(2)}`)
  assert.equal(i.onlineServers, 2)
})

test('database and storage need at least one web server; all servers down is reported as the group', () => {
  const m = new CloudInfrastructure()
  for (const w of WEB_SERVERS.slice(1)) m.setStatus(w, 'offline')
  m.update(0.2)
  assert.ok(m.info('database').serving && m.info('database').throughput > 0, 'one server keeps the database busy')
  m.setStatus('web1', 'failed')
  m.update(0.2)
  assert.equal(m.blockedBy('database'), WEB_GROUP)
  assert.equal(m.info('storage').throughput, 0)
  assert.deepEqual(m.info('loadBalancer').downstream, [WEB_GROUP])
  assert.deepEqual(m.info('web2').downstream.sort(), ['database', 'storage'])
  assert.equal(m.status('databaseReplica'), 'online', 'replica follows the database')
  assert.equal(m.status('switchFront'), undefined, 'switches are not components')
})

test('packets accumulate only while traffic flows; metrics change over time (live)', () => {
  const m = new CloudInfrastructure()
  m.update(2)
  const p1 = m.info('storage').packetsHandled
  assert.ok(p1 > 0)
  const t1 = m.info('gateway').throughput
  m.update(5)
  assert.notEqual(m.info('gateway').throughput, t1, 'demand varies')
  m.setStatus('storage', 'offline')
  const p2 = m.info('storage').packetsHandled
  m.update(3)
  assert.equal(m.info('storage').packetsHandled, p2)
})
