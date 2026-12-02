/**
 * Identity & access content (Phase 9): the people and services of the campus, the vault doors they
 * need, the policies the player can attach, and plain-language explanations. Vendor-neutral; policy
 * shape follows the common cloud IAM model (effect / actions / resources), simplified (see SIMPLIFICATIONS).
 */

/** The three vault doors (world/zones/IdentityZone.js: vault0 / vault1 / vault2, left to right). */
export const DOORS = {
  vault0: { resource: 'vault:storage', name: 'Storage Vault', short: 'Storage' },
  vault1: { resource: 'vault:database', name: 'Database Vault', short: 'Database' },
  vault2: { resource: 'vault:logs', name: 'Log Archive', short: 'Logs' }
}

/** Actions the console lists (effective-permissions grid and access tests). */
export const ACTIONS = ['storage:Read', 'storage:Write', 'db:Read', 'db:Write', 'logs:Read']
export const ACTION_LABELS = {
  'storage:Read': 'read files',
  'storage:Write': 'upload files',
  'db:Read': 'read the database',
  'db:Write': 'change the database',
  'logs:Read': 'read the logs'
}

/** Attachable policies (GAME_DESIGN §5.2 Level 3, plus one explicit-deny example). */
export const POLICIES = [
  { id: 'StorageRead', name: 'StorageRead', summary: 'Read files in the Storage Vault.', statements: [{ effect: 'Allow', actions: ['storage:Read'], resources: ['vault:storage'] }] },
  { id: 'StorageWrite', name: 'StorageWrite', summary: 'Upload and change files in the Storage Vault.', statements: [{ effect: 'Allow', actions: ['storage:Write'], resources: ['vault:storage'] }] },
  { id: 'DbRead', name: 'DbRead', summary: 'Read the database.', statements: [{ effect: 'Allow', actions: ['db:Read'], resources: ['vault:database'] }] },
  { id: 'DbAdmin', name: 'DbAdmin', summary: 'Do anything to the database (db:*).', statements: [{ effect: 'Allow', actions: ['db:*'], resources: ['vault:database'] }] },
  { id: 'LogsRead', name: 'LogsRead', summary: 'Read the Log Archive.', statements: [{ effect: 'Allow', actions: ['logs:Read'], resources: ['vault:logs'] }] },
  { id: 'FullAccess', name: 'FullAccess', summary: 'Everything, everywhere (*). Convenient and dangerous.', statements: [{ effect: 'Allow', actions: ['*'], resources: ['*'] }] },
  { id: 'NoDatabase', name: 'NoDatabase', summary: 'Explicitly DENY every database action. A deny beats any allow.', statements: [{ effect: 'Deny', actions: ['db:*'], resources: ['vault:database'] }] }
]

/**
 * Who works here, and the access their job actually needs (`jobs`): NPCs walk to these doors.
 * `color` tints their low-poly avatar (Phase 9.3).
 */
export const PRINCIPALS = [
  { id: 'developer', name: 'Developer', kind: 'person', color: 0x3ee6ff, jobs: [['db:Read', 'vault1'], ['storage:Write', 'vault0']], about: 'Builds the app: reads the database and uploads new files.' },
  { id: 'auditor', name: 'Auditor', kind: 'person', color: 0xffc24a, jobs: [['logs:Read', 'vault2']], about: 'Checks what happened: reads the logs, nothing else.' },
  { id: 'intern', name: 'Intern', kind: 'person', color: 0x39f5b0, jobs: [['storage:Read', 'vault0']], about: 'Learning the ropes: only needs to read files.' },
  { id: 'backup', name: 'Backup Service', kind: 'service', color: 0xb26bff, jobs: [['storage:Read', 'vault0'], ['db:Read', 'vault1']], about: 'An automated program that copies files and the database every night.' }
]

/** Sandbox starting point: works, but over-privileged (there is something to fix). */
export const START_ATTACHMENTS = {
  developer: ['FullAccess'],
  auditor: ['LogsRead'],
  intern: ['FullAccess'],
  backup: ['StorageRead', 'DbRead']
}

/** A least-privilege setup for the console's preset button. */
export const LEAST_PRIVILEGE = {
  developer: ['DbRead', 'StorageWrite'],
  auditor: ['LogsRead'],
  intern: ['StorageRead'],
  backup: ['StorageRead', 'DbRead']
}

export const IAM_HELP = 'Attach policies to give each identity exactly the access its job needs. An explicit Deny always wins; anything no policy allows is denied.'
export const SIMPLIFICATIONS = 'Simplified for learning: wildcards only work at the end (storage:*), and there are no conditions, groups or temporary sessions as in real cloud IAM.'

/** One-sentence explanation of a decision, e.g. for the console log and door feedback. */
export function explainDecision (principalName, action, doorName, decision) {
  const what = `${principalName} → ${ACTION_LABELS[action] ?? action} in the ${doorName}`
  if (decision.reason === 'explicit-deny') return `${what}: DENIED by ${decision.match.policyName} (an explicit deny always wins).`
  if (decision.reason === 'allow') return `${what}: allowed by ${decision.match.policyName}.`
  return `${what}: DENIED. No attached policy allows it (implicit deny).`
}

/** True if a principal holds more access than its jobs need (any allowed action/door it has no job for). */
export function overPrivileged (principal, can) {
  const needed = new Set(principal.jobs.map(([a, d]) => `${a}@${d}`))
  for (const door of Object.keys(DOORS)) for (const action of ACTIONS) {
    if (!needed.has(`${action}@${door}`) && can(action, DOORS[door].resource)) return true
  }
  return false
}
