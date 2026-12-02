/**
 * The BOOT-state loading screen. Its markup lives in `index.html`, so it paints on the very first
 * frame, before this module, three.js or any world code has even been downloaded and parsed.
 * This class only drives it: progress steps while `Game.init` runs, then a fade-out once the
 * main menu is open. If the markup is missing (e.g. a test page), it builds the same markup itself.
 */
export class LoadingScreen {
  /** @param {object} [opts] @param {Document} [opts.doc] @param {HTMLElement} [opts.root] fallback parent */
  constructor ({ doc = document, root = doc.body } = {}) {
    this.el = doc.getElementById('loading-screen') ?? createMarkup(doc, root)
    this.fill = this.el.querySelector('.loading-screen__fill')
    this.bar = this.el.querySelector('.loading-screen__bar')
    this.status = this.el.querySelector('.loading-screen__status')
    this.done = false
  }

  /**
   * @param {number} fraction 0..1
   * @param {string} label what is being prepared right now
   */
  setProgress (fraction, label) {
    if (this.done) return
    const pct = Math.round(Math.min(Math.max(fraction, 0), 1) * 100)
    this.fill.style.width = `${pct}%`
    this.bar.setAttribute('aria-valuenow', String(pct))
    if (label) this.status.textContent = label
  }

  /**
   * Fades out, then removes the element (it never comes back: BOOT is only entered once).
   * @returns {Promise<void>} resolves once the element is gone
   */
  finish () {
    if (this.done) return Promise.resolve()
    this.setProgress(1, 'Ready')
    this.done = true
    this.el.classList.add('is-done')
    this.el.setAttribute('aria-busy', 'false')
    return new Promise((resolve) => {
      const remove = () => { this.el.remove(); resolve() }
      // transitionend never fires with reduced motion (no transition), so a timer backs it up.
      const timer = setTimeout(remove, FADE_FALLBACK_MS)
      this.el.addEventListener('transitionend', () => { clearTimeout(timer); remove() }, { once: true })
    })
  }

  /** Removes the screen immediately (e.g. so a fatal error message is visible). */
  dispose () {
    this.done = true
    this.el.remove()
  }
}

/** Slightly longer than the CSS opacity transition (0.45 s). */
const FADE_FALLBACK_MS = 700

/**
 * Resolves after the browser has had a chance to paint (so progress is visible between synchronous
 * build steps). The timeout keeps boot moving in background tabs, where rAF is paused.
 * @returns {Promise<void>}
 */
export function nextPaint () {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 50)
    requestAnimationFrame(() => setTimeout(() => { clearTimeout(timer); resolve() }, 0))
  })
}

function createMarkup (doc, root) {
  const el = doc.createElement('div')
  el.id = 'loading-screen'
  el.className = 'loading-screen'
  el.setAttribute('aria-busy', 'true')
  el.innerHTML = `<div class="loading-screen__inner">
    <h1 class="loading-screen__logo">FOUYE</h1>
    <div class="loading-screen__bar" role="progressbar" aria-label="Loading" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="loading-screen__fill"></div></div>
    <p class="loading-screen__status" role="status" aria-live="polite">Loading…</p>
  </div>`
  root.append(el)
  return el
}
