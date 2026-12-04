// Phase 13.5 — Glossary and Credits panels in the release build: content, keyboard use, and screenshots.
// Usage: node tests/browser/t13panels.mjs [url] — screenshots to `phase-13/` (temp folder unless FOUYE_SHOTS=1).
import { launch, checker } from './cdp.mjs'
import { BASE, hideDebugOverlays } from './common.mjs'

const c = checker('t13panels')
const page = await launch(BASE + '?debug', { width: 1280, height: 720 })
const P = (e) => page.eval(e)
const out = 'docs/screenshots/phase-13'
try {
  await page.waitFor('window.FOUYE && FOUYE.flow.state === "MENU"', 30000)
  await P('localStorage.clear(), FOUYE.progress.setFlag("tutorial:done"), FOUYE.progress.setFlag("firstSteps:done"), true')
  await hideDebugOverlays(page)
  // Credits from the main menu (keyboard: arrows to the item, Enter).
  for (let i = 0; i < 6 && !(await P(`document.activeElement?.textContent?.startsWith('Credits')`)); i++) { await page.press('ArrowDown'); await page.sleep(120) }
  await page.press('Enter'); await page.sleep(500)
  c.ok(await P('FOUYE.flow.ui.isShowing("credits")'), 'Credits opens from the main menu with the keyboard')
  const card = `document.getElementById('panel-title-credits').closest('.panel')`
  const credits = await P(`[...${card}.querySelectorAll('.panel-section__title')].map((e) => e.textContent)`)
  c.ok(['Built with', 'Third-party code', 'Graphics', 'Audio', 'Campus', 'Development'].every((h) => credits.includes(h)), 'credits sections shown', credits.join(' · '))
  c.ok(await P(`/AI-assisted/.test(${card}.textContent)`), 'AI-assisted development is disclosed')
  const fit = await P(`(() => { const p = ${card}; const back = p.querySelector('.panel__footer button').getBoundingClientRect(); return { fits: p.scrollHeight <= p.clientHeight + 1, back: Math.round(back.bottom) } })()`)
  c.ok(fit.fits && fit.back <= 720, 'all credits and the Back button visible at 1280×720 without scrolling', `Back bottom at ${fit.back} px`)
  await page.screenshot(`${out}/credits.jpg`)
  await page.press('Escape'); await page.sleep(300)
  c.ok(!(await P('FOUYE.flow.ui.isShowing("credits")')) && await P('FOUYE.flow.ui.isShowing("main-menu")'), 'Esc closes Credits back to the main menu')

  // Glossary from the pause menu: empty state first, then every term after reading all terminals.
  for (let i = 0; i < 6 && !(await P(`document.activeElement?.textContent?.startsWith('Free Roam')`)); i++) { await page.press('ArrowUp'); await page.sleep(120) }
  await page.press('Enter'); await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 10000); await page.sleep(800)
  await page.press('Escape'); await page.waitFor('FOUYE.flow.state === "PAUSED"', 5000)
  const clickBtn = (t) => P(`(() => { const b = [...document.querySelectorAll('.panel button')].filter((x) => x.offsetParent).find((x) => x.textContent.startsWith('${t}')); b?.click(); return !!b })()`)
  await clickBtn('Glossary'); await page.sleep(400)
  c.ok(await P(`/No terms unlocked yet/.test(document.getElementById('panel-title-glossary').closest('.panel').textContent)`), 'empty glossary explains how to unlock terms')
  await page.press('Escape'); await page.sleep(300)
  await P('(Object.keys(FOUYE.progress.terminals).forEach((id) => FOUYE.progress.discover(id)), true)')
  await clickBtn('Glossary'); await page.sleep(400)
  const n = await P(`document.querySelectorAll('.term-list--glossary dt').length`)
  c.ok(n === 35, 'all 35 terms listed after reading every terminal', `${n}`)
  const sorted = await P(`(() => { const t = [...document.querySelectorAll('.term-list--glossary dt')].map((e) => e.textContent); return t.every((x, i) => i === 0 || t[i - 1].localeCompare(x) <= 0) })()`)
  c.ok(sorted, 'terms in alphabetical order')
  c.ok(await P(`(() => { const l = document.querySelector('.term-list--glossary'); return l.scrollHeight > l.clientHeight && getComputedStyle(l).overflowY === 'auto' })()`), 'long list scrolls inside the panel')
  await page.screenshot(`${out}/glossary.jpg`)
  // Keyboard (13.6 fix): the list is focused on open, ↓ / PgDn scroll it, Tab moves to Back and stays in the panel.
  c.ok(await P(`document.activeElement.classList.contains('term-list--glossary') && document.activeElement.getAttribute('role') === 'region'`), 'the term list has focus on open (labelled region)')
  for (let i = 0; i < 4; i++) await page.press('ArrowDown')
  await page.press('PageDown'); await page.sleep(250)
  const scrolled = await P(`document.querySelector('.term-list--glossary').scrollTop`)
  c.ok(scrolled > 100, 'arrow keys and Page Down scroll the list', `scrollTop ${scrolled}`)
  await page.press('Tab'); await page.sleep(150)
  c.ok(await P(`document.activeElement.textContent.startsWith('Back')`), 'Tab moves to Back')
  await page.press('Tab'); await page.sleep(150)
  c.ok(await P(`!!document.activeElement.closest('.panel')`), 'Tab keeps focus inside the panel')
  await page.press('Escape'); await page.sleep(300)
  c.ok(await P('FOUYE.flow.ui.isShowing("pause-menu")'), 'Esc returns to the pause menu')
  c.ok(await P('FOUYE.player.controller.speed') === 0, 'no movement while panels were open')
} catch (e) { c.ok(false, 'script error', e.message) }
c.done(page)
await page.close()
