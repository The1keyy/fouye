import { keyLabel, promptFor } from '../content/controls.js'
import { el } from './panels/Panel.js'

/**
 * In-game heads-up display (HTML overlay). Visible only while playing (FREE_ROAM; CHALLENGE later).
 *
 *  - key prompts (bottom center): `showPrompt(id, [{ action, text }])` → "[E] Open console"; key labels
 *    come from the live bindings via content/controls.js, so rebinding updates them. Phase 6 uses this.
 *  - toasts (bottom left): `toast(text, { kind, duration })`, or emit 'hud:toast' { text, kind, duration }
 *  - crosshair (center): subtle; brighter while the mouse is captured for mouse look
 *  - objectives (top left): `setObjectives([{ text, done }])`, hidden when empty (Phase 10)
 *  - discovery counter (top right): "Concepts discovered 3/16" (Free Roam; 'terminal:discovered')
 *  - compact controls strip (bottom right), generated from the bindings
 */
export class HUD {
  /**
   * @param {object} opts
   * @param {HTMLElement} opts.root UI overlay root (#ui-root)
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {Record<string, string[]>} opts.bindings action → key codes
   * @param {{ maxToasts: number, toastDuration: number }} opts.config
   */
  constructor ({ root, events, bindings, config }) {
    this.events = events
    this.bindings = bindings
    this.config = config
    this.toasts = []
    this.prompts = new Map()

    this.el = el('div', 'hud')
    this.el.hidden = true
    this.crosshair = el('div', 'hud-crosshair')
    this.objectives = el('section', 'hud-objectives')
    this.objectives.hidden = true
    this.promptBar = el('div', 'hud-prompts')
    this.promptBar.setAttribute('aria-live', 'polite')
    this.toastStack = el('div', 'hud-toasts')
    this.toastStack.setAttribute('aria-live', 'polite')
    this.strip = buildControlsStrip(bindings)
    this.discovery = el('div', 'hud-discovery')
    this.discovery.hidden = true
    this.discovery.setAttribute('aria-live', 'polite')
    this.discoveryCount = el('strong', 'hud-discovery__count', '0/0')
    this.discovery.append(el('span', 'hud-discovery__label', 'Concepts discovered'), this.discoveryCount)
    this.el.append(this.crosshair, this.objectives, this.discovery, this.promptBar, this.toastStack, this.strip)
    root.append(this.el)

    this._offs = [
      events.on('state:changed', ({ to }) => this.setVisible(to === 'FREE_ROAM' || to === 'CHALLENGE')),
      events.on('input:pointerlock', ({ locked }) => this.el.classList.toggle('is-locked', locked)),
      events.on('hud:toast', ({ text, kind, duration }) => this.toast(text, { kind, duration })),
      events.on('terminal:discovered', ({ id, count, total }) => this.setDiscovery(count, total, id !== null))
    ]
  }

  setVisible (visible) {
    this.el.hidden = !visible
  }

  /**
   * Shows (or replaces) a group of key prompts.
   * @param {string} id owner of the prompt group (e.g. the interactable's id)
   * @param {{ action: string, text: string }[]} entries
   */
  showPrompt (id, entries) {
    this.prompts.set(id, entries)
    this._renderPrompts()
  }

  hidePrompt (id) {
    if (this.prompts.delete(id)) this._renderPrompts()
  }

  /**
   * Shows a short notification.
   * @param {string} text
   * @param {{ kind?: 'info'|'success'|'warning'|'danger', duration?: number }} [opts]
   */
  toast (text, { kind = 'info', duration = this.config.toastDuration } = {}) {
    const node = el('div', `hud-toast hud-toast--${kind}`, text)
    this.toastStack.append(node)
    requestAnimationFrame(() => node.classList.add('is-in'))
    this.toasts.push({ node, life: duration })
    while (this.toasts.length > this.config.maxToasts) this._removeToast(this.toasts[0])
    return node
  }

  /**
   * @param {{ text: string, done?: boolean }[]} list a leading "[E] " in a text is shown as a key cap
   * @param {string} [title]
   */
  setObjectives (list, title = 'Objectives') {
    this.objectives.replaceChildren()
    this.objectives.hidden = list.length === 0
    if (!list.length) return
    this.objectives.append(el('h2', 'hud-objectives__title', title))
    const ul = el('ul')
    for (const o of list) {
      const li = el('li', o.done ? 'is-done' : '')
      const m = o.text.match(/^\[(.+?)\] (.*)$/)
      if (m) li.append(el('kbd', '', m[1]), document.createTextNode(' ' + m[2]))
      else li.textContent = o.text
      ul.append(li)
    }
    this.objectives.append(ul)
  }

  /**
   * Updates the discovery counter (shown once a total is known).
   * @param {number} count
   * @param {number} total
   * @param {boolean} [celebrate] briefly highlight the counter (a new discovery)
   */
  setDiscovery (count, total, celebrate = false) {
    this.discovery.hidden = total === 0
    this.discoveryCount.textContent = `${count}/${total}`
    this.discovery.classList.toggle('is-complete', total > 0 && count === total)
    if (celebrate) {
      this.discovery.classList.remove('is-bump')
      void this.discovery.offsetWidth // restart the CSS animation
      this.discovery.classList.add('is-bump')
    }
  }

  /** Ages toasts (frame-time based, so they also pause with the game loop's dt). */
  update (dt) {
    for (const t of [...this.toasts]) {
      t.life -= dt
      if (t.life <= 0) this._removeToast(t)
    }
  }

  dispose () {
    this._offs.forEach((off) => off())
    this.el.remove()
  }

  /** @private */
  _removeToast (t) {
    this.toasts.splice(this.toasts.indexOf(t), 1)
    t.node.classList.remove('is-in')
    t.node.classList.add('is-out')
    setTimeout(() => t.node.remove(), 300)
  }

  /** @private */
  _renderPrompts () {
    this.promptBar.replaceChildren()
    for (const entries of this.prompts.values()) {
      for (const { action, text } of entries) {
        const [, keys, label] = promptFor(this.bindings, action, text).match(/^\[(.*)\] (.*)$/)
        const item = el('div', 'hud-prompt')
        for (const k of keys.split('/')) item.append(el('kbd', '', k))
        item.append(el('span', '', label))
        this.promptBar.append(item)
      }
    }
  }
}

/** Bottom-right reminder of the essential controls (labels from the bindings). */
function buildControlsStrip (bindings) {
  const strip = el('p', 'hud-strip')
  const keys = (...actions) => [...new Set(actions.flatMap((a) => (bindings[a] ?? []).map(keyLabel)))]
  for (const [actions, label] of [
    [['moveForward', 'moveBack', 'moveLeft', 'moveRight'], 'move'],
    [['sprint'], 'sprint'],
    [['jump'], 'jump'],
    [['cameraLeft', 'cameraRight'], 'camera'],
    [['cameraReset'], 'reset'],
    [['pause'], 'menu']
  ]) {
    const part = el('span', 'hud-strip__part')
    for (const k of keys(...actions)) part.append(el('kbd', '', k))
    part.append(document.createTextNode(' ' + label))
    strip.append(part)
  }
  return strip
}
