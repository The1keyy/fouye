// Phase 13.7 — the same cross-browser smoke test in Chrome, Edge (DevTools protocol, headless), Firefox (WebDriver
// BiDi, headed) and Safari (safaridriver, headed): load, WebGL 2, menu → play, arrow-key movement, WASD not moving,
// jump, camera, Security Console + test wave, campus map, audio after a key press, mute, a mission start/exit,
// frame rate, console warnings/errors, screenshots.
// Usage: node tests/browser/t13browsers.mjs <chrome|edge|firefox|safari> [url]
// (Edge: CHROME="/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"). Writes `phase-13/browsers/<name>.*`
// (temp folder unless FOUYE_SHOTS=1).
import { writeFileSync } from 'node:fs'
import { launch, checker, evidence } from './cdp.mjs'
import { launchFirefox, launchSafari, LOG_HOOK } from './drivers.mjs'

const name = process.argv[2]
const BASE = process.argv[3] ?? 'http://localhost:5198/'
const out = `docs/screenshots/phase-13/browsers/${name}`
const c = checker(`t13browsers ${name}`)
const report = { browser: name, url: BASE, date: new Date().toISOString(), checks: [] }
const ok = (cond, label, detail = '') => { c.ok(cond, label, detail); report.checks.push({ ok: !!cond, label, detail }) }

const t0 = Date.now()
const page = name === 'firefox' ? await launchFirefox(BASE + '?debug')
  : name === 'safari' ? await launchSafari(BASE + '?debug')
    : await launch(BASE + '?debug', { width: 1280, height: 720 })
const P = (e) => page.eval(e)
const pos = () => P('({ x: FOUYE.player.controller.position.x, z: FOUYE.player.controller.position.z })')
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const place = async (x, z, yaw) => { await P(`(() => { FOUYE.player.controller.teleport(${x}, ${z}); FOUYE.cameraRig.yaw = ${yaw}; FOUYE.cameraRig.snap(); return true })()`); await page.sleep(300) }
const toPlay = async () => { for (let i = 0; i < 5 && await P('FOUYE.flow.ui.isOpen || FOUYE.flow.state === "PAUSED"'); i++) { await page.press('Escape'); await page.sleep(250) } }

