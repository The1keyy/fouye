import { NAV_TEXT, ZONES } from '../../content/wayfinding.js'
import { button } from '../components.js'
import { iconSvg } from '../icons.js'
import { el, Panel } from './Panel.js'

/**
 * "Where to?" (Phase 11C): every destination grouped by zone, each with its pictogram, name and what it
 * is for (recognition over recall: nobody has to remember the campus). Opened from the pause menu
 * (Navigate) or with E at a hub directory. Choosing one starts guidance and returns to the game.
 * "Back to Central Hub" is always first; "Stop guidance" appears while a destination is set.
 * Rebuilt each time it opens (current destination highlighted, assistance level respected).
 *
 * @param {import('../UIManager.js').UIManager} ui
 * @param {{ nav: import('../../navigation/NavigationSystem.js').NavigationSystem, onChoose: (id: string) => void, onStop: () => void, onSettings: () => void }} opts
 */
export function createNavigatePanel (ui, { nav, onChoose, onStop, onSettings }) {
  const panel = new Panel({ id: 'navigate', title: 'Navigate', subtitle: NAV_TEXT.choose, variant: 'wide' })
  const content = el('div', 'nav-picker')
  panel.body.append(content)
  const show = panel.show.bind(panel)
  panel.show = () => {
    content.replaceChildren()
    const current = nav.destination?.source === 'player' ? nav.destination.id : null
    if (!nav.enabled) {
      const off = el('p', 'nav-picker__off', NAV_TEXT.off)
      content.append(off, button('Open Settings', onSettings, { variant: 'primary' }))
    } else {
      const top = el('div', 'nav-picker__top')
      top.append(destButton(nav.destinations.find((d) => d.id === 'hub'), 'Back to Central Hub', current, onChoose))
      if (nav.destination) top.append(button('Stop guidance', onStop, { variant: 'ghost' }))
      content.append(top)
      const grid = el('div', 'nav-picker__grid')
      for (const zone of ['compute', 'security', 'identity', 'gateway']) {
        const section = el('section', 'nav-picker__zone')
        section.dataset.zone = zone
        const h = el('h2', 'fy-caption nav-picker__zone-title')
        h.append(iconSvg(ZONES[zone].icon), document.createTextNode(' ' + ZONES[zone].name))
        section.append(h)
        for (const d of nav.destinations.filter((x) => x.zone === zone)) section.append(destButton(d, d.name, current, onChoose))
        grid.append(section)
      }
      content.append(grid)
    }
    show()
  }
  panel.addButton('Back', () => ui.close(panel), { hint: 'Esc', parent: panel.footer })
  return panel
}

/** One destination: pictogram + name + function; marked when it is the current one. */
function destButton (d, label, current, onChoose) {
  const b = el('button', 'nav-dest')
  b.type = 'button'
  b.dataset.nav = ''
  b.dataset.zone = d.zone
  if (d.id === current) {
    b.classList.add('is-current')
    b.setAttribute('aria-current', 'true')
  }
  const words = el('span', 'nav-dest__words')
  words.append(el('strong', 'nav-dest__name', label), el('span', 'nav-dest__purpose', d.id === current ? `Current destination · ${d.purpose}` : d.purpose))
  b.append(iconSvg(d.icon, 'fy-icon nav-dest__icon'), words)
  b.addEventListener('click', () => onChoose(d.id))
  return b
}
