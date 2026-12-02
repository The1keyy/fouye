/**
 * Identity and access management engine (pure logic: no three.js, no DOM; unit tested). ARCHITECTURE §5.7.
 *
 *   policy    = { id, name, statements: [{ effect: 'Allow'|'Deny', actions: ['storage:Read', 'storage:*', '*'],
 *                                          resources: ['vault:storage', 'vault:*', '*'] }] }
 *   principal = { id, name, policyIds: [] }
 *
 * Evaluation (the same order the major cloud IAM systems document):
 *   1. any matching Deny statement in any attached policy → DENIED ("explicit deny" always wins);
 *   2. otherwise any matching Allow statement → ALLOWED;
 *   3. otherwise → DENIED ("implicit deny": nothing is allowed unless something allows it).
 * Several attached policies simply merge: all their statements are considered together.
 *
 * Simplification (stated in the game's text): wildcards support a trailing `*` only, and there are no
 * conditions, resource-based policies, groups, permission boundaries or sessions.
 */

export const EFFECTS = ['Allow', 'Deny']

/**
 * Wildcard match with a trailing `*` only: '*' matches anything, 'storage:*' matches 'storage:Read'.
 * @param {string} pattern
 * @param {string} value
 */
export function wildcardMatch (pattern, value) {
  if (pattern === '*') return true
  if (pattern.endsWith('*')) return value.startsWith(pattern.slice(0, -1))
  return pattern === value
}

/** @returns {string[]} problems with a policy definition (empty = valid) */
export function validatePolicy (policy) {
  const errors = []
  if (!policy || typeof policy.id !== 'string' || !policy.id) return ['A policy needs an id.']
  if (!Array.isArray(policy.statements) || policy.statements.length === 0) errors.push(`${policy.id}: needs at least one statement.`)
  for (const [i, st] of (policy.statements ?? []).entries()) {
    if (!EFFECTS.includes(st.effect)) errors.push(`${policy.id} #${i + 1}: effect must be Allow or Deny.`)
    for (const key of ['actions', 'resources']) {
      if (!Array.isArray(st[key]) || st[key].length === 0) errors.push(`${policy.id} #${i + 1}: needs ${key}.`)
      else if (st[key].some((p) => typeof p !== 'string' || !p || (p.includes('*') && !p.endsWith('*')))) errors.push(`${policy.id} #${i + 1}: ${key} may only use a trailing *.`)
    }
  }
  return errors
}

/**
 * @typedef {{ policyId: string, policyName: string, index: number, effect: 'Allow'|'Deny' }} Match
 * @typedef {{ allowed: boolean, reason: 'explicit-deny'|'allow'|'implicit-deny', match: Match|null }} Decision
 */

/**
 * Decides one request.
 * @param {{ policyIds: string[] }} principal
 * @param {string} action e.g. 'db:Read'
 * @param {string} resource e.g. 'vault:database'
 * @param {Record<string, { id: string, name?: string, statements: object[] }>} policies by id
 * @returns {Decision}
 */
export function evaluate (principal, action, resource, policies) {
  let allow = null
  for (const id of principal.policyIds) {
    const policy = policies[id]
    if (!policy) continue
    for (const [index, st] of policy.statements.entries()) {
      if (!st.actions.some((a) => wildcardMatch(a, action)) || !st.resources.some((r) => wildcardMatch(r, resource))) continue
      const match = { policyId: id, policyName: policy.name ?? id, index, effect: st.effect }
      if (st.effect === 'Deny') return { allowed: false, reason: 'explicit-deny', match }
      allow ??= match
    }
  }
  return allow ? { allowed: true, reason: 'allow', match: allow } : { allowed: false, reason: 'implicit-deny', match: null }
}

/**
 * Every action a principal may perform on each resource, given a list of candidate actions/resources
 * (the console's "effective permissions" view).
 * @returns {{ resource: string, action: string, decision: Decision }[]}
 */
export function effectivePermissions (principal, policies, actions, resources) {
  const out = []
  for (const resource of resources) for (const action of actions) out.push({ resource, action, decision: evaluate(principal, action, resource, policies) })
  return out
}

/**
 * Editable principals ↔ policies attachments (what the IAM Console changes).
 */
export class IAMEngine {
  /**
   * @param {object} opts
   * @param {object[]} opts.policies policy definitions (validated; invalid ones throw)
   * @param {{ id: string, name: string, policyIds?: string[] }[]} opts.principals
   * @param {() => void} [opts.onChange]
   */
  constructor ({ policies, principals, onChange = null }) {
    this.policies = {}
    for (const p of policies) {
      const errors = validatePolicy(p)
      if (errors.length) throw new Error(errors.join(' '))
      this.policies[p.id] = p
    }
    this.principals = principals.map((p) => ({ ...p, policyIds: (p.policyIds ?? []).filter((id) => id in this.policies) }))
    this.onChange = onChange
    /** Decisions made so far (for the console's log). */
    this.log = []
  }

  principal (id) {
    return this.principals.find((p) => p.id === id) ?? null
  }

  /** Attaches a policy to a principal. @returns {boolean} false if unknown or already attached */
  attach (principalId, policyId) {
    const p = this.principal(principalId)
    if (!p || !(policyId in this.policies) || p.policyIds.includes(policyId)) return false
    p.policyIds.push(policyId)
    this.onChange?.()
    return true
  }

  detach (principalId, policyId) {
    const p = this.principal(principalId)
    const i = p ? p.policyIds.indexOf(policyId) : -1
    if (i < 0) return false
    p.policyIds.splice(i, 1)
    this.onChange?.()
    return true
  }

  /** Replaces every principal's attachments (presets / saved state). Unknown ids are ignored. */
  setAttachments (map) {
    for (const p of this.principals) p.policyIds = (map[p.id] ?? []).filter((id) => id in this.policies)
    this.onChange?.()
  }

  attachments () {
    return Object.fromEntries(this.principals.map((p) => [p.id, [...p.policyIds]]))
  }

  /** Decides (and logs) one access attempt. @returns {Decision} */
  check (principalId, action, resource) {
    const p = this.principal(principalId)
    const decision = p ? evaluate(p, action, resource, this.policies) : { allowed: false, reason: 'implicit-deny', match: null }
    this.log.unshift({ principalId, action, resource, decision })
    if (this.log.length > 50) this.log.length = 50
    return decision
  }
}
