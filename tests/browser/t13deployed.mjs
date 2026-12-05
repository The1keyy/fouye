// Phase 13.9 — black-box check of the deployed site (GitHub Pages). It uses only what a visitor gets: the DOM, the
// network log and the keyboard. No `window.FOUYE` (the public build compiles debug mode out, which is checked here).
// Usage: node tests/browser/t13deployed.mjs [url] — screenshots go to `docs/screenshots/phase-13/deployed/` only with
// FOUYE_SHOTS=1.
import { launch, checker } from './cdp.mjs'

const URL_ = process.argv[2] ?? 'https://the1keyy.github.io/fouye/'
const out = 'docs/screenshots/phase-13/deployed'
const c = checker('t13deployed')
const shown = (id) => `(() => { const t = document.getElementById('panel-title-${id}'); return !!t && !t.closest('[hidden]') })()`
const resources = `performance.getEntriesByType('resource').map((r) => ({ name: r.name, status: r.responseStatus }))`

/** Opens the URL and waits until the main menu is showing (or an error screen appears). */
async function open (url) {
  const t0 = Date.now()
  const page = await launch(url, { width: 1280, height: 720 })
  await page.waitFor(`${shown('main-menu')} || !!document.querySelector('.fatal-error')`, 60000)
  return { page, seconds: +((Date.now() - t0) / 1000).toFixed(1) }
}

const { page, seconds } = await open(URL_)
const P = (e) => page.eval(e)
try {
  c.ok(URL_.startsWith('https://'), 'served over HTTPS', URL_)
  c.ok(!(await P('!!document.querySelector(".fatal-error")')), 'loads to the main menu without the error screen', `${seconds} s from browser launch`)
  await page.waitFor('!document.getElementById("loading-screen")', 10000).catch(() => {})
  c.ok(await P('!document.getElementById("loading-screen") || getComputedStyle(document.getElementById("loading-screen")).opacity === "0"'), 'loading screen cleared')
  const res = await P(resources)
  const origin = new URL(URL_)
  const bad = res.filter((r) => r.status && r.status >= 400)
  c.ok(bad.length === 0, 'every requested file loads (no 4xx/5xx)', `${res.length} files`)
  c.ok(res.every((r) => new URL(r.name).host === origin.host && new URL(r.name).pathname.startsWith(origin.pathname)), 'all files come from the site folder (relative paths, no external hosts)')
  c.ok(!res.some((r) => /debug/i.test(r.name)), 'no Debug chunk requested')
  c.ok(await P('typeof window.FOUYE === "undefined"'), 'no window.FOUYE debug handle')
  await page.sleep(1000); await page.screenshot(`${out}/menu.jpg`)

  await page.press('Enter')
  await page.waitFor(`!${shown('main-menu')} && !document.querySelector('.hud').hidden`, 15000).catch(() => {})
  c.ok(await P(`!${shown('main-menu')} && !document.querySelector('.hud').hidden`), 'Enter starts play: menu closes, HUD shows')
  await page.sleep(2500); await page.hold('ArrowUp', 1200); await page.sleep(600)
  await page.screenshot(`${out}/play.jpg`)
  // Close any onboarding card first (Esc closes an open panel; a second Esc then opens the pause menu).
  for (let i = 0; i < 4 && !(await P(shown('pause-menu'))); i++) { await page.press('Escape'); await page.sleep(400) }
  c.ok(await P(shown('pause-menu')), 'Esc opens the pause menu')
  for (let i = 0; i < 4 && await P(shown('pause-menu')); i++) { await page.press('Escape'); await page.sleep(400) }
  await page.press('KeyN'); await page.sleep(800)
  c.ok(await P(shown('campus-map')), 'N opens the campus map')
  await page.screenshot(`${out}/campus-map.jpg`)
  await page.press('KeyN'); await page.sleep(400)
} catch (e) { c.ok(false, 'script error', e.message) }
const warnings = [...page.console]
await page.close()

// ?debug must do nothing on the public site.
const dbg = await open(URL_ + '?debug')
try {
  await dbg.page.sleep(2500)
  const P2 = (e) => dbg.page.eval(e)
  c.ok(await P2('typeof window.FOUYE === "undefined"'), '?debug: no window.FOUYE')
  c.ok(!(await P2(resources)).some((r) => /debug/i.test(r.name)), '?debug: no Debug chunk requested')
  c.ok(await P2('!document.querySelector(".lil-gui") && !document.querySelector("#stats, canvas[width=\'80\']")'), '?debug: no stats or tweak panel')
} catch (e) { c.ok(false, '?debug script error', e.message) }
dbg.page.console.unshift(...warnings)
c.done(dbg.page)
await dbg.page.close()
