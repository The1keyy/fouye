/**
 * Firewall content (Phase 8): field labels, the five traffic types (GAME_DESIGN §5.2, Level 2), rule
 * presets, and the plain-language explanations the console shows. Text only; rules are evaluated by
 * simulation/firewall/FirewallEngine.js.
 */

export const FIELD_LABELS = {
  action: { ALLOW: 'Allow', DENY: 'Deny' },
  protocol: { TCP: 'TCP', UDP: 'UDP', ANY: 'Any protocol' },
  port: { 22: '22 · SSH', 80: '80 · HTTP', 443: '443 · HTTPS', 3306: '3306 · Database', ANY: 'Any port' },
  source: { INTERNET: 'Internet (public)', ADMIN_OFFICE: 'Admin office', BAD_RANGE: 'Known-bad range', ANY: 'Anyone' }
}

/**
 * Traffic arriving at the security gate. `ports` lists the ports a type uses (a port scan tries several).
 * `color` is the packet color (sRGB); malicious types are what the firewall should stop.
 */
export const TRAFFIC_TYPES = {
  https: { label: 'Legitimate HTTPS', short: 'HTTPS visitor', malicious: false, protocol: 'TCP', ports: [443], source: 'INTERNET', color: 0x5fe8ff },
  ssh: { label: 'Admin SSH', short: 'Admin SSH', malicious: false, protocol: 'TCP', ports: [22], source: 'ADMIN_OFFICE', color: 0x46f08c },
  scan: { label: 'Port scan', short: 'Port scan', malicious: true, protocol: 'TCP', ports: [22, 80, 443, 3306], source: 'BAD_RANGE', color: 0xff7a14 },
  brute: { label: 'SSH brute force', short: 'Brute force', malicious: true, protocol: 'TCP', ports: [22], source: 'BAD_RANGE', color: 0xff2d78 },
  dbprobe: { label: 'Direct database probe', short: 'DB probe', malicious: true, protocol: 'TCP', ports: [3306], source: 'INTERNET', color: 0xc77dff }
}

/** Rule presets for the console. The sandbox starts WIDE OPEN so there is something to fix. */
export const PRESETS = {
  recommended: {
    label: 'Recommended',
    rules: [
      { action: 'DENY', protocol: 'ANY', port: 'ANY', source: 'BAD_RANGE' },
      { action: 'ALLOW', protocol: 'TCP', port: 443, source: 'INTERNET' },
      { action: 'ALLOW', protocol: 'TCP', port: 22, source: 'ADMIN_OFFICE' }
    ]
  },
  open: { label: 'Wide open', rules: [{ action: 'ALLOW', protocol: 'ANY', port: 'ANY', source: 'ANY' }] },
  empty: { label: 'Clear all', rules: [] }
}
export const SANDBOX_START = 'open'

/** Shown in the console so the simplifications are never mistaken for exact provider behavior. */
export const SIMPLIFICATIONS = 'Simplified for learning: real firewalls match IP address ranges (such as 203.0.113.0/24) rather than named groups, and some cloud firewalls only have allow rules. Replies to allowed requests return automatically (a "stateful" firewall).'

/** One-time hint the first time the player approaches the gate while it's wide open (Free Roam). */
export const OPEN_GATE_HINT = { title: 'Firewall wide open', text: 'Anyone gets in on any port. Press S to fix the rules.' }

export const CONSOLE_HELP = 'Rules are checked from top to bottom. The first rule that matches a packet decides; anything no rule matches is denied.'

const PORT_WORDS = { 22: 'SSH (port 22)', 80: 'HTTP (port 80)', 443: 'HTTPS (port 443)', 3306: 'the database port (3306)' }
const SOURCE_WORDS = { INTERNET: 'from the public internet', ADMIN_OFFICE: 'from the admin office', BAD_RANGE: 'from the known-bad range', ANY: 'from anyone' }

/**
 * A rule as one plain sentence for beginners, e.g. "Allow HTTPS (port 443) from the public internet."
 * The protocol is mentioned only when it narrows the rule (TCP/UDP).
 */
export function ruleSentence (rule) {
  const verb = rule.action === 'ALLOW' ? 'Allow' : 'Block'
  const what = rule.port === 'ANY' ? 'all traffic' : PORT_WORDS[rule.port] ?? `port ${rule.port}`
  const proto = rule.protocol === 'ANY' ? '' : ` over ${rule.protocol}`
  return `${verb} ${what}${proto} ${SOURCE_WORDS[rule.source] ?? ''}.`
}

/** Human description of a rule, e.g. "Deny · Any protocol · Any port · Known-bad range". */
export function describeRule (rule) {
  return [FIELD_LABELS.action[rule.action], FIELD_LABELS.protocol[rule.protocol], FIELD_LABELS.port[rule.port], FIELD_LABELS.source[rule.source]].join(' · ')
}

/**
 * Why a packet was allowed or blocked, in one sentence.
 * @param {{ type: string, port: number }} packet
 * @param {{ action: string, index: number }} verdict
 * @param {{ action: string, protocol: string, port: number|string, source: string } | null} rule the deciding rule
 */
export function explainVerdict (packet, verdict, rule) {
  const t = TRAFFIC_TYPES[packet.type]
  const what = `${t.label} from ${FIELD_LABELS.source[t.source]} to port ${packet.port}`
  const how = verdict.index < 0 ? 'the default deny (no rule matched)' : `rule ${verdict.index + 1} (${describeRule(rule)})`
  return `${what}: ${verdict.action === 'ALLOW' ? 'allowed' : 'blocked'} by ${how}.`
}
