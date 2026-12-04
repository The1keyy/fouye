/**
 * Challenge Mode text (Phase 10, GAME_DESIGN §5.2): briefings, objectives, hints, star criteria and result
 * explanations for the three levels. Text only; the rules live in simulation/challenges/.
 *
 * Objective fields: `text` (HUD line), `place` (navigation destination id, so the arrows lead there), `action`
 * (key shown on the card), `hint` (Tab: a nudge, never the full answer), `help` (Tab after a while or after a
 * mistake: more specific).
 */

export const LEVELS = [
  {
    n: 1,
    id: 'bringItOnline',
    title: 'Bring It Online',
    theme: 'Cloud infrastructure',
    zone: 'compute',
    scenario: 'The campus website is down. Its load balancer is switched off, a web server has failed and the database is not running. Bring the request path back, then keep the site up when something breaks.',
    learn: [
      'A load balancer spreads requests across several web servers.',
      'Extra servers keep a website up when one of them fails.',
      'A database belongs in a private network that only the web servers can reach.'
    ],
    keys: ['inspect', 'interact', 'resourceInfo', 'execute'],
    objectives: [
      { id: 'inspectLb', text: 'Inspect the Load Balancer', action: 'inspect', place: 'loadBalancer', hint: 'Follow the arrows to the Compute Zone, face the Load Balancer and press W.', help: 'The inspect card explains what the machine does and what happens when it changes.' },
      { id: 'lbOn', text: 'Switch the Load Balancer on', action: 'interact', place: 'loadBalancer', hint: 'Stand at the Load Balancer and press E.', help: 'Without it, requests from the gateway never reach a web server.' },
      { id: 'servers', text: 'Bring 3 web servers online', action: 'interact', place: 'webServers', hint: 'Walk along the server rows and press E at each one. A failed server offers Restart.', help: 'Press D at a server to see its load. One server handles about a third of today’s traffic.' },
      { id: 'database', text: 'Start the database and choose who can reach it', action: 'interact', place: 'database', hint: 'Press E at the database. You will be asked who may connect to it.', help: 'Only the web servers need the database. Anything reachable from the internet can be attacked.' },
      { id: 'probe', text: 'Send a test request and get an answer', action: 'execute', hint: 'Press F anywhere and follow the gold packet.', help: 'If it is blocked, the message says where. Fix that machine and press F again.' },
      { id: 'watch', text: 'Keep the website up for 60 seconds', action: 'resourceInfo', hint: 'Watch the server lights. If one fails, restart it (E) or switch on a spare.', help: 'Each web server handles about 420 requests per second. Press D at a server to see if it is overloaded.' }
    ],
    stars: ['Website back online', 'Stayed up through the failure (90 % or more answered)', 'Database kept private'],
    concepts: ['Load balancing', 'Horizontal scaling and redundancy', 'Private subnet', 'Request path: gateway → load balancer → servers → database']
  },
  {
    n: 2,
    id: 'holdTheLine',
    title: 'Hold the Line',
    theme: 'Firewalls',
    zone: 'security',
    scenario: 'The website is back, and attackers have noticed it. The firewall in front of the protected app lets everything in. Write rules that stop the attacks without locking out real visitors.',
    learn: [
      'A firewall checks each packet against its rules, from top to bottom.',
      'Allow only what is needed: anything no rule allows is denied.',
      'Too strict is also a failure: visitors and admins must still get in.'
    ],
    keys: ['openSecurity', 'execute'],
    objectives: [
      { id: 'reach', text: 'Go to the Firewall in the Security Zone', place: 'firewall', hint: 'Follow the arrows to the red gate in the Security Zone.', help: 'Press N for the campus map if you lose the way.' },
      { id: 'demo', text: 'Watch what gets through the open gate', hint: 'Stay near the gate: a test wave is on its way.', help: 'Green rings mean a packet passed, red bursts mean it was blocked.' },
      { id: 'console', text: 'Open the Firewall Console', action: 'openSecurity', hint: 'Press S, or E at the gate.', help: 'The console lists the rules. The first rule that matches a packet decides.' },
      { id: 'wave1', text: 'Hold wave 1: visitors in, attacks out', action: 'execute', hint: 'Change the rules, then press F to send wave 1.', help: 'Visitors use HTTPS (port 443) from the internet. The attacks come from the known-bad range.' },
      { id: 'wave2', text: 'Hold wave 2: admins log in with SSH', action: 'execute', hint: 'Admins connect with SSH (port 22) from the admin office. Press F for wave 2.', help: 'Brute-force attacks also use port 22, but from the known-bad range. Order matters: the first match decides.' },
      { id: 'wave3', text: 'Hold wave 3: someone tries the database', action: 'execute', hint: 'Should anyone on the internet reach the database port (3306)? Press F for wave 3.', help: 'Anything no rule allows is denied automatically, so you may not need a new rule at all.' }
    ],
    stars: ['All three waves held', 'Last wave perfect: every visitor in, every attack out', 'Lean rule set (4 rules or fewer)'],
    concepts: ['Firewall rules and first-match order', 'Default deny', 'Legitimate vs malicious traffic', 'Too permissive vs too restrictive']
  },
  {
    n: 3,
    id: 'leastPrivilege',
    title: 'Least Privilege',
    theme: 'Identity & access',
    zone: 'identity',
    scenario: 'The team grew fast and access was handed out carelessly. The Developer and the Intern can open everything, while the Auditor cannot do their job. Give everyone exactly what they need, then prove a stolen badge can do little harm.',
    learn: [
      'Authentication proves who you are; authorization decides what you may do.',
      'Least privilege: each identity gets only what its job needs.',
      'A stolen account can do everything its permissions allow.'
    ],
    keys: ['openSecurity', 'interact', 'execute'],
    objectives: [
      { id: 'reach', text: 'Go to the IAM Terminal in the Identity Zone', place: 'iam', hint: 'Follow the arrows to the purple Identity Zone.', help: 'Press N for the campus map if you lose the way.' },
      { id: 'review', text: 'Open the Identity & access console', action: 'openSecurity', hint: 'Press S and choose the Identity & access tab, or press E at a badge reader.', help: 'Pick an identity to see its jobs, its policies and what it can actually do.' },
      { id: 'jobs', text: 'Make sure everyone can do their job', action: 'execute', hint: 'Attach the policies each job needs, close the console and press F to run the work shift.', help: 'Every identity lists its jobs. The Auditor reads the logs; the Backup Service only reads.' },
      { id: 'drill', text: 'Run the stolen-badge drill', action: 'execute', hint: 'Press F: an attacker uses the Intern’s badge on every door.', help: 'The Intern only reads files. Remove FullAccess and attach just what each job needs.' }
    ],
    stars: ['Every job works and the stolen badge was contained', 'No one has FullAccess', 'Every identity has only what its job needs'],
    concepts: ['Identities and roles', 'Policies: allow, explicit deny, implicit deny', 'Authentication vs authorization', 'Least privilege and blast radius']
  }
]

