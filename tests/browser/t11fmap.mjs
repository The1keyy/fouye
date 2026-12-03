// 11F.1/11F.2 — minimap + full campus map: open/close, zoom, pan, recenter, mark (snapped), Guide me, remove.
import { checker } from './cdp.mjs'
import { bootToPlay } from './common.mjs'

const c = checker('t11fmap')
const page = await bootToPlay()
const st = () => page.eval('(({ zoom, cx, cz }) => ({ zoom, cx, cz }))(FOUYE.flow.panels.map.state)')
try {
  c.ok(await page.eval(`!!document.querySelector('.minimap')?.offsetParent`), 'minimap visible (top right)')
  await page.press('KeyN'); await page.sleep(500)
  c.ok(await page.eval(`!!document.querySelector('.panel--map')?.offsetParent && document.activeElement?.classList.contains('campus-map__canvas')`), 'N opens the map with keyboard focus on it')
  const s0 = await st()
  await page.press('KeyZ'); const s1 = await st()
  await page.press('KeyX'); await page.press('KeyX'); const s2 = await st()
  c.ok(s1.zoom === s0.zoom + 1 || s0.zoom === 3, 'Z zooms in', `${s0.zoom} → ${s1.zoom}`)
  c.ok(s2.zoom < s1.zoom, 'X zooms out', `${s1.zoom} → ${s2.zoom}`)
  await page.press('KeyZ'); await page.press('KeyZ')
  const a = await st(); await page.press('ArrowRight'); await page.press('ArrowUp'); const b = await st()
  c.ok(b.cx > a.cx && b.cz < a.cz, 'arrow keys pan the map (not the menu focus)')
  await page.press('KeyC'); const r = await st(); const p = await page.eval('[FOUYE.player.controller.position.x, FOUYE.player.controller.position.z]')
  c.ok(Math.hypot(r.cx - p[0], r.cz - p[1]) < 1, 'C centers on the player')
  // Mark a point inside a building and one in the water: both snap to walkable ground.
  const hall = await page.eval(`(() => { const s = FOUYE.flow.panels.map.state; s.cx = -27; s.cz = 0; return true })()`)
  await page.press('Enter')
  const lb = await page.eval(`(() => { const t = FOUYE.flow.panels.map.state.pick?.target; return t ? [t[0], t[1], FOUYE.nav.snap([t[0], t[1]])] : null })()`)
  c.ok(hall && lb && Math.hypot(lb[0] + 27, lb[1]) > 1.5, 'a point inside the load balancer snaps onto walkable ground', lb ? lb.slice(0, 2).map((v) => v.toFixed(1)).join(', ') : 'none')
  const w = await page.eval(`FOUYE.minimap.model.water`)
  await page.eval(`(() => { const s = FOUYE.flow.panels.map.state; s.cx = ${(w.x0 + w.x1) / 2}; s.cz = ${(w.z0 + w.z1) / 2}; return true })()`)
  await page.press('Enter')
  const wt = await page.eval(`FOUYE.flow.panels.map.state.pick?.target ?? null`)
  const onPier = wt && wt[0] >= 39 && wt[0] <= 45 // the Overlook pier deck (x 39–45) stands in the water rectangle
  const raw = [(w.x0 + w.x1) / 2, (w.z0 + w.z1) / 2]
  const inWater = wt && !onPier && wt[0] > w.x0 && wt[0] < w.x1 && wt[1] > w.z0 && wt[1] < w.z1
  const selText = await page.eval(`document.querySelector('.campus-map__selection').textContent`)
  c.ok(wt && !inWater && Math.hypot(wt[0] - raw[0], wt[1] - raw[1]) > 1, 'a point in the water snaps onto the quay / Overlook pier', wt ? wt.map((v) => v.toFixed(1)).join(', ') : selText)
  c.ok(/\d+ m walk/.test(selText), 'walking distance shown for the marked spot', selText.slice(0, 60))
  await page.screenshot('docs/screenshots/phase-11f/03-map-marked-spot.jpg')
  await page.eval(`[...document.querySelectorAll('.campus-map__selection button')].find((b) => /Guide me/.test(b.textContent)).click(), true`)
  await page.sleep(400)
  c.ok(await page.eval(`FOUYE.flow.state === 'FREE_ROAM' && !FOUYE.flow.ui.isOpen && !!FOUYE.nav.destination`), 'Guide me → back in play with a custom waypoint')
  await page.sleep(500)
  await page.screenshot('docs/screenshots/phase-11f/04-minimap-route.jpg')
  await page.press('KeyN'); await page.sleep(400)
  await page.eval(`[...document.querySelectorAll('.campus-map__selection button')].find((b) => /Remove waypoint/.test(b.textContent)).click(), true`)
  await page.sleep(200)
  c.ok(await page.eval('FOUYE.nav.destination === null'), 'Remove waypoint clears the guidance')
  await page.press('Escape'); await page.sleep(300)
  c.ok(await page.eval(`FOUYE.flow.state === 'FREE_ROAM' && !FOUYE.flow.ui.isOpen`), 'Esc closes the map back to play')
  await page.eval(`FOUYE.settings.set('showMinimap', false), true`); await page.sleep(300)
  c.ok(await page.eval(`!document.querySelector('.minimap')?.offsetParent`), 'Settings → Show minimap off hides it')
  await page.eval(`FOUYE.settings.set('showMinimap', true), true`)
} catch (e) { c.ok(false, 'script error', e.message) }
c.done(page)
await page.close()
