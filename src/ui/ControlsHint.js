import { keyLabel, resolveControls } from '../content/controls.js'

/**
 * TEMPORARY on-screen controls hint (Phase 2). The menu's full controls guide (Phase 5.3) and the
 * HUD (5.5) replace it. Content comes from `content/controls.js` and lists only controls that
 * already work.
 * - At start: a card at the top of the screen with the working controls.
 * - After the player first moves: it collapses to a compact strip in the corner.
 * - While the mouse is captured (optional mouse look): the strip also reminds that Esc releases it.
 */
export class ControlsHint {
  /**
   * @param {object} opts
   * @param {HTMLElement} opts.root UI overlay root (#ui-root)
   * @param {import('../core/EventBus.js').EventBus} opts.events listens to 'input:pointerlock'
   * @param {import('../core/InputManager.js').InputManager} opts.input bindings + movement detection
   */
  constructor ({ root, events, input }) {
    this.input = input
    this.collapsed = false

    this.el = document.createElement('div')
    this.el.className = 'controls-hint'

    const card = el('div', 'controls-hint__card')
    card.append(el('p', 'controls-hint__title', 'Controls'))
    const groups = el('div', 'controls-hint__groups')
    for (const group of resolveControls(input.bindings, { availableOnly: true })) {
      const section = el('section', 'controls-hint__group')
      section.append(el('h2', 'controls-hint__group-title', group.title))
      const list = el('ul', 'controls-hint__keys')
      for (const control of group.controls) {
        const item = el('li')
        for (const key of control.keys) item.append(el('kbd', null, key))
        item.append(document.createTextNode(` ${control.label}`))
        list.append(item)
      }
      section.append(list)
      groups.append(section)
    }
    card.append(groups)

    // Compact strip: labels resolved from the bindings (never hard-coded).
    const b = input.bindings
    const keys = (...actions) => [...new Set(actions.flatMap((a) => b[a].map(keyLabel)))]
    const mini = el('p', 'controls-hint__mini')
    for (const [actions, label] of [
      [['moveForward', 'moveBack', 'moveLeft', 'moveRight'], 'move'],
      [['sprint'], 'sprint'],
      [['cameraLeft', 'cameraRight'], 'camera'],
      [['cameraReset'], 'reset']
    ]) {
      const part = el('span', 'controls-hint__part')
      for (const key of keys(...actions)) part.append(el('kbd', null, key))
      part.append(text(` ${label}`))
      mini.append(part)
    }
    const lockNote = el('span', 'controls-hint__part controls-hint__lock')
    lockNote.append(el('kbd', null, 'Esc'), text(' release mouse'))
    mini.append(lockNote)

    this.el.append(card, mini)
    root.append(this.el)
    this._off = events.on('input:pointerlock', ({ locked }) => this.el.classList.toggle('is-locked', locked))
  }

  /** Collapses the card the first time the player moves. */
  update () {
    if (this.collapsed) return
    const i = this.input
    if (i.isActionDown('moveForward') || i.isActionDown('moveBack') || i.isActionDown('moveLeft') || i.isActionDown('moveRight')) {
      this.collapsed = true
      this.el.classList.add('is-collapsed')
    }
  }

  dispose () {
    this._off()
    this.el.remove()
  }
}

function el (tag, className = null, content = null) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (content !== null) node.textContent = content
  return node
}

function text (value) {
  return document.createTextNode(value)
}
