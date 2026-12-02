import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluate, FirewallEngine, MAX_RULES, matches, validateRule } from '../src/simulation/firewall/FirewallEngine.js'

const https = { protocol: 'TCP', port: 443, source: 'INTERNET' }
const adminSsh = { protocol: 'TCP', port: 22, source: 'ADMIN_OFFICE' }
const bruteForce = { protocol: 'TCP', port: 22, source: 'BAD_RANGE' }
const dbProbe = { protocol: 'TCP', port: 3306, source: 'INTERNET' }
const dns = { protocol: 'UDP', port: 80, source: 'INTERNET' }
const R = (action, protocol, port, source, id = `${action}-${protocol}-${port}-${source}`) => ({ id, action, protocol, port, source })

test('1. no rules → default deny (index −1, no rule id)', () => {
  assert.deepEqual(evaluate([], https), { action: 'DENY', ruleId: null, index: -1 })
})

test('2. a matching ALLOW lets the packet through and names the rule', () => {
  const v = evaluate([R('ALLOW', 'TCP', 443, 'INTERNET', 'web')], https)
  assert.deepEqual(v, { action: 'ALLOW', ruleId: 'web', index: 0 })
})

test('3. first match wins: an earlier DENY beats a later ALLOW', () => {
  const rules = [R('DENY', 'ANY', 'ANY', 'BAD_RANGE', 'block-bad'), R('ALLOW', 'TCP', 22, 'ANY', 'ssh')]
  assert.equal(evaluate(rules, bruteForce).ruleId, 'block-bad')
  assert.equal(evaluate(rules, adminSsh).ruleId, 'ssh')
})

test('4. rule order matters: swapping two rules changes the verdict', () => {
  const fw = new FirewallEngine({ rules: [{ action: 'ALLOW', protocol: 'TCP', port: 22, source: 'ANY' }, { action: 'DENY', protocol: 'ANY', port: 'ANY', source: 'BAD_RANGE' }] })
  assert.equal(fw.check(bruteForce).action, 'ALLOW', 'brute force slips through the broad SSH rule')
  assert.equal(fw.move(fw.rules[1].id, -1), true)
  assert.equal(fw.check(bruteForce).action, 'DENY', 'blocked once the deny rule comes first')
})

test('5. ANY wildcards: protocol, port and source each match everything', () => {
  assert.ok(matches(R('ALLOW', 'ANY', 443, 'INTERNET'), https))
  assert.ok(matches(R('ALLOW', 'TCP', 'ANY', 'INTERNET'), dbProbe))
  assert.ok(matches(R('ALLOW', 'TCP', 443, 'ANY'), https))
  assert.ok(matches(R('ALLOW', 'ANY', 'ANY', 'ANY'), dns))
  assert.ok(!matches(R('ALLOW', 'TCP', 'ANY', 'ANY'), dns), 'TCP does not match UDP')
})

test('6. every field must match: one mismatch is enough to skip a rule', () => {
  const rule = R('ALLOW', 'TCP', 443, 'INTERNET')
  assert.ok(!matches(rule, { ...https, port: 80 }))
  assert.ok(!matches(rule, { ...https, protocol: 'UDP' }))
  assert.ok(!matches(rule, { ...https, source: 'ADMIN_OFFICE' }), '"Internet" here means the general public, not every source')
})

test('7. an explicit "deny everything" at the end behaves like the default deny, but counts its own hits', () => {
  const fw = new FirewallEngine({ rules: [{ action: 'ALLOW', protocol: 'TCP', port: 443, source: 'INTERNET' }, { action: 'DENY', protocol: 'ANY', port: 'ANY', source: 'ANY' }] })
  assert.equal(fw.check(dbProbe).action, 'DENY')
  assert.equal(fw.hits[fw.rules[1].id], 1)
  assert.equal(fw.hits.default, 0)
})

test('8. hit counters track the deciding rule and the default deny; reset clears them', () => {
  const fw = new FirewallEngine({ rules: [{ action: 'ALLOW', protocol: 'TCP', port: 443, source: 'INTERNET' }] })
  fw.check(https); fw.check(https); fw.check(bruteForce)
  assert.equal(fw.hits[fw.rules[0].id], 2)
  assert.equal(fw.hits.default, 1)
  fw.resetCounters()
  assert.deepEqual(Object.values(fw.hits), [0, 0])
})

