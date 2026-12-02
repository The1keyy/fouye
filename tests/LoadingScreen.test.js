import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LoadingScreen } from '../src/ui/LoadingScreen.js'

/** The smallest DOM stand-in LoadingScreen needs (no jsdom dependency). */
function fakeDom () {
  const node = () => {
    const attrs = {}; const listeners = {}; const classes = new Set()
    return {
      style: {}, textContent: '', removed: false, attrs, listeners,
      setAttribute: (k, v) => { attrs[k] = v },
      classList: { add: (c) => classes.add(c), has: (c) => classes.has(c) },
      addEventListener: (type, fn) => { listeners[type] = fn },
      remove () { this.removed = true }
    }
  }
  const parts = { '.loading-screen__fill': node(), '.loading-screen__bar': node(), '.loading-screen__status': node() }
  const el = Object.assign(node(), { querySelector: (sel) => parts[sel] })
  return { doc: { getElementById: (id) => (id === 'loading-screen' ? el : null) }, el, parts }
}

test('setProgress clamps to 0..100 % and updates the bar, ARIA value and label', () => {
  const { doc, parts } = fakeDom()
  const screen = new LoadingScreen({ doc })
  screen.setProgress(0.42, 'Building…')
  assert.equal(parts['.loading-screen__fill'].style.width, '42%')
  assert.equal(parts['.loading-screen__bar'].attrs['aria-valuenow'], '42')
  assert.equal(parts['.loading-screen__status'].textContent, 'Building…')
  screen.setProgress(3)
  assert.equal(parts['.loading-screen__fill'].style.width, '100%')
  assert.equal(parts['.loading-screen__status'].textContent, 'Building…', 'no label keeps the previous one')
  screen.setProgress(-1)
  assert.equal(parts['.loading-screen__fill'].style.width, '0%')
})

test('finish fades out, removes the element on transitionend, and is idempotent', async () => {
  const { doc, el, parts } = fakeDom()
  const screen = new LoadingScreen({ doc })
  const done = screen.finish()
  assert.equal(el.classList.has('is-done'), true)
  assert.equal(parts['.loading-screen__fill'].style.width, '100%')
  assert.equal(el.removed, false, 'stays during the fade')
  el.listeners.transitionend()
  await done
  assert.equal(el.removed, true)
  await screen.finish() // second call resolves immediately
  screen.setProgress(0.1)
  assert.equal(parts['.loading-screen__fill'].style.width, '100%', 'no updates after finish')
})

test('finish still removes the element when no transition runs (reduced motion)', async () => {
  const { doc, el } = fakeDom()
  await new LoadingScreen({ doc }).finish() // transitionend never fires; the fallback timer does it
  assert.equal(el.removed, true)
})
