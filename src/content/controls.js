/**
 * Controls guide content: the single source for every on-screen description of the controls
 * (the Phase 2 hint now, the menu's controls guide in Phase 5, interaction prompts in Phase 6).
 * Key labels are derived from the live bindings, so rebinding a key updates every guide.
 *
 * `available` marks controls whose behavior exists. Set it to true in the task that implements the
 * action (see the phase notes in config.input.bindings), so the game never advertises a dead key.
 */
export const CONTROL_GROUPS = [
  {
    id: 'movement',
    title: 'Movement (right hand)',
    controls: [
      { actions: ['moveForward', 'moveLeft', 'moveBack', 'moveRight'], label: 'Move (camera-relative)', type: 'hold', available: true },
      { actions: ['sprint'], label: 'Sprint', type: 'hold', available: true },
      { actions: ['jump'], label: 'Jump', type: 'press', available: true }
    ]
  },
  {
    id: 'camera',
    title: 'Camera (left hand)',
    controls: [
      { actions: ['cameraLeft'], label: 'Rotate camera left', type: 'hold', available: true },
      { actions: ['cameraRight'], label: 'Rotate camera right', type: 'hold', available: true },
      { actions: ['zoomIn'], label: 'Zoom in (hold)', type: 'hold', available: true },
      { actions: ['zoomOut'], label: 'Zoom out (hold)', type: 'hold', available: true },
      { actions: ['tiltUp'], label: 'Tilt camera up (hold)', type: 'hold', available: true },
      { actions: ['tiltDown'], label: 'Tilt camera down (hold)', type: 'hold', available: true },
      { actions: ['overview'], label: 'Overview: elevated view of the campus (press again to return)', type: 'press', available: true },
      { actions: ['cameraReset'], label: 'Reset camera to your chosen view', type: 'press', available: true },
      { keys: ['Mouse'], label: 'Orbit camera (optional: click the view first)', type: 'hold', available: true },
      { keys: ['Wheel'], label: 'Zoom', type: 'hold', available: true }
    ]
  },
  {
    id: 'actions',
    title: 'Actions (left hand)',
    controls: [
      { actions: ['inspect'], label: 'Inspect nearby infrastructure', type: 'press', available: true },
      { actions: ['interact'], label: 'Interact with nearby object', type: 'press', available: true },
      { actions: ['toggleNetworkView'], label: 'Toggle network view (labels + legend)', type: 'press', available: true },
      { actions: ['openSecurity'], label: 'Open the Security Console (firewall + identity)', type: 'press', available: true },
      { actions: ['resourceInfo'], label: 'Display resource information', type: 'press', available: true },
      { actions: ['execute'], label: 'Send a test network request', type: 'press', available: true }
    ]
  },
  {
    id: 'interface',
    title: 'Interface',
    controls: [
      { actions: ['objectives'], label: 'Mission objectives and hints (hold, in a challenge)', type: 'hold', available: true },
      { actions: ['pause'], label: 'Pause / resume / close panel', type: 'press', available: true },
      { actions: ['campusMap'], label: 'Full campus map (zoom, pan, choose where to go)', type: 'press', available: true },
      { actions: ['confirm'], label: 'Tutorial: next (information steps)', type: 'press', available: true },
      { actions: ['back'], label: 'Tutorial: back', type: 'press', available: true },
      { actions: ['mute'], label: 'Mute / unmute audio', type: 'press', available: false }
    ]
  }
]

const LABELS = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Space: 'Space',
  ShiftLeft: 'Shift',
  ShiftRight: 'Shift',
  ControlLeft: 'Ctrl',
  ControlRight: 'Ctrl',
  AltLeft: 'Alt',
  AltRight: 'Alt',
  Escape: 'Esc',
  Tab: 'Tab',
  Enter: 'Enter',
  Backspace: '⌫'
}

/**
 * Human-readable label for a KeyboardEvent.code ('KeyE' → 'E', 'ArrowUp' → '↑', 'Digit1' → '1').
 * @param {string} code
 */
export function keyLabel (code) {
  if (LABELS[code]) return LABELS[code]
  if (code.startsWith('Key')) return code.slice(3)
  if (code.startsWith('Digit')) return code.slice(5)
  return code
}

/**
 * Resolves the guide against the current bindings.
 * @param {Record<string, string[]>} bindings action → key codes
 * @param {{ availableOnly?: boolean }} [options]
 * @returns {{ id: string, title: string, controls: { keys: string[], label: string, type: string, available: boolean }[] }[]}
 */
export function resolveControls (bindings, { availableOnly = false } = {}) {
  return CONTROL_GROUPS.map((group) => ({
    id: group.id,
    title: group.title,
    controls: group.controls
      .filter((c) => !availableOnly || c.available)
      .map((c) => ({
        keys: c.keys ?? unique(c.actions.flatMap((action) => (bindings[action] ?? []).map(keyLabel))),
        label: c.label,
        type: c.type,
        available: c.available
      }))
  })).filter((group) => group.controls.length > 0)
}

/**
 * Short prompt for an action, e.g. promptFor(bindings, 'interact', 'Open console') → '[E] Open console'.
 * Used by the HUD interaction prompts (Phase 6).
 */
export function promptFor (bindings, action, text) {
  const keys = unique((bindings[action] ?? []).map(keyLabel))
  return `[${keys.join('/')}] ${text}`
}

function unique (list) {
  return [...new Set(list)]
}
