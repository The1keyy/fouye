import { resolveControls } from '../../content/controls.js'
import { el, Panel } from './Panel.js'
import { keyCap, statusBadge } from '../components.js'

/**
 * Main menu (left column over the orbiting campus). Not closable with Esc.
 * @param {{ onFreeRoam: Function, onChallenges: Function, onControls: Function, onSettings: Function, onCredits: Function }} actions
 */
export function createMainMenu (actions) {
  const panel = new Panel({ id: 'main-menu', title: 'FOUYE main menu', variant: 'menu', closable: false })
  const brand = el('div', 'menu-brand')
  const logo = el('h2', 'menu-brand__logo', 'FOUYE')
  logo.dataset.text = 'FOUYE' // the glow copy (CSS ::before)
  brand.append(logo, el('p', 'menu-brand__tag', 'Walk inside the cloud. See the traffic. Configure the defenses.'))
  panel.body.append(brand)
  panel.addButton('Free Roam', actions.onFreeRoam, { primary: true, hint: 'Explore the campus' })
  panel.addButton('Challenges', actions.onChallenges, { hint: '3 missions' })
  panel.addButton('Controls', actions.onControls, { hint: 'Keyboard guide' })
  panel.settingsButton = panel.addButton('Settings', actions.onSettings, { hint: 'Camera · audio · accessibility' })
  panel.addButton('Credits', actions.onCredits)
  panel.body.append(el('p', 'menu-footnote', '↑ ↓ to choose · Enter to select'))
  return panel
}

/**
 * Pause menu. Esc (onEscape) resumes. Phase 11G (finding G2): the four "where am I / get me there" actions stay
 * full-width at the top; the six secondary ones sit in a two-column grid, so everything incl. Quit fits a
 * 720-px window without scrolling (Hick's law: fewer, grouped choices). Navigate was merged into the campus map
 * (same job: choose a place and follow the arrows); directories still open the destination list.
 */
export function createPauseMenu (actions) {
  const panel = new Panel({ id: 'pause-menu', title: 'Paused', subtitle: 'The campus is frozen until you resume.' })
  panel.onEscape = actions.onResume
  panel.addButton('Resume', actions.onResume, { primary: true, hint: 'Esc' })
  panel.mapButton = panel.addButton('Campus map', actions.onMap, { hint: 'N · find a place' })
  // In a mission (Phase 10) Restart / Exit mission take the places of Return to Central Hub / Replay tutorial,
  // so the menu keeps its size (everything still fits a 720-px window).
  panel.restartButton = panel.addButton('Restart mission', actions.onRestartMission, { hint: 'From the beginning' })
  panel.hubButton = panel.addButton('Return to Central Hub', actions.onReturnHub, { hint: 'Back to the start' })
  panel.addButton('Reset position', actions.onResetPosition, { hint: 'If you are stuck' })
  const more = el('div', 'menu-grid')
  panel.body.append(more)
  panel.tutorialButton = panel.addButton('Replay tutorial', actions.onTutorial, { parent: more })
  panel.exitMissionButton = panel.addButton('Exit mission', actions.onExitMission, { parent: more })
  panel.addButton('Controls', actions.onControls, { parent: more })
  panel.settingsButton = panel.addButton('Settings', actions.onSettings, { parent: more })
  panel.addButton('Glossary', actions.onGlossary, { parent: more })
  panel.addButton('Activity log', actions.onActivity, { parent: more })
  panel.addButton('Quit to Menu', actions.onQuit, { parent: more })
  /** @param {{ n: number, title: string } | null} level the running mission, or null in Free Roam */
  panel.setMission = (level) => {
    panel.restartButton.hidden = !level
    panel.exitMissionButton.hidden = !level
    panel.hubButton.hidden = Boolean(level)
    panel.tutorialButton.hidden = Boolean(level)
    panel.header.querySelector('.panel__subtitle').textContent = level ? `Level ${level.n} — ${level.title} is paused.` : 'The campus is frozen until you resume.'
  }
  panel.setMission(null)
  return panel
}

/**
 * Full controls guide built from the live bindings (content/controls.js), grouped by hand.
 * Controls that aren't implemented yet are listed as "coming soon".
 */
