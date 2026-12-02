import { test } from 'node:test'
import assert from 'node:assert/strict'
import { effectivePermissions, evaluate, IAMEngine, validatePolicy, wildcardMatch } from '../src/simulation/iam/IAMEngine.js'

const POLICIES = {
  StorageRead: { id: 'StorageRead', name: 'Storage read', statements: [{ effect: 'Allow', actions: ['storage:Read'], resources: ['vault:storage'] }] },
  StorageAll: { id: 'StorageAll', statements: [{ effect: 'Allow', actions: ['storage:*'], resources: ['vault:storage'] }] },
  DbRead: { id: 'DbRead', statements: [{ effect: 'Allow', actions: ['db:Read'], resources: ['vault:database'] }] },
  FullAccess: { id: 'FullAccess', statements: [{ effect: 'Allow', actions: ['*'], resources: ['*'] }] },
  NoDatabase: { id: 'NoDatabase', statements: [{ effect: 'Deny', actions: ['db:*'], resources: ['vault:database'] }] },
  Mixed: { id: 'Mixed', statements: [{ effect: 'Allow', actions: ['logs:Read'], resources: ['vault:logs'] }, { effect: 'Deny', actions: ['logs:Delete'], resources: ['*'] }] }
}
const who = (...policyIds) => ({ policyIds })

test('no policy attached → implicit deny', () => {
  assert.deepEqual(evaluate(who(), 'storage:Read', 'vault:storage', POLICIES), { allowed: false, reason: 'implicit-deny', match: null })
})

test('a matching Allow statement allows, and names the policy and statement', () => {
  const d = evaluate(who('StorageRead'), 'storage:Read', 'vault:storage', POLICIES)
  assert.equal(d.allowed, true)
  assert.equal(d.reason, 'allow')
  assert.deepEqual(d.match, { policyId: 'StorageRead', policyName: 'Storage read', index: 0, effect: 'Allow' })
})

test('the action AND the resource must both match', () => {
  assert.equal(evaluate(who('StorageRead'), 'storage:Write', 'vault:storage', POLICIES).reason, 'implicit-deny')
  assert.equal(evaluate(who('StorageRead'), 'storage:Read', 'vault:database', POLICIES).reason, 'implicit-deny')
})

test('wildcard actions: storage:* matches every storage action, * matches everything', () => {
  assert.ok(evaluate(who('StorageAll'), 'storage:Delete', 'vault:storage', POLICIES).allowed)
  assert.ok(!evaluate(who('StorageAll'), 'db:Read', 'vault:storage', POLICIES).allowed, 'storage:* is not db:*')
  assert.ok(evaluate(who('FullAccess'), 'db:Drop', 'vault:database', POLICIES).allowed)
  assert.ok(wildcardMatch('vault:*', 'vault:logs'))
  assert.ok(!wildcardMatch('vault:*', 'storage:vault'))
  assert.ok(!wildcardMatch('storage:Read', 'storage:ReadAll'), 'no implicit prefix matching without *')
})

test('explicit deny wins over any allow, even FullAccess, whatever the attach order', () => {
  for (const order of [['FullAccess', 'NoDatabase'], ['NoDatabase', 'FullAccess']]) {
    const d = evaluate(who(...order), 'db:Read', 'vault:database', POLICIES)
    assert.equal(d.allowed, false)
    assert.equal(d.reason, 'explicit-deny')
    assert.equal(d.match.policyId, 'NoDatabase')
  }
  assert.ok(evaluate(who('FullAccess', 'NoDatabase'), 'storage:Read', 'vault:storage', POLICIES).allowed, 'the deny only covers the database')
})

test('multiple policies merge: permissions add up across policies', () => {
  const p = who('StorageRead', 'DbRead')
  assert.ok(evaluate(p, 'storage:Read', 'vault:storage', POLICIES).allowed)
  assert.ok(evaluate(p, 'db:Read', 'vault:database', POLICIES).allowed)
  assert.ok(!evaluate(p, 'db:Write', 'vault:database', POLICIES).allowed)
})

test('a policy can allow and deny at once (statement order does not matter: deny wins)', () => {
  assert.ok(evaluate(who('Mixed'), 'logs:Read', 'vault:logs', POLICIES).allowed)
  assert.equal(evaluate(who('Mixed'), 'logs:Delete', 'vault:logs', POLICIES).reason, 'explicit-deny')
})

test('unknown attached policy ids are ignored (no crash, no permissions)', () => {
  assert.equal(evaluate(who('Ghost'), 'storage:Read', 'vault:storage', POLICIES).reason, 'implicit-deny')
})

test('policy validation: effect, non-empty lists, trailing-* wildcards only', () => {
  assert.deepEqual(validatePolicy(POLICIES.Mixed), [])
  assert.ok(validatePolicy({ id: 'x', statements: [] }).length)
  assert.ok(validatePolicy({ id: 'x', statements: [{ effect: 'Maybe', actions: ['a'], resources: ['b'] }] }).length)
  assert.ok(validatePolicy({ id: 'x', statements: [{ effect: 'Allow', actions: ['*:Read'], resources: ['*'] }] }).length, 'leading * not supported')
  assert.ok(validatePolicy({ id: 'x', statements: [{ effect: 'Allow', actions: [], resources: ['*'] }] }).length)
  assert.throws(() => new IAMEngine({ policies: [{ id: 'bad', statements: [] }], principals: [] }))
})

test('IAMEngine: attach/detach/setAttachments, onChange, logged checks', () => {
  let changes = 0
  const iam = new IAMEngine({ policies: Object.values(POLICIES), principals: [{ id: 'intern', name: 'Intern', policyIds: ['StorageRead', 'Nope'] }], onChange: () => changes++ })
  assert.deepEqual(iam.principal('intern').policyIds, ['StorageRead'], 'unknown ids dropped at load')
  assert.equal(iam.attach('intern', 'DbRead'), true)
  assert.equal(iam.attach('intern', 'DbRead'), false, 'already attached')
  assert.equal(iam.attach('intern', 'Nope'), false)
  assert.ok(iam.check('intern', 'db:Read', 'vault:database').allowed)
  assert.equal(iam.detach('intern', 'DbRead'), true)
  assert.equal(iam.check('intern', 'db:Read', 'vault:database').reason, 'implicit-deny')
  assert.equal(iam.log.length, 2)
  iam.setAttachments({ intern: ['FullAccess'] })
  assert.deepEqual(iam.attachments(), { intern: ['FullAccess'] })
  assert.equal(changes, 3)
})

test('effective permissions list every action × resource decision', () => {
  const rows = effectivePermissions(who('StorageAll', 'NoDatabase'), POLICIES, ['storage:Read', 'db:Read'], ['vault:storage', 'vault:database'])
  assert.equal(rows.length, 4)
  const get = (r, a) => rows.find((x) => x.resource === r && x.action === a).decision
  assert.equal(get('vault:storage', 'storage:Read').allowed, true)
  assert.equal(get('vault:database', 'db:Read').reason, 'explicit-deny')
  assert.equal(get('vault:storage', 'db:Read').reason, 'implicit-deny')
})