/** Short shared texts. */
export const CHALLENGE_TEXT = {
  selectTitle: 'Challenges',
  selectSubtitle: 'Three hands-on missions in the same campus. Each one unlocks the next.',
  locked: (n) => `Complete Level ${n - 1} to unlock`,
  notPlayed: 'Not played yet',
  hintKey: 'Hold Tab for a hint',
  nudge: { title: 'Need a hint?', text: 'Hold Tab to see a hint for the current objective.' },
  started: (title) => ({ title: `Mission: ${title}`, text: 'Follow the arrows to your first objective.' }),
  exited: { title: 'Back in Free Roam', text: 'The campus is back the way you left it.' },
  restart: 'Mission restarted',
  objectiveDone: 'Objective complete',
  strikes: (left) => (left === 1 ? 'One more failed test ends the mission.' : `${left} more failed tests end the mission.`),
  completeTitle: 'Mission complete',
  failedTitle: 'Mission failed',
  noShame: 'Failing is part of learning: retry with what you found out.'
}

/** Level 1: the database network-access choice and its feedback. */
export const DB_ACCESS = {
  title: 'Database network access',
  question: 'Who should be able to connect to the database?',
  private: { label: 'Private', detail: 'Only the web servers can connect' },
  public: { label: 'Public', detail: 'Anyone on the internet can connect' },
  powerOff: 'Switch the database off',
  exposed: { title: 'Database exposed', text: 'Anyone on the internet can now try to break into it. Press E at the database to change who can connect.' },
  privateOk: { title: 'Database private', text: 'Only the web servers can reach it.' },
  configure: 'Network access'
}