test('9. invalid rules cannot be created or edited in (and the list stays unchanged)', () => {
  assert.ok(validateRule({ action: 'MAYBE', protocol: 'TCP', port: 443, source: 'ANY' }).length > 0)
  assert.ok(validateRule({ action: 'ALLOW', protocol: 'ICMP', port: 443, source: 'ANY' }).length > 0)
  assert.ok(validateRule({ action: 'ALLOW', protocol: 'TCP', port: 8080, source: 'ANY' }).length > 0)
  assert.ok(validateRule({ action: 'ALLOW', protocol: 'TCP', port: '443', source: 'ANY' }).length > 0, 'ports are numbers')
  assert.ok(validateRule({ action: 'ALLOW', protocol: 'TCP', port: 443, source: '10.0.0.0/8' }).length > 0)
  assert.deepEqual(validateRule(null), ['A rule must be an object.'])
  const fw = new FirewallEngine()
  assert.equal(fw.add({ action: 'ALLOW', protocol: 'TCP' }).ok, false)
  assert.equal(fw.rules.length, 0)
  const ok = fw.add({ action: 'ALLOW', protocol: 'TCP', port: 443, source: 'INTERNET' })
  assert.equal(fw.update(ok.rule.id, { port: 9999 }).ok, false)
  assert.equal(fw.rules[0].port, 443, 'unchanged after a rejected edit')
})

test('10. reorder, remove and limits: moving past the ends is refused; at most MAX_RULES rules', () => {
  const fw = new FirewallEngine()
  for (let i = 0; i < MAX_RULES; i++) assert.ok(fw.add({ action: 'ALLOW', protocol: 'TCP', port: 443, source: 'ANY' }).ok)
  const extra = fw.add({ action: 'DENY', protocol: 'ANY', port: 'ANY', source: 'ANY' })
  assert.equal(extra.ok, false)
  assert.match(extra.errors.join(), /At most/)
  assert.equal(fw.move(fw.rules[0].id, -1), false)
  assert.equal(fw.move(fw.rules[MAX_RULES - 1].id, 1), false)
  const id = fw.rules[3].id
  assert.equal(fw.remove(id), true)
  assert.equal(fw.remove(id), false)
  assert.equal(fw.rules.length, MAX_RULES - 1)
  assert.equal(id in fw.hits, false)
})

test('11. insert at a position; update changes one field; onChange fires once per edit; presets replace all', () => {
  let changes = 0
  const fw = new FirewallEngine({ rules: [{ action: 'ALLOW', protocol: 'TCP', port: 443, source: 'INTERNET' }], onChange: () => changes++ })
  assert.equal(changes, 0, 'initial rules are not edits')
  const top = fw.add({ action: 'DENY', protocol: 'ANY', port: 'ANY', source: 'BAD_RANGE' }, 0)
  assert.equal(fw.rules[0].id, top.rule.id)
  fw.update(top.rule.id, { action: 'ALLOW' })
  assert.equal(fw.rules[0].action, 'ALLOW')
  assert.equal(changes, 2)
  fw.setRules([{ action: 'DENY', protocol: 'ANY', port: 'ANY', source: 'ANY' }, { action: 'bogus' }])
  assert.equal(fw.rules.length, 1, 'invalid preset entries skipped')
  assert.equal(changes, 3, 'one change for the whole preset')
  assert.deepEqual(fw.toJSON(), [{ action: 'DENY', protocol: 'ANY', port: 'ANY', source: 'ANY' }])
})

test('12. the firewall judges headers, not intent: an attack that looks like allowed traffic gets through', () => {
  // A brute-force attempt FROM the admin office (stolen laptop) matches the admin SSH rule.
  const rules = [R('ALLOW', 'TCP', 22, 'ADMIN_OFFICE', 'admin'), R('DENY', 'ANY', 'ANY', 'ANY', 'rest')]
  assert.equal(evaluate(rules, { ...adminSsh, malicious: true }).action, 'ALLOW')
})

test('13. beginner rule sentences read naturally', async () => {
  const { ruleSentence } = await import('../src/content/firewall.js')
  assert.equal(ruleSentence({ action: 'ALLOW', protocol: 'TCP', port: 443, source: 'INTERNET' }), 'Allow HTTPS (port 443) over TCP from the public internet.')
  assert.equal(ruleSentence({ action: 'DENY', protocol: 'ANY', port: 'ANY', source: 'BAD_RANGE' }), 'Block all traffic from the known-bad range.')
  assert.equal(ruleSentence({ action: 'ALLOW', protocol: 'ANY', port: 22, source: 'ADMIN_OFFICE' }), 'Allow SSH (port 22) from the admin office.')
})