export function createControlsGuide (ui, bindings) {
  const panel = new Panel({ id: 'controls-guide', title: 'Controls', subtitle: 'Keyboard-first: right hand moves, left hand acts. The mouse is optional.', variant: 'wide' })
  const grid = el('div', 'controls-grid')
  for (const group of resolveControls(bindings)) {
    const section = el('section', 'panel-section')
    section.append(el('h2', 'panel-section__title', group.title))
    const list = el('ul', 'controls-list')
    for (const control of group.controls) {
      const item = el('li', control.available ? '' : 'is-soon')
      for (const key of control.keys) item.append(keyCap(key))
      item.append(document.createTextNode(control.label))
      if (!control.available) item.append(el('span', 'soon', 'coming soon'))
      list.append(item)
    }
    section.append(list)
    grid.append(section)
  }
  panel.body.append(grid)
  backButton(panel, ui)
  return panel
}

/** Credits. All assets are procedural: no third-party models, textures or sounds. */
export function createCreditsPanel (ui) {
  const panel = new Panel({ id: 'credits', title: 'Credits' })
  for (const [title, text] of [
    ['FOUYE', 'An educational 3D game about cloud computing and cybersecurity, made as a Computer Graphics capstone project.'],
    ['Built with', 'Three.js (WebGL), Vite, vanilla JavaScript, HTML/CSS and the Web Audio API.'],
    ['Art', 'Every character, building, texture and effect is generated procedurally in code: no third-party assets.']
  ]) {
    const section = el('section', 'panel-section')
    section.append(el('h2', 'panel-section__title', title), el('p', 'panel-text', text))
    panel.body.append(section)
  }
  backButton(panel, ui)
  return panel
}

/**
 * Activity log: every notification of this session, newest first, including routine confirmations that
 * didn't pop up (DESIGN_SYSTEM §4: routine results go to a log). Rebuilt each time it opens.
 * @param {import('../UIManager.js').UIManager} ui
 * @param {() => { kind: string, title: string, text: string, at: number }[]} getLog
 */
export function createActivityPanel (ui, getLog) {
  const panel = new Panel({ id: 'activity', title: 'Activity log', subtitle: 'What happened recently, newest first.' })
  const list = el('ul', 'activity-list')
  panel.body.append(list)
  const show = panel.show.bind(panel)
  panel.show = () => {
    const log = getLog()
    list.replaceChildren()
    if (!log.length) list.append(el('li', 'activity-list__empty', 'Nothing yet.'))
    const now = Date.now()
    for (const e of log) {
      const li = el('li', `activity-list__item is-${e.kind}`)
      li.append(statusBadge(e.kind, e.kind === 'danger' ? 'Problem' : e.kind === 'warning' ? 'Warning' : e.kind === 'success' ? 'Done' : 'Info'))
      const body = el('span', 'activity-list__body')
      body.append(el('strong', '', e.title || e.text))
      if (e.title && e.text) body.append(el('span', 'activity-list__text', ' — ' + e.text))
      li.append(body, el('span', 'activity-list__time', ago(now - e.at)))
      list.append(li)
    }
    show()
  }
  backButton(panel, ui)
  return panel
}

function ago (ms) {
  const s = Math.round(ms / 1000)
  return s < 60 ? `${s} s ago` : `${Math.round(s / 60)} min ago`
}

/**
 * Glossary: every term unlocked by reading info terminals (Phase 6), rebuilt each time it opens.
 * @param {import('../UIManager.js').UIManager} ui
 * @param {() => { term: string, definition: string, source: string }[]} [getTerms]
 */
export function createGlossaryPanel (ui, getTerms = () => []) {
  const panel = new Panel({ id: 'glossary', title: 'Glossary', subtitle: 'Terms you have unlocked at info terminals.' })
  const content = el('div', 'glossary')
  panel.body.append(content)
  const show = panel.show.bind(panel)
  panel.show = () => {
    const terms = getTerms()
    content.replaceChildren()
    if (terms.length === 0) {
      content.append(el('p', 'panel-text', 'No terms unlocked yet. Read the glowing info terminals around the campus (E).'))
    } else {
      const dl = el('dl', 'term-list term-list--glossary')
      for (const t of terms) {
        const dd = el('dd', '', t.definition)
        dd.append(el('span', 'term-source', ` · ${t.source}`))
        dl.append(el('dt', '', t.term), dd)
      }
      content.append(el('p', 'panel-subtle', `${terms.length} term${terms.length === 1 ? '' : 's'} unlocked`), dl)
    }
    show()
  }
  backButton(panel, ui)
  return panel
}

function backButton (panel, ui) {
  panel.addButton('Back', () => ui.close(panel), { hint: 'Esc', parent: panel.footer })
}
