// 11G.7 — performance baseline. Run against the PRODUCTION build on mains power:
//   npm run build && npx vite preview --port 5198 --strictPort
//   node tests/browser/t11gperf.mjs http://localhost:5198/ [label]
// Without a label the run is the baseline (perf/baseline.json + screenshots). With a label (e.g. after-g18) it goes to
// perf/<label>/ and every row is compared with perf/baseline.json, which is never overwritten by a labelled run.
// Per quality preset × location: frame interval p50/p95/p99 (display-paced, so ≤ 60 FPS), CPU work per frame
// (the whole loop tick: updates + render submission; GPU time is not visible here), renderer.info, JS heap,
// DOM nodes and DOM mutations/s. Plus load time and 5 menu ⇄ play cycles checking for growth.
// Headless Chrome on this Mac with a 1280×720 viewport at devicePixelRatio 2 (so the presets' pixel-ratio caps matter).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { launch, checker, evidence } from './cdp.mjs'
import { BASE, hideDebugOverlays, place } from './common.mjs'

const label = process.argv[3]
const base = 'docs/screenshots/phase-11g/perf'
const out = label ? `${base}/${label}` : base
const c = checker('t11gperf')
const page = await launch('about:blank')
await page.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 2, mobile: false })
// FOUYE_QUERY adds URL flags (Phase 12: FOUYE_QUERY=noaudio for the audio-off side of the A/B comparison).
await page.send('Page.navigate', { url: BASE + '?debug' + (process.env.FOUYE_QUERY ? '&' + process.env.FOUYE_QUERY : '') })

// ---- Load time: navigation start → main menu ready (polled every 20 ms in the page's clock) ----
let loadMs = null
for (let i = 0; i < 1500 && loadMs === null; i++) {
  try { loadMs = await page.eval(`window.FOUYE?.flow?.state === 'MENU' ? Math.round(performance.now()) : null`) } catch {}
  if (loadMs === null) await page.sleep(20)
}
const nav = await page.eval(`(() => { const n = performance.getEntriesByType('navigation')[0]; return { dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), transferKB: Math.round(performance.getEntriesByType('resource').reduce((s, r) => s + (r.transferSize || 0), 0) / 1024) } })()`)
await page.eval('localStorage.clear(), FOUYE.progress.setFlag("tutorial:done"), true')
await hideDebugOverlays(page)

