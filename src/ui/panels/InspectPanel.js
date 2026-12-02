import { keyLabel, promptFor } from '../../content/controls.js'
import { el, Panel } from './Panel.js'

/**
 * Inspect card (W): what the object is and why it matters, in two or three sentences. Docked to the
 * right so the camera's framing of the object stays visible. One instance is reused for every object.
 * Closes with Esc, the Close button, or the inspect key again.
 */
export class InspectPanel extends Panel {
  /**
   * @param {object} opts
   * @param {import('../UIManager.js').UIManager} opts.ui
   * @param {Record<string, string[]>} opts.bindings
   * @param {() => void} [opts.onClosed] e.g. release the camera framing
   */
  constructor ({ ui, bindings, onClosed = null }) {
    super({ id: 'inspect', title: 'Inspect', variant: 'inspect' })
    this.ui = ui
    this.bindings = bindings
    this.onClosedCallback = onClosed
    this.titleEl = this.header.querySelector('.panel__title')
    this.subtitleEl = el('p', 'panel__subtitle')
    this.header.append(this.subtitleEl)
    this.textEl = el('p', 'panel-text')
    this.hintEl = el('p', 'inspect-hint')
    this.body.append(this.textEl, this.hintEl)
    this.addButton('Close', () => ui.close(this), { hint: [...(bindings.inspect ?? []).map(keyLabel), 'Esc'].join(' / '), parent: this.footer })
    this.closeOnKeys(ui, bindings.inspect ?? []) // W toggles the card
  }

  /**
   * Fills the card for an interactable and opens it.
   * @param {import('../../interaction/Interactable.js').Interactable} target
   */
  open (target) {
    const info = target.inspectInfo
    this.titleEl.textContent = info.title
    this.subtitleEl.textContent = info.subtitle ?? ''
    this.subtitleEl.hidden = !info.subtitle
    this.textEl.textContent = info.text
    const hints = target.prompts().filter((p) => p.action !== 'inspect').map((p) => promptFor(this.bindings, p.action, p.text))
    this.hintEl.textContent = hints.length ? 'Nearby: ' + hints.join('   ') : ''
    this.hintEl.hidden = hints.length === 0
    this.card.dataset.zone = target.zone
    this.ui.open(this)
  }

  onClosed () {
    this.onClosedCallback?.()
  }
}
