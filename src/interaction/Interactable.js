/**
 * Something in the world the player can walk up to and use: an info terminal, a server, a gateway…
 *
 * Pure data + small helpers (no three.js, no DOM), so the targeting rules are unit-testable in Node.
 * Positions are world meters on the floor plane (x, z); heights are y.
 *
 * Verbs (one key each, GAME_DESIGN §4.2): `interact` (E) acts, `inspect` (W) explains,
 * `resourceInfo` (D) monitors. An interactable lists only the verbs it supports, so the HUD prompt
 * never advertises a key that does nothing here.
 */
export class Interactable {
  /**
   * @param {object} opts
   * @param {string} opts.id unique id (terminal id or resource id)
   * @param {'terminal'|'resource'} opts.kind
   * @param {string} opts.name display name ("Load balancer")
   * @param {string} [opts.zone] zone id (colors the highlight)
   * @param {number} opts.x
   * @param {number} opts.z
   * @param {number} [opts.footprint] radius of the object's base (m): reach is measured from its edge
   * @param {number} [opts.range] how close to the edge the player must be (m); default from config
   * @param {number} [opts.markerHeight] where the highlight marker floats (m)
   * @param {{ x: number, y: number, z: number }} [opts.focus] what the camera frames on inspect
   * @param {{ x: number, z: number, minDot?: number } | null} [opts.front] usable only from this side
   *   (unit direction the screen faces); null = from anywhere
   * @param {{ interact?: string, inspect?: boolean, resourceInfo?: boolean }} opts.verbs prompt labels
   * @param {{ title: string, subtitle?: string, text: string }} [opts.inspectInfo] the W card
   * @param {string} [opts.purpose] one-line function shown under its name in the action bar (Phase 11C)
   */
  constructor ({ id, kind, name, zone = 'neutral', x, z, footprint = 0.4, range = null, markerHeight = 2.2, focus = null, front = null, verbs, inspectInfo = null, purpose = '' }) {
    this.id = id
    this.kind = kind
    this.name = name
    this.zone = zone
    this.x = x
    this.z = z
    this.footprint = footprint
    this.range = range
    this.markerHeight = markerHeight
    this.focus = focus ?? { x, y: markerHeight * 0.6, z }
    this.front = front
    this.verbs = { inspect: true, resourceInfo: false, ...verbs }
    this.inspectInfo = inspectInfo ?? { title: name, text: '' }
    /** What it is for, in one beginner-friendly line ("Distributes traffic across servers"). */
    this.purpose = purpose
    /** Live state badge for the action bar, e.g. { kind: 'success', label: 'Online' } (null = none). */
    this.status = null
    /** Bumped whenever the prompt labels change, so the HUD re-renders only then. */
    this.revision = 0
    this._prompts = null
  }

  /** Changes the E label (e.g. "Power off" → "Power on") and invalidates the cached prompt. */
  setInteractLabel (label) {
    if (this.verbs.interact === label) return
    this.verbs.interact = label
    this.revision++
    this._prompts = null
  }

  /** Changes the live status badge (re-renders the action bar only when it actually changed). */
  setStatus (kind, label) {
    if (this.status?.kind === kind && this.status?.label === label) return
    this.status = kind ? { kind, label } : null
    this.revision++
  }

  /**
   * HUD prompt entries for this object, in key order E, W, D. Cached until the labels change
   * (called every frame while focused: no per-frame allocation).
   * @returns {{ action: string, text: string }[]}
   */
  prompts () {
    if (this._prompts) return this._prompts
    const list = []
    if (this.verbs.interact) list.push({ action: 'interact', text: this.verbs.interact })
    if (this.verbs.inspect) list.push({ action: 'inspect', text: 'Inspect' })
    if (this.verbs.resourceInfo) list.push({ action: 'resourceInfo', text: 'Info' })
    this._prompts = list
    return list
  }
}
