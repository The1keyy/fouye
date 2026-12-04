// 11F.7 — first-time-player acceptance run with real keys (automated; NOT a human usability test).
// open → Free Roam → tutorial (16 steps) → recover from a blocked request → map (N) → Central Hub / Beacon →
// Guide me → walk there → wrong-key hint → reload keeps progress → perf readout per zone.
import { checker } from './cdp.mjs'
import { bootToPlay, hideDebugOverlays, place } from './common.mjs'

const c = checker('t11faccept')
const page = await bootToPlay({ tutorialDone: false })
const step = () => page.eval('FOUYE.tutorial.active ? FOUYE.tutorial.step.id : null')
const waitStep = async (id, ms = 8000) => { try { await page.waitFor(`FOUYE.tutorial.active && FOUYE.tutorial.step.id === '${id}'`, ms); return true } catch { return false } }
const toastSeen = (re) => page.eval(`window.__toasts.some((t) => ${re}.test(t.title + ' ' + (t.text ?? '')))`)
/** Holds ↑ and turns the camera toward the route like a player using Q/R would (K70), until `doneExpr`. */
async function followRoute (doneExpr, ms = 40000) {
  const t0 = Date.now()
  await page.keyDown('ArrowUp')
  try {
    while (Date.now() - t0 < ms) {
      if (await page.eval(doneExpr)) return true
      await page.eval(`(() => {
        const r = FOUYE.nav.route; if (!r) return false
        const p = FOUYE.player.controller.position, pts = r.points
        let best = 0, bd = Infinity
        for (let i = 0; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - p.x, pts[i][1] - p.z); if (d < bd) { bd = d; best = i } }
        let k = best; while (k < pts.length - 1 && Math.hypot(pts[k][0] - p.x, pts[k][1] - p.z) < 1.6) k++
        const dx = pts[k][0] - p.x, dz = pts[k][1] - p.z
        FOUYE.cameraRig.yaw = Math.atan2(-dx, -dz); return true
      })()`)
      await page.sleep(120)
    }
    return false
  } finally { await page.keyUp('ArrowUp') }
}