try {
  await page.waitFor('window.FOUYE && FOUYE.flow && FOUYE.flow.state === "MENU"', 90000)
  report.menuReadySeconds = +((Date.now() - t0) / 1000).toFixed(1)
  if (name === 'safari') await P(LOG_HOOK)
  report.version = page.version ?? await P('navigator.userAgent')
  report.userAgent = await P('navigator.userAgent')
  report.gl = await P(`(() => { const gl = FOUYE.renderer.webgl.getContext(); const d = gl.getExtension('WEBGL_debug_renderer_info')
    return { webgl2: typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext, version: gl.getParameter(gl.VERSION), renderer: d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE) } })()`)
  ok(report.gl.webgl2, 'WebGL 2 context', `${report.gl.version} · ${report.gl.renderer}`)
  ok(!(await P('!!document.querySelector(".fatal-error")')), 'loads to the main menu without the error screen', `${report.menuReadySeconds} s from launch (includes browser start)`)
  await P('(localStorage.clear(), FOUYE.progress.setFlag("tutorial:done"), FOUYE.progress.setFlag("firstSteps:done"), true)')
  await page.sleep(1200); await page.screenshot(`${out}-menu.jpg`)

  await page.press('Enter')
  let started = await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 3000).catch(() => false)
  if (!started && name === 'firefox') {
    // Firefox driven over WebDriver BiDi without OS window focus does not run a button's native Enter/Space
    // activation, even on a plain test page (control check in PROGRESS 13.7), so the focused menu item is clicked.
    await P('(document.activeElement.click(), true)')
    started = await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 15000).catch(() => false)
    ok(started, 'Free Roam starts from the focused menu item (clicked: native Enter activation is not automatable here)')
  } else ok(started, 'Enter starts Free Roam (keyboard menu navigation)')
  if (!started) throw new Error('did not reach Free Roam')
  await page.sleep(1500)
  await place(0, 18, 0)
  let a = await pos(); await page.hold('ArrowUp', 1500); let b = await pos()
  ok(dist(a, b) > 2, 'arrow keys move the character', `${dist(a, b).toFixed(1)} m in 1.5 s`)
  a = await pos(); await page.hold('KeyW', 700); b = await pos()
  ok(dist(a, b) < 0.2, 'W does not move the character (no WASD)', `${dist(a, b).toFixed(2)} m`)
  await toPlay()
  await page.press('Space'); await page.sleep(150)
  const air = await P('!FOUYE.player.controller.grounded')
  await page.sleep(1200)
  ok(air && await P('FOUYE.player.controller.grounded'), 'Space jumps and the character lands')
  const y0 = await P('FOUYE.cameraRig.yaw'); await page.hold('KeyQ', 600)
  ok(Math.abs(await P('FOUYE.cameraRig.yaw') - y0) > 0.1, 'Q rotates the camera')
  ok(await P('FOUYE.audio.stats().state') === 'running', 'audio running after a key press', await P('FOUYE.audio.stats().state'))
  await place(0, 13, 0); await page.sleep(1500); await page.screenshot(`${out}-hub.jpg`)

  // Frame rate over 5 s at the hub (requestAnimationFrame count; browser and display limits apply).
  report.fps = await P(`new Promise((r) => { let n = 0; const s = performance.now(); const f = () => { n++; if (performance.now() - s < 5000) requestAnimationFrame(f); else r(Math.round(n * 1000 / (performance.now() - s))) }; requestAnimationFrame(f) })`)
  report.drawCalls = await P('FOUYE.debug.info.drawCalls')
  ok(report.fps >= 30, 'frame rate at the hub (rAF, 5 s)', `${report.fps} FPS, ${report.drawCalls} draw calls`)

  await place(22, 0, -Math.PI / 2)
  await page.press('KeyS'); await page.sleep(500)
  ok(await P('FOUYE.flow.ui.isOpen'), 'S opens the Security Console')
  await page.press('KeyF'); await page.sleep(2500); await page.screenshot(`${out}-console.jpg`)
  ok(await P('FOUYE.firewall.history.length') > 0, 'F sends a test wave; the gate decides', `${await P('FOUYE.firewall.history.length')} decisions`)
  await page.press('Escape'); await page.sleep(300)
  ok(!(await P('FOUYE.flow.ui.isOpen')), 'Esc closes the console')
  await toPlay()
  await page.press('KeyN'); await page.sleep(700)
  ok(await P('FOUYE.flow.ui.isShowing("campus-map")'), 'N opens the campus map')
  await page.press('KeyN'); await page.sleep(300); await toPlay()
  await page.press('KeyM'); await page.sleep(200)
  const muted = await P('FOUYE.settings.get("muted")')
  await page.press('KeyM'); await page.sleep(200)
  ok(muted && !(await P('FOUYE.settings.get("muted")')), 'M mutes and unmutes')
  await P('(FOUYE.challenge.start(1), true)'); await page.sleep(1500)
  await toPlay()
  ok(await P('FOUYE.challenge.active'), 'a mission starts (Level 1)')
  await P('(FOUYE.challenge.exit({ silent: true }), true)'); await page.sleep(800)
  ok(!(await P('FOUYE.challenge.active')), 'the mission exits back to Free Roam')
} catch (e) { ok(false, 'script error', e.message) }

if (page.collectConsole) await page.collectConsole().catch(() => {})
report.console = [...page.console]
report.passed = report.checks.filter((x) => x.ok).length
report.total = report.checks.length
writeFileSync(evidence(`${out}.json`), JSON.stringify(report, null, 1))
console.log(`browser ${report.version} · ${report.gl?.renderer ?? '?'}`)
c.done(page)
await page.close()
