// 11G.4 — world + character walk: real arrow keys (+ Shift) to every destination, sampling camera clipping
// (camera inside a camera-blocking collider), line of sight to the player (11G.10), dog distance + stuck recoveries, player stuck events, arrival.
// The camera yaw is turned toward the route in code, as a player would with Q/R (K70).
import { checker } from './cdp.mjs'
import { bootToPlay } from './common.mjs'

const out = 'docs/screenshots/phase-11g/world'
const c = checker('t11gworld')
const page = await bootToPlay()
await page.eval(`window.__stuck = 0; FOUYE.events.on('player:stuck', () => window.__stuck++); window.__arrived = null; FOUYE.events.on('nav:arrived', (a) => { window.__arrived = a.id }); true`)
const SAMPLE = `(() => {
  const cam = FOUYE.camera.position, p = FOUYE.player.controller.position, d = FOUYE.companion.model.root.position
  const inside = FOUYE.collision.colliders.some((k) => k.blocksCamera && cam.x > k.min.x + 0.02 && cam.x < k.max.x - 0.02 && cam.y > k.min.y + 0.02 && cam.y < k.max.y - 0.02 && cam.z > k.min.z + 0.02 && cam.z < k.max.z - 0.02)
  // Line of sight (11G.10): a camera-blocking collider between the camera and the player's waist or head hides the player.
  const hidden = [0.85, 1.7].some((h) => { const dx = p.x - cam.x, dy = p.y + h - cam.y, dz = p.z - cam.z, L = Math.hypot(dx, dy, dz)
    const t = FOUYE.collision.raycast(cam, { x: dx / L, y: dy / L, z: dz / L }, L - 0.4); return t !== null })
  return { inside, hidden, dog: Math.hypot(d.x - p.x, d.z - p.z), y: p.y }
})()`
async function walkTo (id, ms = 45000) {
  await page.eval(`window.__arrived = null; FOUYE.nav.setDestination('${id}'), true`)
  const t0 = Date.now(); const stats = { samples: 0, clip: 0, hidden: 0, dogMax: 0, arrived: false }
  await page.keyDown('ShiftLeft'); await page.keyDown('ArrowUp')
  try {
    while (Date.now() - t0 < ms) {
      if (await page.eval(`window.__arrived === '${id}'`)) { stats.arrived = true; break }
      await page.eval(`(() => { const r = FOUYE.nav.route; if (!r) return false; const p = FOUYE.player.controller.position, pts = r.points
        let b = 0, bd = Infinity; for (let i = 0; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - p.x, pts[i][1] - p.z); if (d < bd) { bd = d; b = i } }
        let k = b; while (k < pts.length - 1 && Math.hypot(pts[k][0] - p.x, pts[k][1] - p.z) < 1.6) k++
        FOUYE.cameraRig.yaw = Math.atan2(-(pts[k][0] - p.x), -(pts[k][1] - p.z)); return true })()`)
      const s = await page.eval(SAMPLE)
      stats.samples++; if (s.inside) stats.clip++; if (s.hidden) stats.hidden++; stats.dogMax = Math.max(stats.dogMax, s.dog)
      await page.sleep(120)
    }
  } finally { await page.keyUp('ArrowUp'); await page.keyUp('ShiftLeft') }
  await page.sleep(1500)
  const end = await page.eval(SAMPLE)
  stats.dogEnd = end.dog
  stats.hiddenEnd = end.hidden
  // "You are here" must name the place you just arrived at (11G.4: district entrances, Harborwalk hysteresis).
  stats.here = await page.eval(`FOUYE.nav.zone`)
  stats.zone = await page.eval(`(() => { const d = FOUYE.nav.destinations.find((x) => x.id === '${id}'); return d.id === 'harborwalk' ? 'harborwalk' : d.zone })()`)
  return stats
}
try {
  const ids = await page.eval(`FOUYE.nav.destinations.map((d) => d.id)`)
  const rec0 = await page.eval('FOUYE.companion.controller.recoveries')
  let n = 0
  let hiddenTotal = 0
  let samplesTotal = 0
  for (const id of ids) {
    const s = await walkTo(id)
    await page.screenshot(`${out}/${String(++n).padStart(2, '0')}-${id}.jpg`)
    c.ok(s.arrived && s.clip === 0, `walked to ${id}`, `camera inside a collider in ${s.clip}/${s.samples} samples · dog max ${s.dogMax.toFixed(1)} m, ${s.dogEnd.toFixed(1)} m after stopping`)
    c.ok(!s.hiddenEnd, `  player in view on arrival at ${id}`, `line of sight blocked in ${s.hidden}/${s.samples} walking samples`)
    hiddenTotal += s.hidden; samplesTotal += s.samples
    c.ok(s.here === s.zone, `  "You are here" at ${id}`, `${s.here} (expected ${s.zone})`)
  }
  const rec = (await page.eval('FOUYE.companion.controller.recoveries')) - rec0
  const stuck = await page.eval('window.__stuck')
  console.log(`  dog catch-ups (stuck or lagging): ${rec} · player stuck hints: ${stuck}`)
  console.log(`  player hidden behind a camera-blocking collider in ${hiddenTotal}/${samplesTotal} walking samples`)
  c.ok(stuck === 0, 'no player stuck hints on any route', String(stuck))
} catch (e) { c.ok(false, 'script error', e.message) }
c.done(page)
await page.close()
