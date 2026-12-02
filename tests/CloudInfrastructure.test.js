import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CloudInfrastructure, COMPONENTS } from '../src/simulation/infrastructure/CloudInfrastructure.js'
import { INFRASTRUCTURE } from '../src/content/infrastructure.js'

test('everything starts online and serving, with plausible load', () => {
  const m = new CloudInfrastructure()
  m.update(1)
  for (const id of Object.keys(COMPONENTS)) {
    const i = m.info(id)
    assert.equal(i.status, 'online')
    assert.equal(i.serving, true)
    assert.ok(i.load > 0.1 && i.load <= 1, `${id} load ${i.load}`)
    assert.ok(i.connections > 0)
  }
  assert.ok(INFRASTRUCTURE.gateway && Object.keys(INFRASTRUCTURE).length === Object.keys(COMPONENTS).length, 'content for every component')
})

test('E cycles power: online → offline → online; failed → online (restart); events report from/to', () => {
  const changes = []
  const m = new CloudInfrastructure({ onChange: (e) => changes.push(e) })
  assert.equal(m.togglePower('loadBalancer'), 'offline')
  assert.equal(m.togglePower('loadBalancer'), 'online')
  m.setStatus('database', 'failed')
  assert.equal(m.togglePower('database'), 'online')
  assert.equal(m.setStatus('database', 'online'), false, 'no event when unchanged')
  assert.deepEqual(changes, [
    { id: 'loadBalancer', from: 'online', to: 'offline' },
    { id: 'loadBalancer', from: 'offline', to: 'online' },
    { id: 'database', from: 'online', to: 'failed' },
    { id: 'database', from: 'failed', to: 'online' }
  ])
  assert.throws(() => m.setStatus('nope', 'online'))
  assert.throws(() => m.setStatus('gateway', 'exploded'))
})

test('a component that is down starves everything downstream (but not upstream)', () => {
  const m = new CloudInfrastructure()
  m.setStatus('loadBalancer', 'offline')
  m.update(0.5)
  assert.equal(m.info('gateway').serving, true, 'upstream unaffected')
  assert.ok(m.info('gateway').throughput > 0)
  for (const id of ['loadBalancer', 'webServers', 'database', 'storage']) {
    assert.equal(m.info(id).throughput, 0, `${id} gets no traffic`)
    assert.equal(m.info(id).connections, 0)
  }
  assert.equal(m.info('webServers').status, 'online', 'still running…')
  assert.equal(m.info('webServers').serving, false, '…but idle')
  assert.equal(m.blockedBy('database'), 'loadBalancer')
  m.setStatus('gateway', 'failed')
  assert.equal(m.blockedBy('database'), 'gateway', 'the first broken link on the path is reported')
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
