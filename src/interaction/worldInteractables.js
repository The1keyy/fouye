import { ZONE_NAMES } from '../content/zones.js'
import { FUNCTIONS } from '../content/wayfinding.js'
import { Interactable } from './Interactable.js'

/** Terminal geometry (matches WorldKit.terminal): pedestal radius, screen height. */
const TERMINAL = { footprint: 0.4, screenY: 1.25, markerHeight: 2.05 }

/**
 * Info terminals from the world's anchors (WorldKit.terminal records id, zone, title, position, yaw).
 * Each is usable only from its screen side (`front`), like a real kiosk.
 * @param {{ id: string, zone: string, title: string, position: { x: number, z: number }, yaw: number }[]} anchors
 * @param {Record<string, { title: string, summary: string }>} [content] terminal text by id (6.2)
 * @returns {Interactable[]}
 */
export function createTerminalInteractables (anchors, content = {}) {
  return anchors.map((a) => {
    const fx = Math.sin(a.yaw)
    const fz = Math.cos(a.yaw)
    const entry = content[a.id]
    const title = entry?.title ?? a.title
    return new Interactable({
      id: a.id,
      kind: 'terminal',
      name: title,
      zone: a.zone,
      x: a.position.x,
      z: a.position.z,
      footprint: TERMINAL.footprint,
      markerHeight: TERMINAL.markerHeight,
      focus: { x: a.position.x + fx * 0.05, y: TERMINAL.screenY, z: a.position.z + fz * 0.05 },
      front: { x: fx, z: fz, minDot: 0 },
      verbs: { interact: 'Read terminal', inspect: true },
      purpose: `Info terminal · ${FUNCTIONS.terminal}`,
      inspectInfo: {
        title,
        subtitle: `Info terminal · ${ZONE_NAMES[a.zone] ?? a.zone}`,
        text: entry?.summary ?? 'An info terminal. Read it to learn the concept behind what you see around it.'
      }
    })
  })
}
