// Phase 13.7 — graceful failure without WebGL: Chrome with WebGL disabled must show the readable "could not start"
// box (main.js showFatalError), not a blank page or a stack trace. Usage: node tests/browser/t13nowebgl.mjs [url]
import { launch, checker } from './cdp.mjs'
import { BASE } from './common.mjs'

const c = checker('t13nowebgl')
const page = await launch(BASE, { extraArgs: ['--disable-webgl', '--disable-3d-apis'] })
try {
  await page.waitFor(`!!document.querySelector('.fatal-error')`, 30000)
  const box = await page.eval(`(() => { const b = document.querySelector('.fatal-error'); const r = b.getBoundingClientRect(); return { title: b.querySelector('h1').textContent, text: b.querySelector('p').textContent, role: b.getAttribute('role'), visible: r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight, webgl: !!document.createElement('canvas').getContext('webgl2') } })()`)
  c.ok(!box.webgl, 'WebGL 2 really unavailable in this browser session')
  c.ok(box.title === 'FOUYE could not start' && /WebGL 2/.test(box.text), 'readable WebGL message instead of a blank page', box.text)
  c.ok(box.role === 'alert' && box.visible, 'announced to screen readers (role="alert") and fully on screen')
  c.ok(await page.eval(`!document.querySelector('.loading-screen') || getComputedStyle(document.querySelector('.loading-screen')).display === 'none' || document.querySelector('.loading-screen').classList.contains('is-done')`), 'the loading screen does not hide the message')
  await page.screenshot('docs/screenshots/phase-13/browsers/no-webgl.jpg')
} catch (e) { c.ok(false, 'script error', e.message) }
// The one expected console line is the game's own "[FOUYE] Failed to start" error report.
page.console.splice(0, page.console.length, ...page.console.filter((l) => !/\[FOUYE\] Failed to start|THREE\.WebGLRenderer|WebGL context/.test(l)))
c.done(page)
await page.close()
