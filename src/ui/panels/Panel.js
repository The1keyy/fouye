import { button as makeButton } from '../components.js'

/**
 * Base class for HTML/CSS overlay panels (main menu, pause, settings, guides…).
 *
 * Structure: a full-screen backdrop containing a card with a header (title, optional subtitle), a
 * body that subclasses fill, and optional footer. Built with DOM APIs and textContent (never
 * innerHTML with data), so content can't inject markup.
 *
 * Accessibility / keyboard: role="dialog", aria-modal, labelled by its title. Items marked
 * `data-nav` (buttons, inputs) form a focus ring: ↑/↓ move focus, Home/End jump, Enter/Space
 * activate (native buttons), Tab works normally. The first item is focused when shown.
 */
export class Panel {
  /**
   * @param {object} opts
   * @param {string} opts.id
   * @param {string} opts.title
   * @param {string} [opts.subtitle]
   * @param {string} [opts.variant] extra CSS modifier (e.g. 'menu', 'wide')
   * @param {boolean} [opts.closable=true] whether Esc closes it
   */
  constructor ({ id, title, subtitle = '', variant = '', closable = true }) {
    this.id = id
    this.closable = closable
    this.el = el('div', `panel-backdrop${variant ? ' panel-backdrop--' + variant : ''}`)
    this.el.hidden = true
    this.card = el('section', `panel${variant ? ' panel--' + variant : ''}`)
    this.card.setAttribute('role', 'dialog')
    this.card.setAttribute('aria-modal', 'true')
    const titleId = `panel-title-${id}`
    this.card.setAttribute('aria-labelledby', titleId)
    this.header = el('header', 'panel__header')
    const h = el('h1', 'panel__title', title)
    h.id = titleId
    this.header.append(h)
    if (subtitle) this.header.append(el('p', 'panel__subtitle', subtitle))
    this.body = el('div', 'panel__body')
    this.footer = el('footer', 'panel__footer')
    this.card.append(this.header, this.body, this.footer)
    this.el.append(this.card)
    this.el.addEventListener('keydown', (e) => this._onKeyDown(e))
    this._mounted = false
  }

  /** Adds the panel to the UI root (once). */
  mount (root) {
    if (this._mounted) return
    root.append(this.el)
    this._mounted = true
  }

  show () {
    this.el.hidden = false
    requestAnimationFrame(() => this.el.classList.add('is-open'))
    this.focus()
  }

  hide () {
    this.el.classList.remove('is-open')
    this.el.hidden = true
  }

  /** Focuses the first enabled navigable item (or the last focused one). */
  focus () {
    const items = this.navItems()
    const target = items.includes(this._lastFocus) ? this._lastFocus : items[0]
    target?.focus({ preventScroll: true })
  }

  blur () {
    this._lastFocus = document.activeElement
  }

  /** Focusable items in visual order. */
  navItems () {
    return [...this.card.querySelectorAll('[data-nav]')].filter((n) => !n.disabled && n.offsetParent !== null)
  }

  /**
   * Adds a button. In the footer it is a standard Button whose `hint` ("S / Esc") becomes key caps; in the
   * body it is a large menu-list button with a text hint ("Explore the campus").
   * @param {string} label
   * @param {() => void} onClick
   * @param {{ primary?: boolean, hint?: string, disabled?: boolean, parent?: HTMLElement }} [opts]
   */
  addButton (label, onClick, { primary = false, hint = '', disabled = false, parent = this.body } = {}) {
    if (parent === this.footer) {
      const b = makeButton(label, onClick, { variant: primary ? 'primary' : 'secondary', keys: hint ? hint.split(/\s*\/\s*/) : [] })
      b.disabled = disabled
      parent.append(b)
      return b
    }
    const button = el('button', `menu-btn${primary ? ' menu-btn--primary' : ''}`)
    button.type = 'button'
    button.dataset.nav = ''
    button.append(el('span', 'menu-btn__label', label))
    if (hint) button.append(el('span', 'menu-btn__hint', hint))
    button.disabled = disabled
    button.addEventListener('click', () => onClick())
    parent.append(button)
    return button
  }

  /**
   * Lets an action key also close this panel (e.g. W closes the inspect card it opened).
   * Gameplay input is off while a panel is open, so the panel listens itself. The key event is
   * stopped here: closing re-enables gameplay input, and the same keydown must not then reach the
   * InputManager as a fresh press (it would reopen the panel next frame).
   * @param {import('../UIManager.js').UIManager} ui
   * @param {string[]} codes KeyboardEvent.code values
   */
  closeOnKeys (ui, codes) {
    this.el.addEventListener('keydown', (e) => {
      if (!codes.includes(e.code)) return
      e.preventDefault()
      e.stopPropagation()
      ui.close(this)
    })
  }

  dispose () {
    this.el.remove()
  }

  /** @private */
  _onKeyDown (e) {
    if (e.code === 'Tab') return this._trapTab(e)
    // In a focused scroll region (see scrollRegion) the arrow / page keys scroll it natively; Tab moves on.
    if (document.activeElement?.dataset?.scroll !== undefined && SCROLL_KEYS.includes(e.code)) return
    const items = this.navItems()
    if (items.length === 0) return
    const i = items.indexOf(document.activeElement)
    let next = null
    // Sliders/checkboxes keep their own arrow-key behavior (left/right); up/down always moves focus.
    if (e.code === 'ArrowDown') next = items[(i + 1) % items.length]
    else if (e.code === 'ArrowUp') next = items[(i - 1 + items.length) % items.length]
    else if (e.code === 'Home') next = items[0]
    else if (e.code === 'End') next = items[items.length - 1]
    if (next) {
      e.preventDefault()
      next.focus({ preventScroll: true })
    }
  }

  /**
   * Tab / Shift+Tab wrap around inside the open panel instead of leaving it for the (inactive) page behind
   * (11G.6: focus used to escape every modal panel after its last control).
   * @private
   */
  _trapTab (e) {
    const tabbable = [...this.el.querySelectorAll(TABBABLE)].filter((n) => !n.disabled && n.offsetParent !== null)
    if (tabbable.length === 0) return
    const first = tabbable[0]
    const last = tabbable[tabbable.length - 1]
    const inside = this.el.contains(document.activeElement)
    if (!inside || (e.shiftKey ? document.activeElement === first : document.activeElement === last)) {
      e.preventDefault()
      ;(e.shiftKey ? last : first).focus({ preventScroll: true })
    }
  }
}

const TABBABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
const SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Space']

/**
 * Makes a long list keyboard-scrollable (13.6): focusable (Tab and the panel's arrow navigation reach it), labelled
 * for screen readers, and while focused ↑ ↓ PgUp PgDn Home End scroll it.
 * @param {HTMLElement} node an element with overflow: auto
 * @param {string} label accessible name, e.g. 'Glossary terms'
 * @returns {HTMLElement} the same node
 */
export function scrollRegion (node, label) {
  node.tabIndex = 0
  node.dataset.nav = ''
  node.dataset.scroll = ''
  node.setAttribute('role', 'region')
  node.setAttribute('aria-label', label)
  return node
}

/** Small DOM helper: element with class and optional text. */
export function el (tag, className = '', text = null) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== null) node.textContent = text
  return node
}
