import { CHALLENGE_TEXT, DB_ACCESS, LEVELS } from '../../content/challenges.js'
import { keyLabel } from '../../content/controls.js'
import { button, keyCapsFor, statusBadge } from '../components.js'
import { el, Panel } from './Panel.js'

/**
 * Challenge Mode panels (Phase 10): level select, mission briefing, results, and Level 1's database access
 * dialog. Same Panel base, buttons and tokens as every other menu (DESIGN_SYSTEM §4): keyboard ↑/↓ + Enter,
 * Tab stays inside, Esc goes back.
 */

/** Stars as shapes + words (never colour alone): "★★☆ 2 of 3 stars". */
export function starRow (stars, total = 3) {
  const row = el('span', 'challenge-stars')
  row.setAttribute('role', 'img')
  row.setAttribute('aria-label', `${stars} of ${total} stars`)
  for (let i = 0; i < total; i++) row.append(el('span', i < stars ? 'challenge-stars__on' : 'challenge-stars__off', i < stars ? '★' : '☆'))
  return row
}

/**
 * Results star reveal (13.4): each earned star pops in turn, timed like the star chimes (same config). With
 * reduced motion the CSS shows them at once. The row's aria-label already states the count.
 * @param {HTMLElement} row from starRow
 * @param {{ delay: number, step: number }} [reveal]
 */
function revealStars (row, reveal) {
  if (!reveal) return row
  row.classList.add('challenge-stars--reveal')
  row.style.setProperty('--reveal-delay', `${reveal.delay}s`)
  row.style.setProperty('--reveal-step', `${reveal.step}s`)
  row.querySelectorAll('.challenge-stars__on').forEach((s, i) => s.style.setProperty('--i', i))
  return row
}

/**
 * Level select: one card per level with its best stars, completed / not played / locked, and Play.
 * @param {import('../UIManager.js').UIManager} ui
 * @param {{ progress: import('../../core/Progress.js').Progress, onPick: (n: number) => void }} opts
 */
export function createChallengeSelect (ui, { progress, onPick }) {
  const panel = new Panel({ id: 'challenges', title: CHALLENGE_TEXT.selectTitle, subtitle: CHALLENGE_TEXT.selectSubtitle })
  const list = el('div', 'challenge-list')
  panel.body.append(list)
  const show = panel.show.bind(panel)
  panel.show = () => {
    list.replaceChildren()
    for (const def of LEVELS) {
      const best = progress.levelResult(def.n)
      const unlocked = progress.isLevelUnlocked(def.n)
      const card = el('article', `level-card challenge-level${unlocked ? '' : ' is-locked'}`)
      card.dataset.zone = def.zone
      // Title on its own line (full width, wraps with large text); theme + stars + status on the line below.
      const info = el('div', 'challenge-level__info')
      const status = el('div', 'challenge-level__status')
      status.append(el('span', 'challenge-level__theme', def.theme))
      if (!unlocked) status.append(statusBadge('neutral', 'Locked'), el('span', 'panel-subtle', CHALLENGE_TEXT.locked(def.n)))
      else if (best?.completed) status.append(starRow(best.stars), statusBadge('success', 'Completed'))
      else status.append(starRow(0), el('span', 'panel-subtle', CHALLENGE_TEXT.notPlayed))
      info.append(el('strong', 'challenge-level__title', `Level ${def.n} — ${def.title}`), status)
      const play = button(best?.completed ? 'Play again' : 'Play', () => onPick(def.n), { variant: unlocked ? 'primary' : 'secondary', size: 'sm', focusKey: `level:${def.n}`, ariaLabel: `Play Level ${def.n}, ${def.title}` })
      play.disabled = !unlocked
      card.append(info, play)
      list.append(card)
    }
    show()
  }
  panel.addButton('Back', () => ui.close(panel), { hint: 'Esc', parent: panel.footer })
  return panel
}

/**
 * Mission briefing: scenario, what you will learn, the keys you'll use; Start mission / Back.
 * @param {import('../UIManager.js').UIManager} ui
 * @param {{ bindings: Record<string, string[]>, onStart: (n: number) => void }} opts
 */
export function createBriefing (ui, { bindings, onStart }) {
  const panel = new Panel({ id: 'challenge-briefing', title: 'Mission briefing', variant: 'briefing' })
  const content = el('div', 'challenge-briefing')
  panel.body.append(content)
  panel.startButton = panel.addButton('Start mission', () => onStart(panel.level), { primary: true, hint: 'Enter', parent: panel.footer })
  panel.addButton('Back', () => ui.close(panel), { hint: 'Esc', parent: panel.footer })
  /** @param {typeof LEVELS[number]} def */
  panel.setLevel = (def) => {
    panel.level = def.n
    panel.card.dataset.zone = def.zone
    panel.header.querySelector('.panel__title').textContent = `Level ${def.n} — ${def.title}`
    content.replaceChildren(el('p', 'fy-caption challenge-briefing__theme', def.theme), el('p', 'challenge-briefing__scenario', def.scenario))
    const learn = el('ul', 'challenge-briefing__learn')
    for (const t of def.learn) learn.append(el('li', '', t))
    const keys = el('p', 'challenge-briefing__keys', 'Keys: ')
    for (const a of def.keys) {
      const k = el('span', 'challenge-briefing__key')
      k.append(...keyCapsFor(bindings, a))
      keys.append(k)
    }
    keys.append(el('span', 'panel-subtle', ` · hold ${(bindings.objectives ?? []).map(keyLabel).join('/')} for hints`))
    content.append(el('h2', 'panel-section__title', 'You will learn'), learn, keys)
  }
  return panel
}

