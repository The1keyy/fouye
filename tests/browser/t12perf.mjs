// Phase 12 — audio on vs off, same build, same spots, alternating runs (off, on, on, off) so drift (thermal, battery)
// affects both sides equally. Per spot: frame interval and loop CPU (main thread, as in t11gperf) AND the CPU time of
// the whole headless-Chrome process tree (ps), which includes the Web Audio rendering thread that the loop timing
// cannot see. Usage (production preview recommended): node tests/browser/t12perf.mjs http://localhost:5198/
// Writes only `phase-12/perf-ab.json` (temp folder unless FOUYE_SHOTS=1); never touches phase-11g/perf/baseline.json.
import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { launch, evidence } from './cdp.mjs'
import { BASE, hideDebugOverlays, place } from './common.mjs'

const PORT = 9871
const WINDOW = 15000 // ms per sample
const SPOTS = [['hub', 0, 18, 0], ['compute aisle', -30, 4, Math.PI / 2], ['security gate + wave', 24, 0, -Math.PI / 2], ['harborwalk', 40, 30, -Math.PI / 2]]

/** CPU seconds used so far by Chrome's main process (found by its debugging port) and all its descendants. */
function chromeCpu () {
  const rows = execFileSync('ps', ['-axo', 'pid=,ppid=,time=,command='], { encoding: 'utf8' }).trim().split('\n').map((l) => {
    const m = /^\s*(\d+)\s+(\d+)\s+(\S+)\s+(.*)$/.exec(l)
    return m && { pid: +m[1], ppid: +m[2], time: m[3], cmd: m[4] }
  }).filter(Boolean)
  const root = rows.find((r) => r.cmd.includes(`--remote-debugging-port=${PORT}`) && !r.cmd.includes('--type='))
  if (!root) return null
  const tree = new Set([root.pid])
  for (let grew = true; grew;) { grew = false; for (const r of rows) if (!tree.has(r.pid) && tree.has(r.ppid)) { tree.add(r.pid); grew = true } }
  const secs = (t) => t.split(/[-:]/).reverse().reduce((s, v, i) => s + Number(v) * [1, 60, 3600, 86400][i], 0)
  return rows.filter((r) => tree.has(r.pid)).reduce((s, r) => s + secs(r.time), 0)
}

const SAMPLE = (ms) => `new Promise((res) => {
  const loop = FOUYE.loop; const tick = loop.tick; const work = []; const gaps = []; let last = 0
  loop.tick = function (t) { const a = performance.now(); tick.call(this, t); work.push(performance.now() - a); if (last) gaps.push(t - last); last = t }
  setTimeout(() => {
    loop.tick = tick
    const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] }
    res({ fps: Math.round(1000 / (gaps.reduce((s, g) => s + g, 0) / gaps.length)), p95: +q(gaps, 0.95).toFixed(1), cpu50: +q(work, 0.5).toFixed(2), cpu95: +q(work, 0.95).toFixed(2), calls: FOUYE.debug.info.drawCalls, heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) })
  }, ${ms})
})`

async function run (audio) {
  const page = await launch(BASE + '?debug' + (audio ? '' : '&noaudio'), { width: 1280, height: 720, port: PORT })
  await page.waitFor('window.FOUYE && FOUYE.flow.state === "MENU"', 30000)
  await page.eval('localStorage.clear(), FOUYE.progress.setFlag("tutorial:done"), FOUYE.settings.set("quality", "medium"), true')
  await hideDebugOverlays(page)
  await page.press('Enter'); await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 10000); await page.sleep(2500)
  const out = { audio, state: await page.eval('FOUYE.audio.stats().state'), spots: {} }
  for (const [name, x, z, yaw] of SPOTS) {
    await place(page, x, z, yaw)
    if (name.includes('wave')) await page.eval('FOUYE.firewall.sendWave(), true')
    await page.sleep(1500)
    const c0 = chromeCpu()
    const r = await page.eval(SAMPLE(WINDOW))
    const c1 = chromeCpu()
    out.spots[name] = { ...r, chromeCpuPct: c0 === null || c1 === null ? null : +((100 * (c1 - c0)) / (WINDOW / 1000)).toFixed(1), voices: audio ? (await page.eval('FOUYE.audio.stats().peakVoices')) : 0 }
    console.log(`${audio ? 'on ' : 'off'} ${name.padEnd(22)} fps ${r.fps} p95 ${r.p95} cpu95 ${r.cpu95} ms calls ${r.calls} chrome ${out.spots[name].chromeCpuPct} %`)
  }
  out.console = page.console
  await page.close()
  await new Promise((resolve) => setTimeout(resolve, 3000))
  return out
}

const runs = []
for (const audio of [false, true, true, false]) runs.push(await run(audio))
const mean = (audio, spot, key) => { const v = runs.filter((r) => r.audio === audio).map((r) => r.spots[spot][key]); return +(v.reduce((s, x) => s + x, 0) / v.length).toFixed(2) }
const summary = Object.fromEntries(SPOTS.map(([s]) => [s, Object.fromEntries(['fps', 'p95', 'cpu95', 'calls', 'chromeCpuPct'].map((k) => [k, { off: mean(false, s, k), on: mean(true, s, k) }]))]))
console.log('\nmean of 2 runs each (off → on):')
for (const [s, v] of Object.entries(summary)) console.log(`  ${s.padEnd(22)} ${Object.entries(v).map(([k, x]) => `${k} ${x.off} → ${x.on}`).join(' · ')}`)
const power = execFileSync('pmset', ['-g', 'ps'], { encoding: 'utf8' }).split('\n')[0]
writeFileSync(evidence('docs/screenshots/phase-12/perf-ab.json'), JSON.stringify({ date: new Date().toISOString(), url: BASE, power, preset: 'medium', windowMs: WINDOW, summary, runs }, null, 1))
console.log(`\npower: ${power}; console warnings: ${runs.flatMap((r) => r.console).length}`)
