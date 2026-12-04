import test from 'node:test'
import assert from 'node:assert/strict'
import { LEARN, learnFor, nextStepFor, failureHelp, breachHelp, blockedWhy } from '../src/content/learning.js'
import { TUTORIAL_STEPS } from '../src/content/tutorial.js'
import { TERMINALS } from '../src/content/terminals.js'
import { INFRASTRUCTURE } from '../src/content/infrastructure.js'

const FIELDS = ['what', 'does', 'why', 'how']

test('every infrastructure component, console, badge reader, terminal and directory has beginner text', () => {
  const targets = [
    ...Object.keys(INFRASTRUCTURE).map((id) => ({ kind: 'resource', id })),
    { kind: 'console', id: 'firewall' }, { kind: 'badge', id: 'badge-vault' },
    { kind: 'terminal', id: 't1' }, { kind: 'directory', id: 'd1' }
  ]
  for (const t of targets) {
    const learn = learnFor(t)
    assert.ok(learn, `no beginner text for ${t.kind}:${t.id}`)
    for (const f of FIELDS) assert.ok(learn[f] && learn[f].length > 10, `${t.id}: ${f} missing`)
  }
  // Machines and security objects also say what happens when they change.
  for (const id of ['gateway', 'loadBalancer', 'server', 'database', 'storage', 'firewall', 'badge']) {
    assert.ok(LEARN[id].ifChanged, `${id}: ifChanged missing`)
  }
  assert.equal(learnFor({ kind: 'resource', id: 'web3' }), LEARN.server)
})

test('beginner text stays short and vendor-neutral', () => {
  for (const [id, entry] of Object.entries(LEARN)) {
    for (const text of Object.values(entry)) {
      if (!text) continue
      assert.ok(text.length <= 140, `${id}: "${text}" is too long for a beginner line`)
      assert.doesNotMatch(text, /\b(AWS|Azure|GCP|Amazon|Google|Microsoft)\b/, `${id}: vendor name`)
    }
  }
})

test('every failure message says what to do next', () => {
  for (const reason of ['offline', 'failed', 'no healthy servers', 'overloaded', 'something new']) {
    assert.match(nextStepFor(reason), /^Fix: /)
  }
  assert.match(failureHelp('Web Server 2'), /Web Server 2 .*press E/)
  assert.match(breachHelp('SQL injection'), /SQL injection .*because .*Press S/)
})

test('every blocked request says why in one sentence (11G.5)', () => {
  assert.equal(blockedWhy('offline'), 'It is offline.')
  assert.equal(blockedWhy('no healthy servers'), 'No web server is online.')
  assert.match(blockedWhy('overloaded'), /^The server was overloaded/)
})

test('teaching text matches the simulation and the built game (11G.5)', () => {
  // A test request reads the database (trafficGen.sendProbe sets needsDb), so its described path must include it.
  assert.match(TUTORIAL_STEPS.find((s) => s.id === 'result').text, /database/)
  for (const [id, t] of Object.entries(TERMINALS)) {
    const all = `${t.body} ${t.seeIt}`
    assert.doesNotMatch(all, /\bwill be (configured|written)\b/, `${id}: the consoles exist now`)
    assert.doesNotMatch(all, /quarantin/i, `${id}: a firewall drops blocked traffic, it does not store it`)
    assert.doesNotMatch(all, /Security Perimeter|Identity Vault\b/, `${id}: use the zone names shown in the HUD and map`)
  }
})

test('the network legend states the simplifications with the real packet scale (11G.5)', async () => {
  const { NETWORK_NOTE } = await import('../src/content/infrastructure.js')
  const { config } = await import('../src/config.js')
  assert.match(NETWORK_NOTE, new RegExp(`about ${config.network.traffic.requestsPerPacket} requests`))
  assert.match(NETWORK_NOTE, /replica/)
})
