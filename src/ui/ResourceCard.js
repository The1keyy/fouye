import { keyLabel } from '../content/controls.js'
import { STATUS_LABELS } from '../content/infrastructure.js'
import { el } from './panels/Panel.js'
import { setBadge, statusBadge } from './components.js'

const nf = new Intl.NumberFormat('en-US')

/**
 * Live resource info card (D): a non-modal HUD card for the nearest cloud component — type, status,
 * load, throughput, connections, packets handled, and WHY it is idle when something upstream is down.
 * The player keeps moving while it is open; the card follows whichever resource is nearest.
 * Built once; `render()` only rewrites text and the bar width.
 */
export class ResourceCard {
  /**
   * @param {object} opts
   * @param {HTMLElement} opts.parent the HUD status column (so the card hides with the HUD and stacks under the status card)
   * @param {Record<string, string[]>} opts.bindings
   */
  constructor ({ parent, bindings }) {
    this.el = el('aside', 'resource-card')
    this.el.hidden = true
    this.el.setAttribute('aria-live', 'polite')
    this.el.setAttribute('aria-label', 'Resource information')
    this.name = el('h2', 'resource-card__name')
    this.pill = statusBadge('neutral', 'Offline')
    const head = el('header', 'resource-card__head')
    head.append(this.name, this.pill)
    this.type = el('p', 'resource-card__type')
    this.bar = el('div', 'resource-card__bar')
    this.fill = el('div', 'resource-card__fill')
    this.bar.append(this.fill)
    this.rows = {}
    const dl = el('dl', 'resource-card__metrics')
    for (const [key, label] of [['load', 'Load'], ['throughput', 'Requests/s'], ['connections', 'Connections'], ['packets', 'Packets handled']]) {
      this.rows[key] = el('dd')
      dl.append(el('dt', '', label), this.rows[key])
    }
    this.note = el('p', 'resource-card__note')
    this.empty = el('p', 'resource-card__empty', 'No cloud resource nearby. Walk up to the gateway, load balancer, servers, database or storage.')
    const keys = (bindings.resourceInfo ?? []).map(keyLabel).join('/')
    this.hint = el('p', 'resource-card__hint', `[${keys}] hide`)
    this.body = el('div', 'resource-card__body')
    this.body.append(head, this.type, this.bar, dl, this.note)
    this.el.append(this.body, this.empty, this.hint)
    parent.append(this.el)
  }

  get visible () {
    return !this.el.hidden
  }

  setVisible (visible) {
    this.el.hidden = !visible
  }

  /**
   * @param {ReturnType<import('../simulation/infrastructure/CloudInfrastructure.js').CloudInfrastructure['info']> | null} info
   * @param {{ name: string, type: string, zone: string } | null} def
   * @param {string} look serving | idle | offline | failed
   * @param {string} note why it is in this state
   */
  render (info, def, look, note) {
    this.body.hidden = !info
    this.empty.hidden = !!info
    if (!info) return
    this.el.dataset.zone = def.zone
    this.el.dataset.look = look
    this.name.textContent = def.name
    setBadge(this.pill, look, look === 'idle' ? 'Idle' : look === 'serving' ? 'Online' : STATUS_LABELS[info.status])
    this.type.textContent = def.type
    const pct = Math.round(info.load * 100)
    this.fill.style.width = `${pct}%`
    this.fill.classList.toggle('is-high', pct >= 85)
    this.rows.load.textContent = `${pct}%`
    this.rows.throughput.textContent = nf.format(Math.round(info.throughput))
    this.rows.connections.textContent = nf.format(info.connections)
    this.rows.packets.textContent = nf.format(info.packetsHandled)
    this.note.textContent = note
  }

  dispose () {
    this.el.remove()
  }
}