/**
 * Results: complete / failed, stars with what each one means, what happened, concepts practised; Retry, Next
 * mission, Free Roam, Main menu. Esc = Free Roam.
 * @param {import('../UIManager.js').UIManager} ui
 * @param {{ onRetry: Function, onNext: Function, onFreeRoam: Function, onMenu: Function, reveal?: { delay: number, step: number } }} actions
 */
export function createResults (ui, actions) {
  const panel = new Panel({ id: 'challenge-results', title: CHALLENGE_TEXT.completeTitle, variant: 'briefing' })
  panel.onEscape = actions.onFreeRoam
  const content = el('div', 'challenge-results')
  panel.body.append(content)
  const buttons = {
    next: panel.addButton('Next mission', () => actions.onNext(), { primary: true, parent: panel.footer }),
    retry: panel.addButton('Retry', () => actions.onRetry(), { parent: panel.footer }),
    roam: panel.addButton('Free Roam', () => actions.onFreeRoam(), { hint: 'Esc', parent: panel.footer }),
    menu: panel.addButton('Main menu', () => actions.onMenu(), { parent: panel.footer })
  }
  /**
   * @param {typeof LEVELS[number]} def
   * @param {{ success: boolean, stars: number, criteria: { label: string, met: boolean }[], reasons: string[], objectivesDone: string[] }} r
   * @param {boolean} hasNext the next level exists and is unlocked
   */
  panel.setResult = (def, r, hasNext) => {
    panel.header.querySelector('.panel__title').textContent = `${r.success ? CHALLENGE_TEXT.completeTitle : CHALLENGE_TEXT.failedTitle} · Level ${def.n}`
    panel.card.dataset.zone = def.zone
    panel.card.dataset.result = r.success ? 'success' : 'failed'
    content.replaceChildren()
    const top = el('div', 'challenge-results__top')
    top.append(statusBadge(r.success ? 'success' : 'danger', r.success ? 'Completed' : 'Not completed'), el('strong', 'challenge-results__title', def.title))
    if (r.success) top.append(revealStars(starRow(r.stars), actions.reveal))
    content.append(top)
    for (const reason of r.reasons) content.append(el('p', 'challenge-results__reason', reason))
    if (r.success) {
      const stars = el('ul', 'challenge-results__criteria')
      for (const c of r.criteria) {
        const li = el('li', c.met ? 'is-met' : '')
        li.append(statusBadge(c.met ? 'success' : 'neutral', c.met ? 'Earned' : 'Missed'), document.createTextNode(' ' + c.label))
        stars.append(li)
      }
      content.append(el('h2', 'panel-section__title', 'Stars'), stars)
    } else {
      content.append(el('p', 'panel-subtle', CHALLENGE_TEXT.noShame))
    }
    const done = el('ul', 'challenge-results__objectives')
    for (const o of def.objectives) {
      const ok = r.objectivesDone.includes(o.id)
      const li = el('li', ok ? 'is-met' : '')
      li.append(statusBadge(ok ? 'success' : 'neutral', ok ? 'Done' : 'Not done'), document.createTextNode(' ' + o.text))
      done.append(li)
    }
    const concepts = el('p', 'challenge-results__concepts', def.concepts.join(' · '))
    content.append(el('h2', 'panel-section__title', 'Objectives'), done, el('h2', 'panel-section__title', r.success ? 'Concepts you practised' : 'Concepts in this mission'), concepts)
    buttons.next.hidden = !(r.success && hasNext)
    buttons.retry.querySelector('.fy-btn__label').textContent = r.success ? 'Play again' : 'Retry'
    buttons.retry.classList.toggle('fy-btn--primary', !r.success || !hasNext)
    buttons.retry.classList.toggle('fy-btn--secondary', r.success && hasNext)
  }
  return panel
}

/**
 * Level 1: who may connect to the database? Private / Public, or switch it off. Esc cancels (nothing changes).
 * @param {import('../UIManager.js').UIManager} ui
 * @param {(choice: 'private'|'public'|'off') => void} onChoose
 */
export function createDatabaseAccessPanel (ui, onChoose) {
  const panel = new Panel({ id: 'db-access', title: DB_ACCESS.title, subtitle: DB_ACCESS.question })
  const pick = (choice) => { ui.close(panel); onChoose(choice) }
  panel.addButton(DB_ACCESS.private.label, () => pick('private'), { hint: DB_ACCESS.private.detail })
  panel.addButton(DB_ACCESS.public.label, () => pick('public'), { hint: DB_ACCESS.public.detail })
  panel.offButton = panel.addButton(DB_ACCESS.powerOff, () => pick('off'))
  panel.addButton('Cancel', () => ui.close(panel), { hint: 'Esc', parent: panel.footer })
  /** "Switch off" only makes sense while it runs. */
  panel.setRunning = (running) => { panel.offButton.hidden = !running }
  return panel
}
