import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NetworkGraph } from '../src/simulation/network/NetworkGraph.js'

// internet — gateway — lb — sw ─┬─ web1 ─┐
//                               ├─ web2 ─┼─ back — db
//                               └─ web3 ─┘
function graph () {
  const n = (id, kind = 'component') => ({ id, kind })
  return new NetworkGraph({
    nodes: [n('internet', 'endpoint'), n('gateway'), n('lb'), n('sw', 'junction'), n('web1'), n('web2'), n('web3'), n('back', 'junction'), n('db')],
    links: [
      { id: 'in-gw', from: 'internet', to: 'gateway', length: 12 },
      { id: 'gw-lb', from: 'gateway', to: 'lb', length: 60 },
      { id: 'lb-sw', from: 'lb', to: 'sw', length: 5 },
      { id: 'sw-w1', from: 'sw', to: 'web1', length: 6 },
      { id: 'sw-w2', from: 'sw', to: 'web2', length: 4 },
      { id: 'sw-w3', from: 'sw', to: 'web3', length: 6 },
      { id: 'w1-b', from: 'web1', to: 'back', length: 9 },
      { id: 'w2-b', from: 'web2', to: 'back', length: 9 },
      { id: 'w3-b', from: 'web3', to: 'back', length: 9 },
      { id: 'b-db', from: 'back', to: 'db', length: 8 }
    ]
  })
}

test('findPath returns nodes, directed hops and total length', () => {
  const p = graph().findPath('internet', 'web2')
  assert.deepEqual(p.nodes, ['internet', 'gateway', 'lb', 'sw', 'web2'])
  assert.deepEqual(p.hops.map((h) => [h.linkId, h.dir]), [['in-gw', 1], ['gw-lb', 1], ['lb-sw', 1], ['sw-w2', 1]])
  assert.equal(p.length, 81)
})

test('paths can be walked backwards (responses): hops are reversed with dir −1', () => {
  const p = graph().findPath('web1', 'internet')
  assert.deepEqual(p.nodes, ['web1', 'sw', 'lb', 'gateway', 'internet'])
  assert.ok(p.hops.every((h) => h.dir === -1))
})

test('shortest by cable length, not by hop count', () => {
  const g = graph()
  // web1 → db: via back (9 + 8 = 17) beats via sw → web2 → back (6 + 4 + 9 + 8).
  assert.equal(g.findPath('web1', 'db').length, 17)
})

test('canPass routes around nodes traffic cannot cross; unreachable → null', () => {
  const g = graph()
  const viaWeb3 = g.findPath('web1', 'web2', { canPass: (id) => id !== 'sw' && id !== 'back' })
  assert.equal(viaWeb3, null, 'both junctions blocked → no route')
  const around = g.findPath('web1', 'web2', { canPass: (id) => id !== 'sw' })
  assert.deepEqual(around.nodes, ['web1', 'back', 'web2'])
  assert.equal(g.findPath('internet', 'db', { canPass: (id) => id !== 'gateway' }), null)
  assert.equal(g.findPath('internet', 'nowhere'), null)
})

test('the graph rejects broken definitions', () => {
  assert.throws(() => new NetworkGraph({ nodes: [{ id: 'a' }, { id: 'a' }], links: [] }), /Duplicate node/)
  assert.throws(() => new NetworkGraph({ nodes: [{ id: 'a' }], links: [{ id: 'x', from: 'a', to: 'b', length: 1 }] }), /unknown node/)
  assert.throws(() => new NetworkGraph({ nodes: [{ id: 'a' }, { id: 'b' }], links: [{ id: 'x', from: 'a', to: 'b', length: 0 }] }), /positive length/)
  assert.deepEqual(graph().neighbors('sw').sort(), ['lb', 'web1', 'web2', 'web3'])
})

test('campus network: every link starts/ends at its nodes, and every component is reachable', async () => {
  const { NETWORK_NODES, NETWORK_LINKS, createCampusGraph } = await import('../src/world/network/campusNetwork.js')
  const at = Object.fromEntries(NETWORK_NODES.map((n) => [n.id, n.at]))
  for (const l of NETWORK_LINKS) {
    assert.deepEqual(l.points[0], at[l.from], `${l.id} starts at ${l.from}`)
    assert.deepEqual(l.points[l.points.length - 1], at[l.to], `${l.id} ends at ${l.to}`)
  }
  const g = createCampusGraph()
  for (const id of ['web1', 'web2', 'web3', 'web4', 'database', 'databaseReplica', 'storage']) {
    assert.ok(g.findPath('internet', id), `internet → ${id}`)
  }
  const toDb = g.findPath('web3', 'database')
  assert.deepEqual(toDb.nodes, ['web3', 'switchBack', 'database'], 'servers reach the database through the private switch')
  assert.deepEqual(g.findPath('web2', 'storage').nodes, ['web2', 'switchFront', 'storage'])
  // A request to a server can't sneak around a down load balancer.
  assert.equal(g.findPath('internet', 'web1', { canPass: (id) => id !== 'loadBalancer' }), null)
})
