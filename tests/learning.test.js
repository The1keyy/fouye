import test from 'node:test'
import assert from 'node:assert/strict'
import { LEARN, learnFor, nextStepFor, failureHelp, breachHelp } from '../src/content/learning.js'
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
