import { keyCapsFor, statusBadge } from './components.js'
import { el } from './panels/Panel.js'

/**
 * The mission card (Phase 10) in the HUD's guide area (top left, where the tutorial card sits): level and title,
 * objective n of m with a progress bar, the current objective with its key, a live progress line ("2 of 3 web
 * servers online", "45 s left · 97 % answered"), and the hint area.
 *
 * Hints are optional and progressive: holding Tab (`objectives`) expands the card with the full objective list and
 * a nudge for the current objective; after a while on the same objective (or after a failed test) the more
 * specific help appears too. Rendered on change only (objective / progress / Tab), never per frame.
 */
export class ChallengeCard {
  /**
   * @param {object} opts
   * @param {import('./HUD.js').HUD} opts.hud
   * @param {Record<string, string[]>} opts.bindings
   */
  constructor ({ hud, bindings }) {
    this.bindings = bindings
    this.el = el('section', 'tutorial-card challenge-card')
    this.el.hidden = true
    this.el.setAttribute('aria-label', 'Mission')
    this.live = el('p', 'visually-hidden')
    this.live.setAttribute('aria-live', 'polite')
    hud.el.append(this.el, this.live)
    this.expanded = false
    this.state = null
  }

  /**
   * @param {{ def: object, index: number, progress: string, showHelp: boolean, done: Set<string> } | null} state
   */
  render (state) {
    this.state = state
    const c = this.el
    c.replaceChildren()
    c.hidden = !state
    if (!state) return
    const { def, index, progress, showHelp, done } = state
    const total = def.objectives.length
    const o = def.objectives[index]
    const head = el('header', 'tutorial-card__head')
    head.append(el('span', 'fy-caption tutorial-card__count', `Level ${def.n} · ${def.title}`), el('span', 'challenge-card__step', `${Math.min(index + 1, total)} of ${total}`))
    const bar = el('div', 'tutorial-card__bar')
    const fill = el('div', 'tutorial-card__fill')
    fill.style.width = `${Math.round((done.size / total) * 100)}%`
    bar.append(fill)
    bar.setAttribute('role', 'progressbar')
    bar.setAttribute('aria-label', 'Objectives done')
    bar.setAttribute('aria-valuemin', '0')
    bar.setAttribute('aria-valuemax', String(total))
    bar.setAttribute('aria-valuenow', String(done.size))
    c.append(head, bar)
    if (!o) return
    const title = el('h2', 'tutorial-card__title')
    if (o.action) for (const k of keyCapsFor(this.bindings, o.action)) title.append(k, document.createTextNode(' '))
    title.append(document.createTextNode(o.text))
    c.append(title)
    if (progress) c.append(el('p', 'challenge-card__progress', progress))
    if (this.expanded) {
      const list = el('ul', 'challenge-card__list')
      def.objectives.forEach((x, i) => {
        const li = el('li', done.has(x.id) ? 'is-done' : i === index ? 'is-current' : '')
        if (done.has(x.id)) li.append(statusBadge('success', 'Done'), document.createTextNode(' '))
        li.append(document.createTextNode(x.text))
        list.append(li)
      })
      c.append(list, el('p', 'tutorial-card__hint', `Hint: ${o.hint}`))
      if (showHelp && o.help) c.append(el('p', 'tutorial-card__hint challenge-card__help', `More help: ${o.help}`))
    } else {
      const tip = el('p', 'challenge-card__tip', 'Hold ')
      for (const k of keyCapsFor(this.bindings, 'objectives')) tip.append(k)
      tip.append(document.createTextNode(' for a hint'))
      c.append(tip)
    }
  }

  /** Tab held / released. */
  setExpanded (on) {
    if (on === this.expanded) return
    this.expanded = on
    if (this.state) this.render(this.state)
  }

  /** Screen-reader announcement of a new objective (the card itself re-renders too often to be a live region). */
  announce (text) {
    this.live.textContent = text
  }

  dispose () {
    this.el.remove()
    this.live.remove()
  }
}
