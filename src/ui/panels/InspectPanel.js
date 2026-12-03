import { keyLabel, promptFor } from '../../content/controls.js'
import { learnFor } from '../../content/learning.js'
import { button } from '../components.js'
import { el, Panel } from './Panel.js'

/**
 * Inspect card (W), redesigned for beginners in Phase 11F: what it is · what it does · why it matters · how to
 * use it · what happens if it changes (content/learning.js), the longer technical text behind "More detail"
 * (progressive disclosure), and for machines a "Try it" demonstration (sends a test request through the
 * campus). Docked to the right so the camera's framing of the object stays visible. One instance is reused
 * for every object. Closes with Esc, the Close button, or the inspect key again.
 */
export class InspectPanel extends Panel {
  /**
   * @param {object} opts
   * @param {import('../UIManager.js').UIManager} opts.ui
   * @param {Record<string, string[]>} opts.bindings
   * @param {() => void} [opts.onClosed] e.g. release the camera framing
   * @param {() => void} [opts.onTry] "Try it": send a test request (Phase 11F)
   */
  constructor ({ ui, bindings, onClosed = null, onTry = null }) {
    super({ id: 'inspect', title: 'Inspect', variant: 'inspect' })
    this.ui = ui
    this.bindings = bindings
    this.onClosedCallback = onClosed
    this.titleEl = this.header.querySelector('.panel__title')
    this.subtitleEl = el('p', 'panel__subtitle')
    this.header.append(this.subtitleEl)
    this.onTry = onTry
    this.learnEl = el('dl', 'inspect-learn')
    this.textEl = el('p', 'panel-text')
    this.moreBtn = button('More detail', () => this.setDetail(this.textEl.hidden), { variant: 'ghost', size: 'sm' })
    this.moreBtn.setAttribute('aria-expanded', 'false')
    this.tryBtn = button('Try it: send a test request', () => { this.ui.close(this); this.onTry?.() }, { size: 'sm', keys: (bindings.execute ?? []).map(keyLabel) })
    const row = el('div', 'inspect-actions')
    row.append(this.moreBtn, this.tryBtn)
    this.hintEl = el('p', 'inspect-hint')
    this.body.append(this.learnEl, row, this.textEl, this.hintEl)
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
    // Beginner sections first; the technical paragraph on demand.
    const learn = learnFor(target)
    this.learnEl.replaceChildren()
    this.learnEl.hidden = !learn
    if (learn) {
      for (const [term, text] of [['What it is', learn.what], ['What it does', learn.does], ['Why it matters', learn.why], ['How to use it', learn.how], ['If it changes', learn.ifChanged]]) {
        if (text) this.learnEl.append(el('dt', '', term), el('dd', '', text))
      }
    }
    this.moreBtn.hidden = !learn || !info.text
    this.setDetail(!learn)
    this.tryBtn.hidden = !(target.kind === 'resource' && this.onTry)
    const hints = target.prompts().filter((p) => p.action !== 'inspect').map((p) => promptFor(this.bindings, p.action, p.text))
    this.hintEl.textContent = hints.length ? 'Nearby: ' + hints.join('   ') : ''
    this.hintEl.hidden = hints.length === 0
    this.card.dataset.zone = target.zone
    this.ui.open(this)
  }

  /** Shows or hides the technical paragraph ("More detail"). */
  setDetail (open) {
    this.textEl.hidden = !open
    this.moreBtn.setAttribute('aria-expanded', String(open))
    this.moreBtn.querySelector('.fy-btn__label').textContent = open ? 'Less detail' : 'More detail'
  }

  onClosed () {
    this.onClosedCallback?.()
  }
}
