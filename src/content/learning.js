import { FUNCTIONS } from './wayfinding.js'

/**
 * Beginner explanations for the inspect card (Phase 11F, W): for each kind of object, in plain words —
 * what it is, what it does, why it matters, how to use it here, and what happens if it changes. The longer,
 * more technical text stays behind "More detail" (progressive disclosure). Vendor-neutral.
 */
export const LEARN = {
  gateway: {
    what: 'The campus front door to the internet.',
    does: FUNCTIONS.gateway + '.',
    why: 'Every visitor’s request enters here. If it is down, nothing behind it receives any traffic.',
    how: 'E switches it off and on · D shows live numbers · F sends a test request through it.',
    ifChanged: 'Switch it off and every request stops here: the whole campus goes quiet.'
  },
  loadBalancer: {
    what: 'A traffic director standing in front of the web servers.',
    does: FUNCTIONS.loadBalancer + '.',
    why: 'Spreading the requests keeps any one server from being overwhelmed, and a broken server is simply skipped.',
    how: 'E switches it off and on · D shows how busy it is · F sends a test request.',
    ifChanged: 'Switch it off and the servers sit idle: requests stop at the load balancer.'
  },
  server: {
    what: 'One web server, drawn as a row of racks, that runs the website.',
    does: FUNCTIONS.server + '.',
    why: 'More servers answer more requests at once; when one fails, the others take over.',
    how: 'E switches this server off and on · D shows its load · F sends a test request.',
    ifChanged: 'Switch one off and the load balancer sends its share to the others, which get busier.'
  },
  database: {
    what: 'Where the app keeps its records, such as accounts and orders.',
    does: FUNCTIONS.database + '.',
    why: 'Without it the website forgets everything. It sits in a private subnet the internet can’t reach.',
    how: 'E switches it off and on · D shows its activity · F sends a test request that reads it.',
    ifChanged: 'Switch it off and requests that need data fail. The replica keeps a copy, but in this simulation it does not take over.'
  },
  storage: {
    what: 'A large bucket for files: images, uploads and backups.',
    does: FUNCTIONS.storage + '.',
    why: 'Files are kept apart from the servers, so any server can fetch them and nothing is lost if a server fails.',
    how: 'E switches it off and on · D shows its activity.',
    ifChanged: 'Switch it off and pages lose their images and downloads.'
  },
  firewall: {
    what: 'A security checkpoint for network traffic.',
    does: FUNCTIONS.firewall + '.',
    why: 'Attacks are just traffic too: your rules decide what may reach the protected app.',
    how: 'E opens the Firewall Console (S works anywhere) · inside it, F sends a test wave.',
    ifChanged: 'Open a port too wide and attacks get through; block the wrong one and real visitors can’t.'
  },
  badge: {
    what: 'An identity check at a vault door.',
    does: FUNCTIONS.badge + '.',
    why: 'Each person should get only the access their job needs (least privilege).',
    how: 'E opens the Identity tab for this door, where you attach or remove policies.',
    ifChanged: 'Remove a needed policy and that person is denied; add too much and they can open doors they shouldn’t.'
  },
  terminal: {
    what: 'An information screen.',
    does: FUNCTIONS.terminal + '.',
    why: 'Each terminal explains one idea in a few sentences, right where you can see it working.',
    how: 'E reads it. Terminals you read count toward “Concepts discovered” (top right).',
    ifChanged: null
  },
  directory: {
    what: 'A campus directory.',
    does: FUNCTIONS.directory + '.',
    why: 'You never have to remember the way: pick a place and the arrows lead you there.',
    how: 'E opens the list of destinations. N opens the full campus map anywhere.',
    ifChanged: null
  }
}

/** Which LEARN entry an interactable uses. */
export function learnFor (target) {
  if (target.kind === 'resource') return LEARN[/^web\d$/.test(target.id) ? 'server' : target.id] ?? null
  if (target.kind === 'console') return LEARN.firewall
  return LEARN[target.kind] ?? null
}

/**
 * Why a test request was blocked, as the first sentence of the "Blocked at …" toast (moved here from
 * TrafficController in 11G.5: teaching text lives in content/).
 * @param {string} reason the simulation's reason ('offline', 'failed', 'no healthy servers', 'overloaded'…)
 */
export function blockedWhy (reason) {
  if (reason === 'no healthy servers') return 'No web server is online.'
  if (reason === 'overloaded') return 'The server was overloaded and dropped it.'
  return `It is ${reason}.`
}

/**
 * When a test request is blocked: what to do next (shown under the "what happened / why" line).
 * @param {string} reason the simulation's reason ('offline', 'failed', 'no healthy servers', 'overloaded'…)
 */
export function nextStepFor (reason) {
  if (reason === 'offline') return 'Fix: walk to it and press E to switch it back on.'
  if (reason === 'failed') return 'Fix: walk to it and press E to restart it.'
  if (reason === 'no healthy servers') return 'Fix: switch a web server back on (E at a rack row).'
  if (reason === 'overloaded') return 'Fix: switch on another web server to share the load.'
  return 'Fix: open the network view (A) to see where traffic stops.'
}

/**
 * A component failed by itself (not switched off by the player): why it matters + what to do (Phase 11F).
 * @param {string} name e.g. 'Web Server 2'
 */
export function failureHelp (name) {
  return `${name} stopped responding, so traffic now skips it. Walk to it and press E to restart it.`
}

/**
 * An attack reached the protected app: what happened, why, and how to fix it (Phase 11F).
 * @param {string} label the attack type, e.g. 'SQL injection'
 */
export function breachHelp (label) {
  return `${label} reached the app because a rule allowed it. Press S and block it, or narrow the allow rule.`
}

/**
 * Contextual key help in Free Roam (Phase 11F.6). Key names come from the bindings (content/controls.js).
 * @param {(action: string) => string} key label of an action's first key, e.g. key('moveForward') → '↑'
 */
export function keyHelpText (key) {
  const arrows = ['moveForward', 'moveBack', 'moveLeft', 'moveRight'].map(key).join(' ')
  const acts = ['inspect', 'toggleNetworkView', 'openSecurity', 'resourceInfo'].map(key).join(' ')
  return {
    wrongKeys: { title: `Move with the arrow keys ${arrows}`, text: `In FOUYE, ${acts} are action keys: inspect, network view, security and info.` },
    nothingHere: { title: 'Nothing to inspect here', text: 'Walk up to a glowing machine or screen: its name appears at the bottom, then press ' + key('inspect') + '.' }
  }
}
