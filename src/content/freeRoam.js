/**
 * Free Roam "first steps" (Phase 7.4): a short checklist in the HUD that teaches each verb once, in
 * plain words, for players who have never heard of cloud computing. Each step names the action whose
 * key is shown (from the live bindings) and the event that completes it.
 */
export const FIRST_STEPS = [
  { id: 'read', action: 'interact', text: 'Read a glowing info terminal' },
  { id: 'inspect', action: 'inspect', text: 'Inspect a cloud machine (gateway, load balancer, server…)' },
  { id: 'info', action: 'resourceInfo', text: 'Open its live info card' },
  { id: 'network', action: 'toggleNetworkView', text: 'Show the network view' },
  { id: 'probe', action: 'execute', text: 'Send a test request and follow it' },
  { id: 'reroute', action: 'interact', text: 'Switch a web server off and watch traffic reroute' }
]

export const FIRST_STEPS_DONE = { title: 'First steps complete', text: 'The campus is yours. Experiment freely.' }

/** Shown when Free Roam starts for a player who isn't taking the tutorial (GameFlow). */
export const FREE_ROAM_WELCOME = { title: 'Welcome to the Cloud Campus', text: 'Move with the arrow keys. N opens the campus map.' }
