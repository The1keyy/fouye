import { button, keyCapsFor, statusBadge } from './components.js'
import { el } from './panels/Panel.js'

/**
 * The tutorial's card (Phase 11F), in the HUD's guide area (top left) while the tutorial runs: "Tutorial · 3 of
 * 16" with a progress bar, the objective, its keys as key caps, immediate feedback ("✓ Nice!"), a hint when
 * the player seems stuck, Back / Next on information steps (Backspace / Enter), and Skip.
 * Re-rendered only on 'tutorial:step' (never per frame).
 */
export class TutorialCard {
  /**
   * @param {object} opts
   * @param {import('./HUD.js').HUD} opts.hud
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {import('../modes/Tutorial.js').Tutorial} opts.tutorial
   * @param {Record<string, string[]>} opts.bindings
   */
  constructor ({ hud, events, tutorial, bindings }) {
    this.bindings = bindings
    this.tutorial = tutorial
    this.el = el('section', 'tutorial-card')
    this.el.hidden = true
    this.el.setAttribute('aria-live', 'polite')
    this.el.setAttribute('aria-label', 'Tutorial')
    hud.el.append(this.el)
    this.hud = hud
    this._offs = [
      events.on('tutorial:step', (e) => this.render(e)),
      events.on('tutorial:ended', () => { this.el.hidden = true; hud.objectives.classList.remove('is-tutorial') }),
      events.on('state:changed', ({ to }) => { if (to === 'MENU') this.el.hidden = true })
    ]
  }

  render ({ index, total, step, hint, praise, result }) {
    const c = this.el
    c.replaceChildren()
    c.hidden = false
    const head = el('header', 'tutorial-card__head')
    head.append(el('span', 'fy-caption tutorial-card__count', `Tutorial · ${index + 1} of ${total}`),
      button('Skip tutorial', () => this.tutorial.skip(), { variant: 'ghost', size: 'sm' }))
    const bar = el('div', 'tutorial-card__bar')
    const fill = el('div', 'tutorial-card__fill')
    fill.style.width = `${Math.round(((index + (praise ? 1 : 0)) / total) * 100)}%`
    bar.append(fill)
    bar.setAttribute('role', 'progressbar')
    bar.setAttribute('aria-valuemin', '0')
    bar.setAttribute('aria-valuemax', String(total))
    bar.setAttribute('aria-valuenow', String(index + (praise ? 1 : 0)))
    c.append(head, bar, el('h2', 'tutorial-card__title', step.title))
    let text = step.text
    if (step.id === 'results' && result) {
      text = result.ok
        ? `Your request was answered in ${result.seconds.toFixed(1)} s. ${text}`
        : `Your request was blocked. ${text}`
    }
    c.append(el('p', 'tutorial-card__text', text))
    if (step.actions?.length) {
      const keys = el('div', 'tutorial-card__keys')
      const seen = new Set()
      for (const a of step.actions) for (const k of keyCapsFor(this.bindings, a)) { if (!seen.has(k.textContent)) { seen.add(k.textContent); keys.append(k) } }
      c.append(keys)
    }
    if (praise) {
      const ok = el('p', 'tutorial-card__praise')
      ok.append(statusBadge('success', 'Done'), document.createTextNode(' ' + praise))
      c.append(ok)
    } else if (hint) {
      c.append(el('p', 'tutorial-card__hint', hint))
    }
    if (step.kind === 'info' && !praise) {
      const nav = el('div', 'tutorial-card__nav')
      if (index > 0) nav.append(button('Back', () => this.tutorial.back(), { size: 'sm', keys: keyCapsFor(this.bindings, 'back').map((k) => k.textContent) }))
      nav.append(button(index === total - 1 ? 'Start exploring' : 'Next', () => this.tutorial.next(), { variant: 'primary', size: 'sm', keys: keyCapsFor(this.bindings, 'confirm').map((k) => k.textContent) }))
      c.append(nav)
    }
    this.hud.objectives.classList.add('is-tutorial') // the first-steps guide steps aside while the tutorial runs
  }

  dispose () {
    this._offs.forEach((off) => off())
    this.el.remove()
  }
}

