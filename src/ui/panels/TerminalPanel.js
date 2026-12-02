import { keyLabel } from '../../content/controls.js'
import { el, Panel } from './Panel.js'
import { setBadge, statusBadge } from '../components.js'

/**
 * Info Terminal panel (E on a terminal): the concept in 2–4 sentences, where to see it in the world,
 * the glossary terms it unlocks, and the discovery status. One instance, refilled per terminal.
 * Closes with Esc, the Close button, or the interact key again.
 */
export class TerminalPanel extends Panel {
  /**
   * @param {object} opts
   * @param {import('../UIManager.js').UIManager} opts.ui
   * @param {Record<string, string[]>} opts.bindings
   */
  constructor ({ ui, bindings }) {
    super({ id: 'terminal', title: 'Terminal', variant: 'terminal' })
    this.ui = ui
    this.titleEl = this.header.querySelector('.panel__title')
    this.subtitleEl = el('p', 'panel__subtitle')
    this.header.append(this.subtitleEl)

    this.status = el('p', 'terminal-status')
    this.status.setAttribute('role', 'status')
    this.badge = statusBadge('success', 'New concept')
    this.statusText = el('span', 'terminal-status__text')
    this.status.append(this.badge, this.statusText)
    this.text = el('p', 'panel-text terminal-text')
    this.seeItText = el('p', 'panel-text')
    this.seeIt = section('See it in the world', this.seeItText)
    this.termList = el('dl', 'term-list')
    this.terms = section('Added to your glossary', this.termList)
    this.body.append(this.status, this.text, this.seeIt, this.terms)

    const keys = [...(bindings.interact ?? []).map(keyLabel), 'Esc'].join(' / ')
    this.addButton('Close', () => ui.close(this), { hint: keys, parent: this.footer })
    this.closeOnKeys(ui, bindings.interact ?? [])
  }

  /**
   * @param {{ title: string, body: string, seeIt: string, terms: { term: string, definition: string }[] }} entry
   * @param {{ zone: string, zoneName: string, isNew: boolean, count: number, total: number }} info
   */
  open (entry, { zone, zoneName, isNew, count, total }) {
    this.titleEl.textContent = entry.title
    this.subtitleEl.textContent = `Info terminal · ${zoneName}`
    this.card.dataset.zone = zone
    setBadge(this.badge, isNew ? 'success' : 'neutral', isNew ? 'New concept' : 'Already read')
    this.statusText.textContent = `${count} of ${total} concepts discovered`
    this.status.classList.toggle('is-new', isNew)
    this.text.textContent = entry.body
    this.seeItText.textContent = entry.seeIt
    this.termList.replaceChildren()
    for (const t of entry.terms) this.termList.append(el('dt', '', t.term), el('dd', '', t.definition))
    this.terms.hidden = entry.terms.length === 0
    this.ui.open(this)
  }
}

function section (title, content) {
  const s = el('section', 'panel-section')
  s.append(el('h2', 'panel-section__title', title), content)
  return s
}
