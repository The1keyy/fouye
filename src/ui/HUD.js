import { keyLabel, promptFor } from '../content/controls.js'
import { keyCap, STATUS, statusBadge } from './components.js'
import { el } from './panels/Panel.js'

/** Default notification lifetimes by severity (s): problems stay longer than confirmations. */
const LIFE = { info: 3.5, success: 4, warning: 6, danger: 6.5 }
const LOG_SIZE = 30
const CONFIRM_TIME = 2.5 // s a routine confirmation stays in the action bar

/**
 * In-game heads-up display (HTML overlay). Visible only while playing (FREE_ROAM; CHALLENGE later).
 *
 *  - key prompts (bottom center): `showPrompt(id, [{ action, text }])` → "[E] Open console"; key labels
 *    come from the live bindings via content/controls.js, so rebinding updates them. Phase 6 uses this.
 *  - notifications (bottom left, max 2): `toast(text, { kind, title, duration, routine })`, or emit
 *    'hud:toast' { title, text, kind, duration, routine, tag }. Each has a severity icon, a short title and one
 *    line. `routine` messages (results of the player's own action) skip the pop-up and only go to the
 *    activity log (`log`, shown from the pause menu); 'hud:activity' lets the action bar confirm them.
 *  - crosshair (center): subtle; brighter while the mouse is captured for mouse look
 *  - objectives (top left): `setObjectives([{ text, done }])`, hidden when empty (Phase 10)
 *  - status area (top right): location + route (ui/LocationHud.js) and the discovery counter
 *    "Concepts discovered 3/16" in one card; the resource card (D) stacks below it (`status` column)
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
    this._compact = { network: false, overview: false }
    this.prompts = new Map()
    /** Recent notifications, newest first (the pause menu's Activity log). */
    this.log = []

    this.el = el('div', 'hud')
    this.el.hidden = true
    this.crosshair = el('div', 'hud-crosshair')
    this.objectives = el('section', 'hud-objectives')
    this.objectives.hidden = true
    // ActionBar (bottom center, DESIGN_SYSTEM §4): what you're facing, the verbs that work on it right
    // now, a near-miss hint, and brief confirmations of your own routine actions.
    this.actionBar = el('div', 'hud-actionbar')
    this.confirm = el('div', 'hud-actionbar__confirm')
    this.confirm.hidden = true
    this.targetName = el('div', 'hud-actionbar__target')
    this.targetName.hidden = true
    this.purpose = el('div', 'hud-actionbar__purpose')
    this.purpose.hidden = true
    this.promptBar = el('div', 'hud-prompts')
    this.hint = el('div', 'hud-actionbar__hint')
    this.hint.hidden = true
    this.actionBar.append(this.confirm, this.targetName, this.purpose, this.promptBar, this.hint)
    this.actionBar.setAttribute('aria-live', 'polite')
    this._confirmLife = 0
    this.toastStack = el('div', 'hud-toasts') // each notification has role=status/alert (no double announcement)
    this.strip = buildControlsStrip(bindings)
    this.discovery = el('div', 'hud-discovery')
    this.discovery.hidden = true
    this.discovery.setAttribute('aria-live', 'polite')
    this.discoveryCount = el('strong', 'hud-discovery__count', '0/0')
    this.discovery.append(el('span', 'hud-discovery__label', 'Concepts discovered'), this.discoveryCount)
    // Status area (top right, Phase 11C): one card for "where am I / where am I going / progress" (the
    // location rows are added by ui/LocationHud.js), and below it the live resource card when open. A
    // column, so the pieces stack instead of overlapping.
    this.status = el('div', 'hud-status')
    this.statusCard = el('div', 'hud-status__card')
    this.statusCard.append(this.discovery)
    this.status.append(this.statusCard)
    this.el.append(this.crosshair, this.objectives, this.status, this.actionBar, this.toastStack, this.strip)
    root.append(this.el)

    this._offs = [
      events.on('state:changed', ({ to }) => this.setVisible(to === 'FREE_ROAM' || to === 'CHALLENGE')),
      events.on('input:pointerlock', ({ locked }) => this.el.classList.toggle('is-locked', locked)),
      events.on('hud:toast', ({ text, kind, duration, title, routine, tag }) => this.toast(text, { kind, duration, title, routine, tag })),
      events.on('terminal:discovered', ({ id, count, total }) => this.setDiscovery(count, total, id !== null)),
      events.on('camera:mode', ({ mode }) => {
        this.setToggle('overview', mode === 'overview')
        this._compact.overview = mode === 'overview' // the overview indicator needs the top (Phase 11G, G5)
        this._syncCompact()
      }),
      events.on('network:view', ({ visible }) => {
        this.setToggle('toggleNetworkView', visible)
        // Progressive disclosure: the legend needs the left side, so the guide shrinks to one line.
        this._compact.network = visible
        this._syncCompact()
      })
    ]
  }

  setVisible (visible) {
    this.el.hidden = !visible
  }

  /**
   * Shows (or replaces) the verbs for what the player is facing.
   * @param {string} id owner of the prompt group (e.g. the interaction system)
   * @param {{ action: string, text: string }[]} entries
   * @param {{ title?: string, purpose?: string, status?: { kind: string, label: string } | null, available?: boolean }} [opts]
   *   the target's name, its one-line function and live status (shown above the verbs); `available: false`
   *   dims the keys (it's there, but not usable from where you stand — the hint says why)
   */
  showPrompt (id, entries, { title = '', purpose = '', status = null, available = true } = {}) {
    this.prompts.set(id, { entries, title, purpose, status, available })
    this.setHint(null)
    this._renderPrompts()
  }

  hidePrompt (id) {
    if (this.prompts.delete(id)) this._renderPrompts()
  }

  /** Near-miss hint under the action bar ("Turn toward the Load Balancer"), or null to clear. */
  setHint (text) {
    if ((this.hint.textContent || null) === text) return
    this.hint.textContent = text ?? ''
    this.hint.hidden = !text
  }

  /** Marks a global toggle as on/off in the help strip (e.g. the network view). Audit X4. */
  setToggle (action, on) {
    this.strip.querySelector(`[data-action="${action}"]`)?.classList.toggle('is-on', on)
  }

  /**
   * Shows a notification (DESIGN_SYSTEM §4, Notification v2): severity icon + short title + one line.
   * Max `config.maxToasts` visible; when full, the oldest info/success makes room before any warning.
   * @param {string} text one line (≤ 80 characters)
   * @param {{ kind?: 'info'|'success'|'warning'|'danger', title?: string, duration?: number, routine?: boolean }} [opts]
   */
  toast (text, { kind = 'info', title = '', duration, routine = false, tag = null } = {}) {
    this.log.unshift({ kind, title, text, at: Date.now() })
    if (this.log.length > LOG_SIZE) this.log.length = LOG_SIZE
    this.events.emit('hud:activity', { kind, title, text, routine })
    if (routine) {
      // Your own action: confirm it briefly where you're looking (the action bar), no pop-up.
      this.confirm.replaceChildren(statusBadge('success', 'Done'), el('span', '', title || text))
      this.confirm.hidden = false
      this._confirmLife = CONFIRM_TIME
      return null
    }
    // A tagged notification replaces the previous one with the same tag (e.g. navigation guidance), so an
    // outdated instruction never stays on screen next to the new one (Phase 11G, G6).
    if (tag) this.toasts.filter((t) => t.tag === tag).forEach((t) => this._removeToast(t))
    const node = el('div', `hud-toast hud-toast--${kind}`)
    node.setAttribute('role', kind === 'danger' || kind === 'warning' ? 'alert' : 'status')
    const icon = el('span', 'hud-toast__icon', STATUS[kind]?.icon ?? STATUS.info.icon)
    icon.setAttribute('aria-hidden', 'true')
    node.append(icon)
    if (title) node.append(el('strong', 'hud-toast__title', title))
    if (text) node.append(el('span', 'hud-toast__text', text))
    this.toastStack.append(node)
    requestAnimationFrame(() => node.classList.add('is-in'))
    this.toasts.push({ node, kind, tag, life: duration ?? LIFE[kind] ?? this.config.toastDuration })
    while (this.toasts.length > this.config.maxToasts) {
      const calm = this.toasts.find((t) => t.kind === 'info' || t.kind === 'success')
      this._removeToast(calm ?? this.toasts[0])
    }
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
    const done = list.filter((o) => o.done).length
    const head = el('h2', 'hud-objectives__title', title)
    head.append(el('span', 'hud-objectives__progress', ` · ${done}/${list.length}`))
    this.objectives.append(head)
    const ul = el('ul')
    for (const o of list) {
      const li = el('li', o.done ? 'is-done' : '')
      const m = o.text.match(/^\[(.+?)\] (.*)$/)
      if (m) li.append(keyCap(m[1]), document.createTextNode(' ' + m[2]))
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
    if (this._confirmLife > 0) {
      this._confirmLife -= dt
      if (this._confirmLife <= 0) this.confirm.hidden = true
    }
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
  /** The guide shrinks to its title while the network legend or the overview needs the space. @private */
  _syncCompact () {
    this.objectives.classList.toggle('is-compact', this._compact.network || this._compact.overview)
  }

  _removeToast (t) {
    this.toasts.splice(this.toasts.indexOf(t), 1)
    t.node.classList.remove('is-in')
    t.node.classList.add('is-out')
    setTimeout(() => t.node.remove(), 300)
  }

  /** @private */
  _renderPrompts () {
    this.promptBar.replaceChildren()
    const head = [...this.prompts.values()].find((p) => p.title)
    this.targetName.replaceChildren()
    if (head) {
      this.targetName.append(el('span', 'hud-actionbar__name', head.title))
      if (head.status) this.targetName.append(statusBadge(head.status.kind, head.status.label))
    }
    this.targetName.hidden = !head
    this.purpose.textContent = head?.purpose ?? ''
    this.purpose.hidden = !head?.purpose
    this.actionBar.classList.toggle('is-unavailable', !!head && head.available === false)
    for (const { entries, available } of this.prompts.values()) {
      for (const { action, text } of entries) {
        const [, keys, label] = promptFor(this.bindings, action, text).match(/^\[(.*)\] (.*)$/)
        const item = el('div', available === false ? 'hud-prompt is-unavailable' : 'hud-prompt')
        if (available === false) item.setAttribute('aria-disabled', 'true')
        for (const k of keys.split('/')) item.append(keyCap(k))
        item.append(el('span', '', label))
        this.promptBar.append(item)
      }
    }
  }
}

/**
 * Bottom-right help strip (recognition over recall, audit X2): movement on the first row, the camera on the
 * second (Phase 11D: rotate, zoom, tilt, overview, reset), the global verbs that work anywhere on the third
 * (network view, security console, test request, menu).
 * Target-specific verbs (E/W/D) live in the action bar. Only implemented controls are listed.
 */
function buildControlsStrip (bindings) {
  const strip = el('div', 'hud-strip')
  const rows = {}
  const keys = (...actions) => [...new Set(actions.flatMap((a) => (bindings[a] ?? []).map(keyLabel)))]
  for (const [actions, label, row] of [
    [['moveForward', 'moveBack', 'moveLeft', 'moveRight'], 'move', 1],
    [['sprint'], 'sprint', 1],
    [['jump'], 'jump', 1],
    [['cameraLeft', 'cameraRight'], 'rotate', 2],
    [['zoomIn', 'zoomOut'], 'zoom', 2],
    [['tiltUp', 'tiltDown'], 'tilt', 2],
    [['overview'], 'overview', 2],
    [['cameraReset'], 'reset', 2],
    [['toggleNetworkView'], 'network view', 3],
    [['openSecurity'], 'security', 3],
    [['execute'], 'test request', 3],
    [['pause'], 'menu', 3]
  ]) {
    const part = el('span', `hud-strip__part hud-strip__part--row${row}`)
    part.dataset.action = actions[0]
    for (const k of keys(...actions)) part.append(keyCap(k))
    part.append(document.createTextNode(' ' + label))
    // One line per group (movement / camera / actions), right-aligned: rows read as groups, not as a table.
    rows[row] ??= strip.appendChild(el('div', 'hud-strip__row'))
    rows[row].append(part)
  }
  return strip
}