/** Level 1 events. */
export const L1_TEXT = {
  twist: (name) => ({ title: `${name} failed!`, text: 'Its requests go to the other servers. Restart it (E) or switch on a spare.' }),
  watchStart: { title: 'Now keep it running', text: 'Real visitors are arriving. Keep 80 % or more of their requests answered for 60 seconds.' },
  progress: (left, pct) => `${Math.ceil(left)} s left · ${Math.round(pct)} % answered`,
  serversProgress: (n, need) => `${n} of ${need} web servers online`,
  fail: (pct) => `Only ${Math.round(pct)} % of requests were answered. With too few servers left, the rest were dropped. Bring a spare online sooner, or restart the failed one.`,
  good: (pct) => `${Math.round(pct)} % of requests were answered, even when a server failed.`,
  ok: (pct) => `${Math.round(pct)} % answered. React faster to a failure, or run a spare server before one fails.`,
  publicDb: 'The database was reachable from the internet. Keep it private: only the web servers need it.',
  privateDb: 'The database stayed private.'
}

/** Level 2 events. */
export const L2_TEXT = {
  demo: { title: 'Attack incoming', text: 'Watch the gate: with every port open, attacks walk right in.' },
  demoDone: (breaches) => ({ title: `${breaches} attacks got through`, text: 'Open the Firewall Console (S) and change the rules.' }),
  waveStart: (n) => ({ title: `Wave ${n} incoming`, text: 'Visitors and attackers are heading for the gate.' }),
  waveProgress: (n, legit, blocked) => `Wave ${n}: ${legit} visitors in · ${blocked} attacks blocked`,
  waveIdle: (n) => `Next: wave ${n} (press F)`,
  passed: (n, legit, blocked) => ({ title: `Wave ${n} held`, text: `${Math.round(legit)} % of visitors got in, ${Math.round(blocked)} % of attacks were blocked.` }),
  tooStrict: (pct, example) => `Too strict: only ${Math.round(pct)} % of visitors got in. ${example}`,
  tooOpen: (pct, example) => `Too open: only ${Math.round(pct)} % of attacks were blocked. ${example}`,
  waveFailed: (n) => `Wave ${n} not held`,
  waitWave: 'A wave is already on its way.'
}

/** Level 3 events. */
export const L3_TEXT = {
  shiftStart: { title: 'Work shift', text: 'Everyone walks to the doors their job needs.' },
  shiftOk: { title: 'Everyone can work', text: 'Every job was allowed. Now test a stolen badge (F).' },
  shiftFail: (list) => ({ title: 'Some jobs were refused', text: `${list}. Attach a policy that allows it, then press F again.` }),
  drillStart: { title: 'Stolen badge!', text: 'An attacker uses the Intern’s badge on every door.' },
  drillOk: { title: 'Badge contained', text: 'The stolen badge only opened what the Intern needs.' },
  drillFail: (list) => `The stolen badge opened ${list}. The Intern never needs that.`,
  changed: 'Policies changed: run the work shift again (F).',
  shiftProgress: (ok, total) => `${ok} of ${total} jobs allowed`,
  busy: 'Wait for the current test to finish.',
  jobsNeeded: 'Run the work shift first: everyone must still be able to work.'
}
