/**
 * Owns the stack of open UI panels (menus, dialogs, consoles) and hands control between the
 * game and the UI:
 *  - while ANY panel is open, gameplay input is disabled (InputManager.setEnabled(false)): the
 *    player stops, held keys are released, and the browser's own keyboard behavior (Tab, Enter,
 *    Space, arrows) works again inside the menus;
 *  - opening a panel releases a captured mouse (pointer lock) so the cursor can click buttons;
 *  - Esc closes the top panel (or calls its own `onEscape`, e.g. the pause menu resumes the game);
 *  - when the last panel closes, gameplay input comes back — but only if gameplay is active
 *    (`setGameplayActive`), so closing a settings panel inside the main menu doesn't start the game.
 *
 * Panels are objects with `id`, `show()`, `hide()` and optionally `onEscape()`, `onClosed()`,
 * `closable` (see ui/panels/Panel.js). The key target is injectable for Node tests.
 */
/** Elements whose focus / activation gets interface feedback. */
const CONTROL = 'button, select, input, [role="button"], [role="tab"], summary'

export class UIManager {
  /**
   * @param {object} opts
   * @param {HTMLElement|null} opts.root element panels are mounted into (#ui-root)
   * @param {import('../core/InputManager.js').InputManager} opts.input
   * @param {import('../core/EventBus.js').EventBus} [opts.events] emits 'panel:open' / 'panel:close' { id },
   *   'ui:navigate' { id } (focus moved) and 'ui:activate' { id, kind } (a control was used)
   * @param {EventTarget} [opts.keyTarget=window]
   */
  constructor ({ root, input, events = null, keyTarget = globalThis.window }) {
    this.root = root
    this.input = input
    this.events = events
    this.keyTarget = keyTarget
    /** @type {Array<{ id: string, show: Function, hide: Function }>} */
    this.stack = []
    this.gameplayActive = false
    this._onKeyDown = (e) => {
      if (e.code !== 'Escape' || this.stack.length === 0) return
      e.preventDefault?.()
      const top = this.top
      if (top.onEscape) top.onEscape()
      else if (top.closable !== false) this.close(top)
    }
    keyTarget.addEventListener('keydown', this._onKeyDown)
    // Interface feedback for the audio (Phase 12): focus moving between controls and a control being activated
    // (click, or Enter/Space on a focused button). Only announced while a panel is open; audio reacts to the events.
    this._onFocus = (e) => { if (this.stack.length && e.target?.matches?.(CONTROL)) this.events?.emit('ui:navigate', { id: this.top.id }) }
    this._onClick = (e) => {
      const c = this.stack.length ? e.target?.closest?.(CONTROL) : null
      if (c && !c.disabled && c.type !== 'range') this.events?.emit('ui:activate', { id: this.top.id, kind: c.type === 'checkbox' || c.type === 'radio' ? 'toggle' : 'button' })
    }
    root?.addEventListener('focusin', this._onFocus)
    root?.addEventListener('click', this._onClick)
  }

  /** The panel on top of the stack (or null). */
  get top () {
    return this.stack[this.stack.length - 1] ?? null
  }

  get isOpen () {
    return this.stack.length > 0
  }

  /** @param {string} id */
  isShowing (id) {
    return this.stack.some((p) => p.id === id)
  }

  /**
   * Opens a panel on top of the stack (no-op if it is already open).
   * @param {object} panel
   */
  open (panel) {
    if (this.stack.includes(panel)) return panel
    this.top?.blur?.()
    if (panel.mount && this.root) panel.mount(this.root)
    this.stack.push(panel)
    this.input.setEnabled(false)
    this.input.exitPointerLock() // the cursor is needed for clicking
    panel.show()
    this._syncOpenFlag()
    this.events?.emit('panel:open', { id: panel.id })
    return panel
  }

  /**
   * Closes a panel (default: the top one). Panels above it are closed too.
   * @param {object} [panel]
   */
  close (panel = this.top) {
    const i = this.stack.indexOf(panel)
    if (i < 0) return
    const closing = this.stack.splice(i)
    for (const p of closing.reverse()) {
      p.hide()
      p.onClosed?.()
      this.events?.emit('panel:close', { id: p.id })
    }
    if (this.stack.length > 0) this.top.focus?.()
    else if (this.gameplayActive) this.input.setEnabled(true)
    this._syncOpenFlag()
  }

  /**
   * `data-panel-open` on <html> while any panel is open: the HUD hides the gameplay key strip, whose keys don't
   * apply then (a docked inspect card used to cover half of it at 1280×720, K76).
   * @private
   */
  _syncOpenFlag () {
    globalThis.document?.documentElement.toggleAttribute('data-panel-open', this.stack.length > 0)
  }

  /** Closes every panel. */
  closeAll () {
    if (this.stack.length) this.close(this.stack[0])
  }

  /**
   * Tells the manager whether the game is in a playable state (FREE_ROAM / CHALLENGE). Input is
   * enabled only when gameplay is active AND no panel is open.
   */
  setGameplayActive (active) {
    this.gameplayActive = active
    this.input.setEnabled(active && this.stack.length === 0)
  }

  dispose () {
    this.keyTarget.removeEventListener('keydown', this._onKeyDown)
    this.root?.removeEventListener('focusin', this._onFocus)
    this.root?.removeEventListener('click', this._onClick)
    for (const p of this.stack) p.hide()
    this.stack = []
  }
}
