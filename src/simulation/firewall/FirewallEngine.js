/**
 * Firewall rule engine (pure logic: no three.js, no DOM; unit tested). ARCHITECTURE §5.6.
 *
 * A rule list is checked from top to bottom; the FIRST rule whose fields all match the packet decides
 * (ALLOW or DENY). A packet that matches no rule is denied ("default deny"). `ANY` in a field matches
 * every value.
 *
 * Simplifications (stated in the game's text, not passed off as provider behavior):
 *  - sources are three named groups instead of IP address ranges (real rules use CIDR blocks such as
 *    203.0.113.0/24; 0.0.0.0/0 means "everyone");
 *  - the gate is stateful: replies to allowed requests are let back out automatically, as in most
 *    cloud firewalls (stateless network ACLs need explicit rules for replies too);
 *  - some cloud firewalls are allow-only and unordered; this one is ordered with first-match, like
 *    classic network ACLs and host firewalls.
 */

export const ACTIONS = ['ALLOW', 'DENY']
export const PROTOCOLS = ['TCP', 'UDP', 'ANY']
export const PORTS = [22, 80, 443, 3306, 'ANY']
export const SOURCES = ['INTERNET', 'ADMIN_OFFICE', 'BAD_RANGE', 'ANY']
export const MAX_RULES = 8

/**
 * @typedef {{ id: string, action: 'ALLOW'|'DENY', protocol: 'TCP'|'UDP'|'ANY', port: number|'ANY', source: string }} Rule
 * @typedef {{ protocol: 'TCP'|'UDP', port: number, source: 'INTERNET'|'ADMIN_OFFICE'|'BAD_RANGE' }} PacketHeader
 * @typedef {{ action: 'ALLOW'|'DENY', ruleId: string|null, index: number }} Verdict  index −1 = default deny
 */

/**
 * Checks a rule's fields against the allowed values.
 * @returns {string[]} human-readable problems (empty = valid)
 */
export function validateRule (rule) {
  const errors = []
  if (!rule || typeof rule !== 'object') return ['A rule must be an object.']
  if (!ACTIONS.includes(rule.action)) errors.push('Action must be ALLOW or DENY.')
  if (!PROTOCOLS.includes(rule.protocol)) errors.push('Protocol must be TCP, UDP or ANY.')
  if (!PORTS.includes(rule.port)) errors.push(`Port must be one of ${PORTS.join(', ')}.`)
  if (!SOURCES.includes(rule.source)) errors.push('Source must be Internet, Admin office, Known-bad range or ANY.')
  return errors
}

/** True if every field of the rule matches the packet (ANY matches anything). */
export function matches (rule, packet) {
  return (rule.protocol === 'ANY' || rule.protocol === packet.protocol) &&
    (rule.port === 'ANY' || rule.port === packet.port) &&
    (rule.source === 'ANY' || rule.source === packet.source)
}

/**
 * First match wins, else default deny.
 * @param {Rule[]} rules in priority order
 * @param {PacketHeader} packet
 * @returns {Verdict}
 */
export function evaluate (rules, packet) {
  for (let i = 0; i < rules.length; i++) {
    if (matches(rules[i], packet)) return { action: rules[i].action, ruleId: rules[i].id, index: i }
  }
  return { action: 'DENY', ruleId: null, index: -1 }
}

/**
 * An editable rule list with hit counters (what the Firewall Console shows).
 */
export class FirewallEngine {
  /**
   * @param {object} [opts]
   * @param {Omit<Rule, 'id'>[]} [opts.rules] initial rules (validated)
   * @param {() => void} [opts.onChange] called after any edit
   */
  constructor ({ rules = [], onChange = null } = {}) {
    this.onChange = null
    /** @type {Rule[]} */
    this.rules = []
    this._nextId = 1
    /** ruleId → packets matched; 'default' → default-deny hits */
    this.hits = { default: 0 }
    for (const r of rules) this.add(r)
    this.onChange = onChange
  }

  /**
   * Adds a rule at the end (or at `index`). Invalid rules are rejected.
   * @returns {{ ok: true, rule: Rule } | { ok: false, errors: string[] }}
   */
  add (fields, index = this.rules.length) {
    const errors = validateRule(fields)
    if (this.rules.length >= MAX_RULES) errors.push(`At most ${MAX_RULES} rules.`)
    if (errors.length) return { ok: false, errors }
    const rule = { id: `r${this._nextId++}`, action: fields.action, protocol: fields.protocol, port: fields.port, source: fields.source }
    this.rules.splice(Math.max(0, Math.min(index, this.rules.length)), 0, rule)
    this.hits[rule.id] = 0
    this._changed()
    return { ok: true, rule }
  }

  /** Changes fields of a rule; rejected (unchanged) if the result would be invalid. */
  update (id, patch) {
    const i = this._index(id)
    if (i < 0) return { ok: false, errors: ['No such rule.'] }
    const next = { ...this.rules[i], ...patch, id }
    const errors = validateRule(next)
    if (errors.length) return { ok: false, errors }
    this.rules[i] = next
    this._changed()
    return { ok: true, rule: next }
  }

  remove (id) {
    const i = this._index(id)
    if (i < 0) return false
    this.rules.splice(i, 1)
    delete this.hits[id]
    this._changed()
    return true
  }

  /**
   * Moves a rule up (−1) or down (+1). Order matters: first match wins.
   * @returns {boolean} false at the ends of the list
   */
  move (id, delta) {
    const i = this._index(id)
    const j = i + delta
    if (i < 0 || j < 0 || j >= this.rules.length) return false
    const [rule] = this.rules.splice(i, 1)
    this.rules.splice(j, 0, rule)
    this._changed()
    return true
  }

  /** Replaces the whole list (presets). Invalid entries are skipped. */
  setRules (list) {
    const onChange = this.onChange
    this.onChange = null
    this.rules = []
    this.hits = { default: 0 }
    for (const r of list) this.add(r)
    this.onChange = onChange
    this._changed()
  }

  /** Evaluates a packet and counts the hit on the deciding rule. @returns {Verdict} */
  check (packet) {
    const verdict = evaluate(this.rules, packet)
    this.hits[verdict.ruleId ?? 'default']++
    return verdict
  }

  resetCounters () {
    for (const k of Object.keys(this.hits)) this.hits[k] = 0
  }

  /** Plain copy of the rules without ids (saving, presets). */
  toJSON () {
    return this.rules.map(({ action, protocol, port, source }) => ({ action, protocol, port, source }))
  }

  /** @private */
  _index (id) {
    return this.rules.findIndex((r) => r.id === id)
  }

  /** @private */
  _changed () {
    this.onChange?.()
  }
}
