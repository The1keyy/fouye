// Phase 13.1 — extended-play soak (~10 min): repeated rounds of real play (arrow-key walking and sprinting, a
// firewall test wave, a Level 1 start → exit, pause → main menu → Free Roam), with a snapshot after garbage collection
// every round: JS heap, DOM nodes, GPU resources (geometries / textures / programs), EventBus handlers, audio voices.
// Pass = no steady growth after a warm-up of WARMUP rounds (one full cycle, so every feature, e.g. the campus map
// opened every 3rd round, has made its one-time lazy allocations): resource counts constant, heap late − early ≤ 3 MB.
// Usage: node tests/browser/t13soak.mjs [url] [minutes] — or re-score a saved run: node tests/browser/t13soak.mjs --from <soak.json>
// Writes only `phase-13/soak.json` (temp folder unless FOUYE_SHOTS=1).
import { readFileSync, writeFileSync } from 'node:fs'
import { launch, checker, evidence } from './cdp.mjs'
import { BASE, hideDebugOverlays, place } from './common.mjs'

const WARMUP = 3 // rounds excluded from the growth checks (one full cycle of every activity)
const c = checker('t13soak')

/** Growth after the warm-up: max − min of every count, and late − early third averages. */
function analyse (snaps) {
  const keys = ['heapMB', 'dom', 'geo', 'tex', 'prog', 'handlers']
  const steady = snaps.filter((s) => s.round > WARMUP)
  const third = Math.max(1, Math.floor(steady.length / 3))
  const avg = (arr, k) => arr.reduce((sum, x) => sum + x[k], 0) / arr.length
  const growth = Object.fromEntries(keys.map((k) => [k, +(avg(steady.slice(-third), k) - avg(steady.slice(0, third), k)).toFixed(2)]))
  const range = Object.fromEntries(keys.map((k) => { const v = steady.map((s) => s[k]); return [k, +(Math.max(...v) - Math.min(...v)).toFixed(2)] }))
  return { growth, range }
}

/** The pass/fail checks, shared by a live run and a re-score of a saved run. */
function judge (snaps, rounds, minutes) {
  c.ok(rounds >= 6, `soak ran ${rounds} rounds over ${minutes} min (first ${WARMUP} = warm-up)`)
  const { growth, range } = analyse(snaps)
  console.log('after warm-up — max − min:', JSON.stringify(range), '· late − early (averages):', JSON.stringify(growth))
  c.ok(range.geo === 0 && range.tex === 0 && range.prog === 0, 'no GPU resource growth after warm-up (geometries, textures, programs constant)', JSON.stringify(range))
  c.ok(range.dom <= 5 && range.handlers === 0, 'no DOM node or EventBus handler growth after warm-up', `dom ±${range.dom}, handlers ±${range.handlers}`)
  c.ok(growth.heapMB <= 3, 'JS heap after GC stable (late − early ≤ 3 MB)', `${growth.heapMB} MB`)
  c.ok(snaps.every((s) => s.contexts <= 1) && new Set(snaps.slice(1).map((s) => s.oscillators)).size === 1, 'audio: one context and the same pad for the whole soak')
  return { growth, range }
}

if (process.argv[2] === '--from') {
  const saved = JSON.parse(readFileSync(process.argv[3], 'utf8'))
  console.log(`re-scoring ${process.argv[3]} (${saved.date})`)
  judge(saved.snaps, saved.rounds, saved.minutes)
  c.done()
  process.exit()
}

const minutes = Number(process.argv[3] ?? 10)
const page = await launch(BASE + '?debug', { width: 1280, height: 720 })
const P = (e) => page.eval(e)
await page.waitFor('window.FOUYE && FOUYE.flow.state === "MENU"', 30000)
await P('localStorage.clear(), FOUYE.progress.setFlag("tutorial:done"), true')
await hideDebugOverlays(page)
await page.press('Enter'); await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 10000); await page.sleep(1500)

const gc = async () => { await page.send('HeapProfiler.enable'); await page.send('HeapProfiler.collectGarbage'); await page.sleep(300) }
const snap = async (round) => {
  await page.waitFor(`!document.querySelector('.hud-toast')`, 12000).catch(() => {})
  await gc()
  return P(`(() => { const i = FOUYE.debug.info; const a = FOUYE.audio.stats()
    return { round: ${round}, t: Math.round(performance.now() / 1000), heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1), dom: document.getElementsByTagName('*').length,
      geo: i.geometries, tex: i.textures, prog: i.programs, handlers: [...FOUYE.events._handlers.values()].reduce((s, h) => s + (h.size ?? h.length ?? 0), 0),
      voices: a.voices ?? 0, contexts: a.contexts, oscillators: a.modules.music?.oscillators ?? 0, state: FOUYE.flow.state } })()`)
}

/** One round of mixed play (≈ 50–60 s). */
async function round (n) {
  await place(page, 0, 18, 0)
  await page.hold('ArrowUp', 2500)
  await page.keyDown('ShiftLeft'); await page.hold('ArrowLeft', 2000); await page.keyUp('ShiftLeft')
  await page.press('Space'); await page.sleep(900)
  await place(page, 24, 0, -Math.PI / 2)
  await P('FOUYE.firewall.sendWave(), true'); await page.sleep(9000)
  await place(page, 0, -34, Math.PI)
  await page.hold('ArrowDown', 1500)
  await P('FOUYE.challenge.start(1), true'); await page.sleep(4000)
  await page.hold('ArrowUp', 2000)
  await P('FOUYE.challenge.exit({ silent: true }), true'); await page.sleep(1500)
  await page.press('Escape'); await page.waitFor('FOUYE.flow.state === "PAUSED"', 5000)
  await P('FOUYE.flow.quitToMenu(), true'); await page.waitFor('FOUYE.flow.state === "MENU"', 5000); await page.sleep(800)
  await page.press('Enter'); await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 5000)
  await P(`FOUYE.events.emit('nav:arrived', {}), true`)
  await page.sleep(2000)
  if (n % 3 === 0) { await page.press('KeyN'); await page.sleep(800); await page.press('Escape'); await page.sleep(500) }
}

const snaps = [await snap(0)]
const t0 = Date.now()
let n = 0
while (Date.now() - t0 < minutes * 60000) {
  n++
  await round(n)
  snaps.push(await snap(n))
  const s = snaps.at(-1)
  console.log(`round ${n} t=${s.t}s heap ${s.heapMB} MB dom ${s.dom} geo ${s.geo} tex ${s.tex} prog ${s.prog} handlers ${s.handlers} voices ${s.voices} osc ${s.oscillators}`)
}
const ran = +((Date.now() - t0) / 60000).toFixed(1)
const { growth, range } = judge(snaps, n, ran)
writeFileSync(evidence('docs/screenshots/phase-13/soak.json'), JSON.stringify({ date: new Date().toISOString(), url: BASE, minutes: ran, rounds: n, warmup: WARMUP, growth, range, snaps }, null, 1))
c.done(page)
await page.close()
