/**
 * First-time tutorial (Phase 11F): one action at a time, in plain words. Each step has a short objective, the
 * keys it needs (actions resolved from the live bindings), and a hint shown if the player seems stuck.
 *
 *   kind 'info'    read, then Enter (or the Next button) to continue; Backspace / Back returns
 *   kind 'action'  completes by itself when the game detects the action (modes/Tutorial.js)
 */
export const TUTORIAL_STEPS = [
  { id: 'welcome', kind: 'info', title: 'Welcome to FOUYE', text: 'You are a cloud engineer on a campus where you can walk inside the cloud, watch its traffic and configure its defenses.' },
  { id: 'campus', kind: 'info', title: 'UMass Boston Plaza', text: 'The blue Beacon in the middle is your landmark. Every path starts here, so you can always find your way back.' },
  { id: 'move', kind: 'action', title: 'Walk', text: 'Walk a few steps with the arrow keys. Hold Shift to run.', actions: ['moveForward', 'moveLeft', 'moveBack', 'moveRight'], hint: 'Use the four arrow keys (W A S D are action keys in FOUYE).' },
  { id: 'jump', kind: 'action', title: 'Jump', text: 'Press Space to jump.', actions: ['jump'], hint: 'Tap Space once.' },
  { id: 'rotate', kind: 'action', title: 'Turn the camera', text: 'Hold Q or R to swing the camera around you.', actions: ['cameraLeft', 'cameraRight'], hint: 'Hold Q (left) or R (right) for a second.' },
  { id: 'zoom', kind: 'action', title: 'Zoom', text: 'Hold Z to zoom in or X to zoom out.', actions: ['zoomIn', 'zoomOut'], hint: 'Hold Z or X for a moment; the mouse wheel works too.' },
  { id: 'tilt', kind: 'action', title: 'Tilt', text: 'Hold T or G to tilt the camera up or down.', actions: ['tiltUp', 'tiltDown'], hint: 'Hold T (up) or G (down).' },
  { id: 'overview', kind: 'action', title: 'Overview', text: 'Press V for an overview of the campus, then V again to come back.', actions: ['overview'], hint: 'V shows the campus from above; V again returns to your view.' },
  { id: 'map', kind: 'action', title: 'Minimap and campus map', text: 'The minimap (top right) shows where you are. Press N to open the full campus map, then N again to close it.', actions: ['campusMap'], hint: 'N opens the map; N or Esc closes it.' },
  { id: 'navigate', kind: 'action', title: 'Follow the arrows', text: 'Arrows on the floor now lead to the Load Balancer. Follow them until you arrive.', hint: 'Look for the glowing arrows and the marker with the distance. Q/R turn the camera to find them.' },
  { id: 'inspect', kind: 'action', title: 'Inspect it', text: 'Face the Load Balancer and press W to see what it is.', actions: ['inspect'], hint: 'Stand close, face the tower (the bar at the bottom names it), then press W.' },
  { id: 'function', kind: 'info', title: 'What a load balancer does', text: 'Every request that comes in through the gateway reaches it first. It spreads them across the web servers, so no single server is overwhelmed.' },
  { id: 'request', kind: 'action', title: 'Send a test request', text: 'Press F to send a test request into the campus.', actions: ['execute'], hint: 'F works anywhere while you play.' },
  { id: 'result', kind: 'action', title: 'Watch it travel', text: 'Follow the gold packet: gateway, load balancer, a web server, the database, and back. Wait for the result.', hint: 'The result appears bottom left in a few seconds.' },
  { id: 'results', kind: 'info', title: 'Answered or blocked', text: 'Answered (✓) means every machine on the path worked. Blocked (✕) says where it stopped and why, so you know what to fix.' },
  { id: 'freeRoam', kind: 'info', title: 'Explore on your own', text: 'You are ready. Press N to open the campus map and go anywhere; the first-steps list (top left) suggests what to try next.' }
]

/** Small feedback lines shown when an action step is completed. */
export const TUTORIAL_PRAISE = ['Nice!', 'Got it!', 'Well done!', 'Perfect!']

export const TUTORIAL_TEXT = {
  wrongKeys: 'Move with the arrow keys — W A S D are action keys in FOUYE.',
  navOff: 'Navigation help is off: follow the signs to the Load Balancer (west of the plaza).',
  overviewBack: 'Now press V again to come back.',
  mapClose: 'Now press N (or Esc) to close the map.'
}
