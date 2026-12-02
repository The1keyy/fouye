import { Vector3 } from 'three'
import { InspectPanel } from '../ui/panels/InspectPanel.js'
import { Highlighter } from './Highlighter.js'
import { nearMiss, pickTarget } from './targeting.js'

const _forward = new Vector3()
const _flat = { x: 0, z: 0 }
const _pos = { x: 0, z: 0 }
const PROMPT_ID = 'interaction'

/**
 * Finds the object the player is near and facing, highlights it, shows its key prompts, and turns the
 * action keys into events. It doesn't know what a terminal or a server *does*: other systems listen.
 *
 *   E (interact)      → 'interact:use'          { id, kind, target }   (terminals, resources…)
 *   W (inspect)       → opens the inspect card + camera framing, emits 'interact:inspect' { id }
 *   D (resourceInfo)  → 'interact:resourceInfo' { target|null }       (the resource info card, 6.4)
 *   focus changes     → 'interact:focus' { id, kind } / 'interact:blur' { id }
 *
 * Single-press actions use `wasActionPressed`, so holding a key (key repeat) fires once. Runs only in
 * FREE_ROAM (Game registers it with the `gameplay` predicate); while a panel is open the player's
 * input is off (UIManager), so no action can fire and the prompt is hidden.
 */
export class InteractionSystem {
  /**
   * @param {object} opts
   * @param {import('three').Scene} opts.scene
   * @param {import('../core/InputManager.js').InputManager} opts.input
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {import('../ui/HUD.js').HUD} opts.hud
   * @param {import('../ui/UIManager.js').UIManager} opts.ui
   * @param {{ position: import('three').Vector3, orientation: import('three').Quaternion }} opts.player the PlayerController
   * @param {import('../player/ThirdPersonCamera.js').ThirdPersonCamera} opts.cameraRig
   * @param {typeof import('../config.js').config.interaction} opts.config
   * @param {Record<string, string[]>} opts.bindings
   * @param {Record<string, number>} opts.colors zone → color (highlight tint)
   */
  constructor ({ scene, input, events, hud, ui, player, cameraRig, config, bindings, colors }) {
    this.input = input
    this.events = events
    this.hud = hud
    this.ui = ui
    this.player = player
    this.cameraRig = cameraRig
    this.config = config
    /** @type {import('./Interactable.js').Interactable[]} */
    this.interactables = []
    /** @type {import('./Interactable.js').Interactable|null} */
    this.target = null
    this.highlighter = new Highlighter({ scene, colors, config: config.highlight })
    this.inspectPanel = new InspectPanel({ ui, bindings, onClosed: () => this.cameraRig.focusOn(null) })
    this._promptRevision = -1
    this._offs = [
      // Leaving play (quit to menu): drop the focus so nothing stays highlighted behind the menu.
      events.on('state:changed', ({ to }) => { if (to === 'MENU') this._setTarget(null) })
    ]
  }

  /** @param {import('./Interactable.js').Interactable} interactable */
  add (interactable) {
    this.interactables.push(interactable)
    return interactable
  }

  /** @param {string} id */
  get (id) {
    return this.interactables.find((it) => it.id === id) ?? null
  }

  /** @param {number} dt @param {number} elapsed */
  update (dt, elapsed) {
    this.highlighter.update(dt, elapsed)
    if (this.ui.isOpen) {
      this._hidePrompt()
      return
    }

    // Player's facing on the floor plane: the model's forward is −Z rotated by its orientation.
    _forward.set(0, 0, -1).applyQuaternion(this.player.orientation)
    const len = Math.hypot(_forward.x, _forward.z) || 1
    _flat.x = _forward.x / len
    _flat.z = _forward.z / len
    _pos.x = this.player.position.x
    _pos.z = this.player.position.z

    const next = pickTarget(this.interactables, _pos, _flat, this.target, this.config)
    if (next !== this.target) this._setTarget(next)
    this._syncPrompt()
    // Near-miss hint (audit X1): something is close but not targetable — say what to do, ~5×/s.
    this._hintTimer = (this._hintTimer ?? 0) - dt
    if (!this.target && this._hintTimer <= 0) {
      this._hintTimer = 0.2
      const miss = nearMiss(this.interactables, _pos, _flat, this.config)
      this.hud.setHint(miss ? hintText(miss) : null)
    }

    const t = this.target
    if (this.input.wasActionPressed('interact') && t?.verbs.interact) {
      this.events.emit('interact:use', { id: t.id, kind: t.kind, target: t })
    }
    if (this.input.wasActionPressed('inspect') && t?.verbs.inspect) this.inspect(t)
    if (this.input.wasActionPressed('resourceInfo')) this.events.emit('interact:resourceInfo', { target: t })
  }

  /**
   * Opens the inspect card for an object and frames it with the camera.
   * @param {import('./Interactable.js').Interactable} target
   */
  inspect (target) {
    this.cameraRig.focusOn(target.focus)
    this.inspectPanel.open(target)
    this.events.emit('interact:inspect', { id: target.id, kind: target.kind })
  }

  /** @param {import('../core/Debug.js').Debug} debug */
  addDebugControls (debug) {
    const f = debug.addFolder('Interaction')
    f.add(this.config, 'range', 0.5, 4, 0.1).name('range (m from edge)')
    f.add(this.config, 'minFacingDot', -1, 1, 0.05).name('min facing dot')
    f.add(this.config, 'stickiness', 0, 1, 0.05)
    this._debugView = { target: '—', count: this.interactables.length }
    f.add(this._debugView, 'target').listen().disable()
    f.add(this._debugView, 'count').name('interactables').listen().disable()
    f.close()
  }

  dispose () {
    this._offs.forEach((off) => off())
    this._hidePrompt()
    this.highlighter.dispose()
    this.inspectPanel.dispose()
  }

  /** @private */
  _setTarget (target) {
    const prev = this.target
    if (prev) this.events.emit('interact:blur', { id: prev.id })
    this.target = target
    this.highlighter.setTarget(target)
    this._promptRevision = -1
    if (target) this.events.emit('interact:focus', { id: target.id, kind: target.kind })
    else this._hidePrompt()
    if (this._debugView) {
      this._debugView.target = target?.name ?? '—'
      this._debugView.count = this.interactables.length
    }
  }

  /** Shows the target's prompts when it or its labels changed (no DOM work on other frames). @private */
  _syncPrompt () {
    const t = this.target
    if (!t || t.revision === this._promptRevision) return
    this.hud.showPrompt(PROMPT_ID, t.prompts(), { title: t.name })
    this._promptRevision = t.revision
  }

  /** @private */
  _hidePrompt () {
    this.hud.setHint?.(null)
    if (this._promptRevision === -1 && !this.hud.prompts.has(PROMPT_ID)) return
    this.hud.hidePrompt(PROMPT_ID)
    this._promptRevision = -1
  }
}

/** Plain-language near-miss hint for the action bar. */
function hintText ({ target, reason }) {
  const what = target.kind === 'terminal' ? 'info terminal' : target.name
  if (reason === 'front') return `Stand in front of the ${what}'s screen`
  if (reason === 'face') return `Turn toward the ${what}`
  return `Get closer to the ${what}`
}