try {
  c.ok(await waitStep('welcome'), 'a new player gets the tutorial on the first Free Roam')
  await page.screenshot('docs/screenshots/phase-11f/09-tutorial-welcome.jpg')
  const firstSteps = await page.eval(`getComputedStyle(document.querySelector('.hud-objectives') ?? document.body).display`)
  c.ok(firstSteps === 'none' || !(await page.eval(`!!document.querySelector('.hud-objectives')?.offsetParent`)), 'the first-steps list steps aside while the tutorial runs')
  await page.press('Enter'); c.ok(await waitStep('campus'), 'Enter → UMass Boston Plaza step')
  await page.press('Backspace'); c.ok(await waitStep('welcome'), 'Backspace → back to the previous instruction')
  await page.press('Enter'); await waitStep('campus'); await page.press('Enter')
  c.ok(await waitStep('move'), 'walk step waits for the arrow keys')
  await page.press('KeyW'); await page.sleep(300)
  const wHint = await page.eval('FOUYE.tutorial.view?.().hint ?? document.querySelector(".tutorial-card")?.textContent ?? ""')
  c.ok(/arrow keys/.test(wHint), 'W on the walk step → "Move with the arrow keys" hint')
  c.ok((await step()) === 'move', 'the step does not advance before the action is done')
  await page.hold('ArrowUp', 1600); c.ok(await waitStep('jump'), 'walking 4 m completes the step (+ feedback)')
  await page.press('Space'); c.ok(await waitStep('rotate'), 'Space (jump) detected')
  await page.hold('KeyQ', 900); c.ok(await waitStep('zoom'), 'Q camera rotation detected')
  await page.hold('KeyX', 1200); c.ok(await waitStep('tilt'), 'X zoom detected')
  await page.hold('KeyT', 700); c.ok(await waitStep('overview'), 'T tilt detected')
  await page.press('KeyV'); await page.sleep(1500); await page.press('KeyV'); c.ok(await waitStep('map'), 'V overview out and back detected')
  await page.press('KeyN'); await page.sleep(600)
  c.ok(await page.eval(`!!document.querySelector('.panel--map')?.offsetParent`), 'N opens the full campus map')
  await page.screenshot('docs/screenshots/phase-11f/10-tutorial-map-open.jpg')
  await page.press('KeyN'); c.ok(await waitStep('navigate'), 'N closes it → navigation step')
  await page.sleep(800)
  c.ok(await page.eval(`FOUYE.nav.destination?.id === 'loadBalancer'`), 'guided to the Load Balancer by the 11C navigation')
  await page.screenshot('docs/screenshots/phase-11f/11-tutorial-follow-arrows.jpg')
  c.ok(await followRoute(`FOUYE.tutorial.step?.id === 'inspect'`), 'following the arrows arrives at the Load Balancer')
  // Face it and inspect.
  await page.eval(`(() => { const p = FOUYE.player.controller.position; FOUYE.cameraRig.yaw = Math.atan2(-(-27 - p.x), -(0 - p.z)); return true })()`)
  await page.hold('ArrowUp', 250); await page.sleep(300)
  await page.press('KeyW'); c.ok(await waitStep('function'), 'W inspect detected → explanation of its function')
  await page.screenshot('docs/screenshots/phase-11f/12-tutorial-function.jpg')
  if (await page.eval('FOUYE.flow.ui.isOpen')) { await page.press('Escape'); await page.sleep(300) }
  await page.press('Enter'); c.ok(await waitStep('request'), 'Enter → send a test request')
  await page.press('KeyF'); c.ok(await waitStep('result'), 'F detected')
  c.ok(await waitStep('results', 40000), 'the request result is detected (answered or blocked)')
  await page.screenshot('docs/screenshots/phase-11f/13-tutorial-result.jpg')
  await page.press('Enter'); c.ok(await waitStep('freeRoam'), 'results explained → Explore on your own')
  await page.press('Enter'); await page.sleep(500)
  c.ok(await page.eval(`!FOUYE.tutorial.active && FOUYE.progress.hasFlag('tutorial:done')`), 'tutorial complete and saved')

  // Recover from an incorrect action: switch the Load Balancer off, request blocked with the fix, fix it.
  await page.eval(`(() => { const p = FOUYE.player.controller.position; FOUYE.cameraRig.yaw = Math.atan2(-(-27 - p.x), -(0 - p.z)); return true })()`)
  await page.sleep(300)
  await page.eval('window.__toasts.length = 0, true')
  await page.press('KeyE'); await page.sleep(300); await page.press('KeyF')
  await page.waitFor(`window.__toasts.some((t) => /^Blocked/.test(t.title))`, 30000).catch(() => {})
  c.ok(await toastSeen('/Blocked.*Fix: walk to it and press E/'), 'incorrect action → blocked, with what to do next')
  await page.press('KeyE'); await page.sleep(300); await page.eval('window.__toasts.length = 0, true'); await page.press('KeyF')
  c.ok(await page.waitFor(`window.__toasts.some((t) => /^Answered/.test(t.title))`, 30000).then(() => true).catch(() => false), 'after the fix the request is answered (recovered)')

  // Full map → Central Hub (UMass Boston Plaza + Beacon) → Guide me → walk there.
  await page.press('KeyN'); await page.sleep(500)
  await page.eval(`[...document.querySelectorAll('.campus-map__place')].find((b) => /Central Hub/.test(b.textContent)).click(), true`)
  await page.sleep(300)
  const sel = await page.eval(`document.querySelector('.campus-map__selection')?.textContent ?? ''`)
  c.ok(/Central Hub/.test(sel) && /\d+ m/.test(sel), 'map: selecting Central Hub shows the walking distance', sel.slice(0, 80))
  await page.screenshot('docs/screenshots/phase-11f/14-map-destination.jpg')
  await page.eval(`[...document.querySelectorAll('.campus-map__selection button')].find((b) => /Guide me/.test(b.textContent)).click(), true`)
  await page.sleep(500)
  c.ok(await page.eval(`FOUYE.flow.state === 'FREE_ROAM' && !FOUYE.flow.ui.isOpen && FOUYE.nav.destination?.id === 'hub'`), 'Guide me returns to play with guidance to the hub')
  await page.eval(`window.__arrived = null; FOUYE.events.on('nav:arrived', (a) => { window.__arrived = a.id }); true`)
  c.ok(await followRoute(`window.__arrived === 'hub'`), 'following the arrows arrives at the UMass Boston Plaza / Beacon')
  await page.screenshot('docs/screenshots/phase-11f/15-arrived-beacon.jpg')

  // Wrong-key help in Free Roam.
  await page.eval('window.__toasts.length = 0, true')
  // "While standing": wait until the walk has stopped (pressing during the deceleration was a race, 11G.4).
  await page.waitFor('FOUYE.player.controller.speed < 0.05', 5000).catch(() => {})
  await page.press('KeyA'); await page.press('KeyS'); await page.sleep(400)
  if (await page.eval('FOUYE.flow.ui.isOpen')) { await page.press('Escape'); await page.sleep(200) }
  if (await page.eval('FOUYE.freeRoam?.networkView ?? false')) await page.press('KeyA')
  c.ok(await toastSeen('/Move with the arrow keys/'), 'Free Roam: A then S while standing → "Move with the arrow keys"')

  // Reload: tutorial not repeated; replay is available from the pause menu.
  await page.reload()
  await page.waitFor('window.FOUYE && FOUYE.flow.state === "MENU"', 30000)
  await hideDebugOverlays(page)
  await page.press('Enter'); await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 10000); await page.sleep(800)
  c.ok(!(await page.eval('FOUYE.tutorial.active')), 'after a reload the tutorial does not restart')
  await page.press('Escape'); await page.sleep(300)
  const pauseButtons = await page.eval(`[...document.querySelectorAll('.panel button')].filter((b) => b.offsetParent).map((b) => b.textContent).join(' | ')`)
  c.ok(/Replay tutorial/.test(pauseButtons) && /Campus map/.test(pauseButtons), 'pause menu offers Replay tutorial and Campus map')
  await page.press('Escape'); await page.sleep(300)

  // Performance readout per zone (same spots as the 11E tour).
  const perf = []
  for (const [name, x, z, yaw] of [['hub', 0, 14, 0], ['compute', -20, 0, Math.PI / 2], ['security', 20, 0, -Math.PI / 2], ['identity', 0, -28, 0], ['gateway', 0, 34, Math.PI]]) {
    await place(page, x, z, yaw); await page.sleep(1500)
    perf.push([name, await page.eval(`new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res({ fps: Math.round(n / ((performance.now() - t0) / 1000)), calls: FOUYE.debug.info.drawCalls, tris: FOUYE.debug.info.triangles }) }; requestAnimationFrame(f) })`)])
  }
  for (const [name, p] of perf) console.log(`  perf ${name}: ${p.fps} FPS, ${p.calls} draw calls, ${(p.tris / 1000).toFixed(1)}k tris`)
  c.ok(perf.every(([, p]) => p.calls <= 150), 'draw calls ≤ 150 in every zone', perf.map(([n, p]) => `${n} ${p.calls}`).join(', '))
  const mm = await page.eval(`(() => { const m = FOUYE.minimap; const t0 = performance.now(); for (let i = 0; i < 200; i++) m.draw(i * 0.1, 0, i * 0.01); return (performance.now() - t0) / 200 })()`) // the real draw (blit + route + arrow)
  c.ok(mm < 0.5, 'minimap redraw ≤ 0.5 ms (CPU side)', mm.toFixed(3) + ' ms')
} catch (e) { c.ok(false, 'script error', e.message) }
c.done(page)
await page.close()