const SAMPLE = (ms) => `new Promise((res) => {
  const loop = FOUYE.loop; const tick = loop.tick; const work = []; const gaps = []; let last = 0; let muts = 0
  loop.tick = function (t) { const a = performance.now(); tick.call(this, t); work.push(performance.now() - a); if (last) gaps.push(t - last); last = t }
  const mo = new MutationObserver((l) => { muts += l.length }); mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true })
  setTimeout(() => {
    loop.tick = tick; mo.disconnect()
    const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }
    const i = FOUYE.debug.info
    res({ fps: Math.round(1000 / (gaps.reduce((s, g) => s + g, 0) / gaps.length)), p50: +q(gaps, 0.5).toFixed(1), p95: +q(gaps, 0.95).toFixed(1), p99: +q(gaps, 0.99).toFixed(1),
      cpu50: +q(work, 0.5).toFixed(2), cpu95: +q(work, 0.95).toFixed(2), calls: i.drawCalls, tris: i.triangles, geo: i.geometries, tex: i.textures, prog: i.programs,
      heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), dom: document.getElementsByTagName('*').length, mutPerS: Math.round(muts / (${ms} / 1000)) })
  }, ${ms})
})`
const LOCATIONS = [
  ['hub', async () => place(page, 0, 18, 0)],
  ['beacon close-up', async () => place(page, 0, 8, 0)],
  ['compute aisle', async () => place(page, -30, 4, Math.PI / 2)],
  ['security gate + test wave', async () => { await place(page, 24, 0, -Math.PI / 2); await page.eval('FOUYE.firewall.sendWave(), true') }],
  ['identity vaults', async () => place(page, 0, -40, 0)],
  ['harborwalk + pier', async () => place(page, 40, 30, -Math.PI / 2)],
  ['overview (V)', async () => { await place(page, 0, 18, 0); await page.press('KeyV'); await page.sleep(1500) }]
]
const results = {}
const gc = async () => { await page.send('HeapProfiler.enable'); await page.send('HeapProfiler.collectGarbage'); await page.sleep(300) }
try {
  await page.press('Enter'); await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 10000); await page.sleep(1500)
  for (const preset of ['low', 'medium', 'high']) {
    await page.eval(`FOUYE.settings.set('quality', '${preset}'), true`); await page.sleep(800)
    for (const [name, go] of LOCATIONS) {
      console.error(`  … ${preset} · ${name}`) // progress (stderr)
      await go(); await page.sleep(1500)
      const r = await page.eval(SAMPLE(4000))
      results[`${preset} · ${name}`] = r
      if (preset === 'high') await page.screenshot(`${out}/${name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, '')}.jpg`)
      if (name.startsWith('overview')) { await page.press('KeyV'); await page.sleep(800) }
    }
  }
  const rows = Object.entries(results)
  console.log('  preset · location              FPS  p50   p95   p99   cpu50 cpu95  calls  tris   geo tex prog heapMB dom  mut/s')
  for (const [k, r] of rows) console.log(`  ${k.padEnd(32)} ${String(r.fps).padStart(3)} ${String(r.p50).padStart(5)} ${String(r.p95).padStart(5)} ${String(r.p99).padStart(5)}  ${String(r.cpu50).padStart(5)} ${String(r.cpu95).padStart(5)}  ${String(r.calls).padStart(4)} ${String((r.tris / 1000).toFixed(1) + 'k').padStart(6)} ${String(r.geo).padStart(4)} ${String(r.tex).padStart(3)} ${String(r.prog).padStart(3)} ${String(r.heapMB).padStart(6)} ${String(r.dom).padStart(4)} ${String(r.mutPerS).padStart(5)}`)
  if (label && existsSync(`${base}/baseline.json`)) {
    const b = JSON.parse(readFileSync(`${base}/baseline.json`, 'utf8'))
    console.log(`  compared with the baseline of ${b.date}: Δ FPS · Δ p99 ms · Δ cpu95 ms · Δ calls · Δ tris`)
    for (const [k, r] of rows) {
      const o = b.results[k]; if (!o) continue
      const d = (a, z, f = 0) => { const v = +(a - z).toFixed(f); return (v > 0 ? '+' : '') + v }
      console.log(`  ${k.padEnd(32)} ${d(r.fps, o.fps).padStart(4)} ${d(r.p99, o.p99, 1).padStart(6)} ${d(r.cpu95, o.cpu95, 2).padStart(6)} ${d(r.calls, o.calls).padStart(4)} ${d(r.tris, o.tris).padStart(6)}`)
    }
    console.log(`  load: ${loadMs} ms (baseline ${b.loadMs} ms)`)
  }
  console.log(`  load: menu ready ${loadMs} ms after navigation (DOMContentLoaded ${nav.dcl} ms, load ${nav.load} ms, ${nav.transferKB} KB transferred)`)
  c.ok(rows.every(([, r]) => r.calls <= 150), 'draw calls ≤ 150 everywhere (incl. shadow + bloom passes)', Math.max(...rows.map(([, r]) => r.calls)) + ' max')
  c.ok(rows.every(([, r]) => r.cpu95 < 8), 'CPU work per frame p95 < 8 ms (half a 60 Hz frame) everywhere', Math.max(...rows.map(([, r]) => r.cpu95)) + ' ms max')
  const high = rows.filter(([k]) => k.startsWith('high'))
  c.ok(high.every(([, r]) => r.fps >= 55), 'High preset ≥ 55 FPS at every location', high.map(([k, r]) => `${k.slice(7)} ${r.fps}`).join(', '))
  c.ok(loadMs !== null && loadMs < 5000, 'main menu ready < 5 s after navigation (local server)', `${loadMs} ms`)

  // ---- Menu ⇄ play cycles: nothing should keep growing ----
  // Wait until timed toasts have expired, so only lasting nodes are compared.
  const settle = () => page.waitFor(`!document.querySelector('.hud-toast, .toast')`, 15000).catch(() => {})
  const classes = () => page.eval(`(() => { const m = {}; for (const e of document.querySelectorAll('body *')) { const k = e.tagName + '.' + ((e.className?.baseVal ?? e.className) || '').toString().split(' ')[0]; m[k] = (m[k] ?? 0) + 1 } return m })()`)
  const snap = async () => { await settle(); await gc(); return page.eval(`(async () => { const i = FOUYE.debug.info; return { geo: i.geometries, tex: i.textures, prog: i.programs, heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), dom: document.getElementsByTagName('*').length } })()`) }
  const listeners = async () => {
    let n = 0
    for (const expr of ['window', 'document']) {
      const { result } = await page.send('Runtime.evaluate', { expression: expr })
      n += (await page.send('DOMDebugger.getEventListeners', { objectId: result.objectId })).listeners.length
    }
    return n + await page.eval(`[...FOUYE.events._handlers.values()].reduce((s, set) => s + (set.size ?? set.length ?? 0), 0)`)
  }
  const cycle = async () => {
    await page.press('Escape'); await page.waitFor('FOUYE.flow.state === "PAUSED"', 5000)
    await page.eval('FOUYE.flow.quitToMenu(), true'); await page.waitFor('FOUYE.flow.state === "MENU"', 5000); await page.sleep(400)
    await page.press('Enter'); await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 5000); await page.sleep(600)
  }
  await cycle() // warm-up: the pause menu panel mounts on first use (one-time, not per cycle)
  const before = { ...(await snap()), listeners: await listeners() }
  const classesBefore = await classes()
  for (let i = 0; i < 5; i++) await cycle()
  await page.sleep(800)
  const after = { ...(await snap()), listeners: await listeners() }
  console.log('  cycles: before', JSON.stringify(before), '→ after 5 menu ⇄ play', JSON.stringify(after))
  const classesAfter = await classes()
  const grew = Object.entries(classesAfter).filter(([k, n]) => n > (classesBefore[k] ?? 0)).map(([k, n]) => `${k} ${classesBefore[k] ?? 0}→${n}`)
  if (grew.length) console.log('  grew:', grew.join(', '))
  c.ok(after.geo <= before.geo && after.tex <= before.tex && after.prog <= before.prog, 'no GPU resource growth over 5 menu ⇄ play cycles', `geometries ${before.geo}→${after.geo}, textures ${before.tex}→${after.tex}, programs ${before.prog}→${after.prog}`)
  c.ok(after.dom <= before.dom + 5 && after.listeners <= before.listeners, 'no DOM node or listener growth', `DOM ${before.dom}→${after.dom}, listeners ${before.listeners}→${after.listeners}`)
  c.ok(after.heapMB <= before.heapMB * 1.1 + 2, 'JS heap stable after GC (≤ +10 % + 2 MB)', `${before.heapMB} → ${after.heapMB} MB`)
  writeFileSync(evidence(`${out}/${label ? 'results' : 'baseline'}.json`), JSON.stringify({ date: new Date().toISOString(), label: label ?? 'baseline', power: process.env.FOUYE_POWER ?? null, query: process.env.FOUYE_QUERY ?? null, url: BASE, viewport: '1280x720@2x', loadMs, nav, results, cycles: { before, after } }, null, 1))
} catch (e) { c.ok(false, 'script error', e.stack) }
c.done(page)
await page.close()
