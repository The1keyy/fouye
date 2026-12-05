// Phase 13.10 — README screenshots from the real release build (no mock-ups, no retouching): a returning player
// (tutorial and first steps done) so the view is not covered by onboarding cards. Debug overlays are hidden.
// Usage: node tests/browser/t13readme.mjs [url] — writes `docs/screenshots/readme/*.jpg` only with FOUYE_SHOTS=1.
import { launch, checker } from './cdp.mjs'
import { BASE, hideDebugOverlays, place } from './common.mjs'

const out = 'docs/screenshots/readme'
const c = checker('t13readme')
const page = await launch(BASE + '?debug', { width: 1280, height: 720 })
const P = (e) => page.eval(e)
const shot = async (name) => { await page.waitFor(`!document.querySelector('.hud-toast')`, 15000).catch(() => {}); await page.sleep(400); await page.screenshot(`${out}/${name}.jpg`, 88) }
const toPlay = async () => {
  for (let i = 0; i < 5 && await P('FOUYE.flow.ui.isOpen || FOUYE.flow.state === "PAUSED"'); i++) { await page.press('Escape'); await page.sleep(200) }
}
try {
  await page.waitFor('window.FOUYE && FOUYE.flow.state === "MENU"', 30000)
  await P('localStorage.clear(), FOUYE.progress.setFlag("tutorial:done"), FOUYE.progress.setFlag("firstSteps:done"), FOUYE.progress.setFlag("tip:camera"), true')
  await hideDebugOverlays(page)
  await page.sleep(1500); await shot('menu')
  await page.press('Enter'); await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 10000)
  await page.sleep(2500)
  // Hero: the Central Hub, the Beacon and the CLOUD CAMPUS letters, with the player and Byte.
  await place(page, 0, 13, 0); await page.sleep(2500); await shot('hero-hub')
  // Network view in the compute aisle.
  await place(page, -18, 0, Math.PI / 2); await page.sleep(600)
  await page.press('KeyA'); await page.sleep(900); await shot('network-view'); await page.press('KeyA')
  await toPlay()
  // Firewall console during a test wave.
  await place(page, 22, 0, -Math.PI / 2); await page.sleep(500)
  await page.press('KeyS'); await page.sleep(400); await page.press('KeyF'); await page.sleep(2500); await shot('firewall-console')
  await toPlay()
  // Campus map and the overview camera.
  await place(page, 0, 13, 0)
  await page.press('KeyN'); await page.sleep(900); await shot('campus-map'); await page.press('KeyN'); await page.sleep(400)
  await toPlay()
  await page.press('KeyV'); await page.sleep(1800); await shot('overview'); await page.press('KeyV'); await page.sleep(800)
  c.ok(await P('FOUYE.flow.state') === 'FREE_ROAM', 'README screenshots captured, game still in play')
} catch (e) { c.ok(false, 'script error', e.message) }
c.done(page)
await page.close()
