// 11G.1 — first-time player journey: a screenshot + layout audit at every step (evidence for the heuristic audit).
// Usage: node tests/browser/t11gjourney.mjs [url] [outDir] [WxH] (FOUYE_SHOTS=1 to write into docs/, see cdp.evidence)
import { writeFileSync } from 'node:fs'
import { launch, checker, evidence } from './cdp.mjs'
import { BASE, hideDebugOverlays, layoutAudit, place } from './common.mjs'

const out = process.argv[3] ?? 'docs/screenshots/phase-11g/before'
const [W, H] = (process.argv[4] ?? '1280x720').split('x').map(Number)
const c = checker('t11gjourney')
const page = await launch(BASE + '?debug', { width: W, height: H })
const log = []
let n = 0
async function shot (label) {
  await page.sleep(350)
  const file = `${out}/${String(++n).padStart(2, '0')}-${label}.jpg`
  await page.screenshot(file)
  const a = await layoutAudit(page)
  log.push({ step: label, ...a })
  const bad = a.overlaps.length + a.clipped.length + a.offscreen.length
  console.log(`${bad ? '!' : ' '} ${label}${bad ? '  ' + JSON.stringify(a) : ''}`)
}
/** Closes panels / the pause menu until the game is in play again. */
async function toPlay () {
  for (let i = 0; i < 5 && await page.eval('FOUYE.flow.ui.isOpen || FOUYE.flow.state === "PAUSED"'); i++) { await page.press('Escape'); await page.sleep(200) }
}
const click = (re, sel = '.panel button') => page.eval(`(() => { const b = [...document.querySelectorAll('${sel}')].filter((x) => x.offsetParent).find((x) => ${re}.test(x.textContent)); b?.click(); return !!b })()`)
try {
  // Loading screen (first paint) and the main menu.
  await page.sleep(250); await page.screenshot(`${out}/00-loading.jpg`)
  await page.waitFor('window.FOUYE && FOUYE.flow.state === "MENU"', 30000)
  await page.eval('localStorage.clear(), true'); await hideDebugOverlays(page)
  await page.eval(`window.__toasts = []; FOUYE.events.on('hud:toast', (t) => window.__toasts.push(t)); true`)
  await page.sleep(1200); await shot('main-menu')
  await click('/^Controls/'); await shot('controls-guide'); await page.press('Escape')
  await click('/^Challenges/'); await shot('challenges'); await page.press('Escape')
  await click('/^Settings/'); await shot('settings'); await page.press('Escape')
  await click('/^Credits/'); await shot('credits'); await page.press('Escape')
  // Free Roam → tutorial, a few steps, then skip (the full tutorial is covered by t11faccept).
  await page.press('Enter'); await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 10000); await page.sleep(800)
  await shot('free-roam-first-frame')
  await page.press('Enter'); await shot('tutorial-campus'); await page.press('Enter'); await shot('tutorial-walk')
  await page.hold('ArrowUp', 1600); await page.sleep(900); await shot('tutorial-jump-feedback')
  await page.eval(`[...document.querySelectorAll('.tutorial-card button')].find((b) => /Skip/.test(b.textContent))?.click(), true`)
  await page.sleep(800); await shot('after-skip-first-steps')
  // Signage and directory at the hub.
  await place(page, 0, 9, 0); await shot('hub-directory-signs')
  // Navigate panel and the full map.
  await page.press('Escape'); await shot('pause-menu')
  await click('/^Navigate/'); await shot('navigate-panel'); await page.press('Escape'); await page.sleep(200)
  if (await page.eval('FOUYE.flow.state === "PAUSED"')) await page.press('Escape')
  await page.press('KeyN'); await shot('campus-map'); await page.press('KeyN')
  await toPlay()
  // Compute zone: arrows on the floor, a server, inspect, info card, network view.
  await page.eval(`FOUYE.nav.setDestination('webServers'), true`); await page.sleep(300)
  await place(page, -14, 0, Math.PI / 2); await shot('guided-to-servers')
  await place(page, -35.2, 4.5, Math.PI / 2); await page.sleep(200)
  await page.hold('ArrowUp', 400); await shot('server-actionbar')
  await page.press('KeyW'); await shot('server-inspect'); await page.press('Escape')
  await toPlay()
  await page.press('KeyD'); await shot('resource-card'); await page.press('KeyD')
  await toPlay()
  await page.press('KeyA'); await page.sleep(600); await shot('network-view'); await page.press('KeyA')
  await toPlay()
  // A failure and its recovery.
  await page.press('KeyE'); await page.sleep(300); await shot('server-switched-off')
  await page.press('KeyE')
  await toPlay()
  // Security zone: the firewall console.
  await place(page, 22, 0, -Math.PI / 2); await shot('security-zone-gate')
  await page.press('KeyS'); await shot('firewall-console')
  await page.press('KeyF'); await page.sleep(2500); await shot('firewall-test-wave')
  await click('/Identity/', '.console-tab'); await shot('iam-tab'); await toPlay()
  await toPlay()
  // Identity vaults.
  await place(page, 0, -36, 0); await shot('identity-vaults')
  // Harborwalk, then back to the hub through the pause menu.
  await place(page, 40, 31, Math.PI); await shot('harborwalk')
  await page.press('Escape'); await click('/Return to Central Hub/'); await page.sleep(800); await shot('returned-to-hub')
  await toPlay()
  // Overview camera.
  await page.press('KeyV'); await page.sleep(1500); await shot('overview'); await page.press('KeyV'); await page.sleep(800)
  // Pause → resume → quit to menu.
  await page.press('Escape'); await click('/^Resume/'); await page.sleep(400)
  c.ok(await page.eval('FOUYE.flow.state') === 'FREE_ROAM', 'Resume returns to play')
  await page.press('Escape'); await click('/Quit to Menu/'); await page.waitFor('FOUYE.flow.state === "MENU"', 5000)
  await shot('back-to-main-menu')
  const issues = log.filter((l) => l.overlaps.length + l.clipped.length + l.offscreen.length)
  writeFileSync(evidence(`${out}/layout-audit.json`), JSON.stringify(log, null, 2))
  c.ok(true, `journey captured: ${n} steps, ${issues.length} with layout issues`)
} catch (e) { c.ok(false, 'script error', e.message) }
c.done(page)
await page.close()
