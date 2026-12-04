// Phase 12 — audio acceptance (automated state only: this script never claims anything was *heard*).
// Checks: autoplay protection, one context, bus gains, mute + persistence, pause ducking, tab visibility, the
// event → sound wiring in real play, rate limits, no loop duplication across restarts and state cycles, offline
// renders of every recipe (silent start/end, no clipping, no steps = click proxy), district beds, settings UI,
// movement sounds. Usage: node tests/browser/t12audio.mjs [url]   (writes no evidence into docs/ unless FOUYE_SHOTS=1)
import { writeFileSync } from 'node:fs'
import { launch, checker, evidence } from './cdp.mjs'
import { BASE, hideDebugOverlays, place } from './common.mjs'
import { movementChecks } from './t12movement.mjs'
import { settingsChecks } from './t12settings.mjs'

const c = checker('t12audio')
const report = {}
let page = await launch(BASE + '?debug', { width: 1280, height: 720 })
const P = (e) => page.eval(e)
/** Stands ~2.5 m in front of an interactable, then walks (↑) until it becomes the target (same as t10challenge). */
async function approach (id) {
  const t = await P(`(() => { const it = FOUYE.interaction.get('${id}'); const p = FOUYE.player.controller.position
    let fx, fz; if (it.front) { fx = it.front.x; fz = it.front.z } else { const d = Math.hypot(p.x - it.x, p.z - it.z) || 1; fx = (p.x - it.x) / d; fz = (p.z - it.z) / d }
    const r = it.footprint + 2.4; return { x: it.x + fx * r, z: it.z + fz * r, yaw: Math.atan2(fx, fz) } })()`)
  await place(page, t.x, t.z, t.yaw)
  for (let i = 0; i < 12; i++) {
    if (await P(`FOUYE.interaction.target?.id === '${id}'`)) return true
    await page.hold('ArrowUp', 150)
  }
  return P(`FOUYE.interaction.target?.id === '${id}'`)
}
const stats = () => P('FOUYE.audio.stats()')
const played = async (name) => (await stats()).played?.[name] ?? 0

// ---------- A. autoplay protection, one context ----------
await page.waitFor('window.FOUYE && FOUYE.flow.state === "MENU"', 30000)
await P('localStorage.clear(), FOUYE.progress.setFlag("tutorial:done"), true')
await hideDebugOverlays(page)
c.ok((await stats()).contexts === 0, 'A1 no AudioContext before a user gesture')
await page.press('ShiftLeft'); await page.press('Escape'); await page.sleep(300)
c.ok((await stats()).contexts === 0, 'A2 Shift / Esc (not user activations) create no context')
await page.press('Enter')
await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 10000)
await page.waitFor('FOUYE.audio.ac?.currentTime > 0.6', 10000) // headless Chrome starts its audio clock ~1 s after 'running'
let s = await stats()
c.ok(s.contexts === 1 && s.state === 'running', 'A3 the first real gesture creates one running context', `${s.contexts} / ${s.state}`)
c.ok(Math.abs(s.gains.master - s.targets.master) < 0.01 && s.targets.master > 0, 'A4 master gain ramped to its target', JSON.stringify(s.gains))

// ---------- B. mute (M), persistence, pause ducking, visibility ----------
await page.press('KeyM'); await page.sleep(400)
s = await stats()
c.ok(s.muted && s.targets.master === 0 && s.gains.master < 0.01, 'B1 M mutes within 0.4 s (master ramp → 0)', `gain ${s.gains.master}`)
const toast = await P(`[...document.querySelectorAll('.hud-toast')].map((t) => t.textContent).join(' | ')`)
c.ok(/sound off/i.test(toast), 'B2 mute is confirmed on screen (toast)', toast.slice(0, 80))
c.ok(await P(`!!document.querySelector('.hud-sound')?.offsetParent`), 'B3 visible mute status in the HUD while muted')
await page.press('KeyM'); await page.sleep(400)
c.ok(!(await stats()).muted, 'B4 M unmutes')
const music0 = (await stats()).targets.music
await page.press('Escape'); await page.waitFor('FOUYE.flow.state === "PAUSED"', 5000); await page.sleep(300)
s = await stats()
c.ok(Math.abs(s.targets.music - music0 * 0.35) < 1e-6 && s.targets.sfx > 0, 'B5 pause ducks music + ambience, menu sounds stay', JSON.stringify(s.targets))
await page.press('Escape'); await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 5000); await page.sleep(300)
c.ok(Math.abs((await stats()).targets.music - music0) < 1e-6, 'B6 resume restores the music level')
await P(`(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); return true })()`)
await page.sleep(300)
c.ok((await stats()).state === 'suspended', 'B7 a hidden tab suspends the context')
await P(`(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); return true })()`)
await page.sleep(300)
c.ok((await stats()).state === 'running', 'B8 a visible tab resumes it')

// ---------- C. event → sound wiring in real play ----------
const ev = () => P('FOUYE.audio.stats().modules.events')
await P(`FOUYE.traffic.sendProbe(), true`)
await page.waitFor(`(FOUYE.audio.stats().played.requestOk ?? 0) + (FOUYE.audio.stats().played.requestFail ?? 0) > 0`, 20000).catch(() => {})
c.ok(await played('requestSend') >= 1 && (await played('requestOk')) >= 1, 'C1 test request: sent + delivered sounds')
const p0 = await played('powerOff') + await played('powerOn')
c.ok(await approach('web1'), 'C2a walked up to Web Server 1 (arrow keys)')
await page.press('KeyE'); await page.sleep(500)
await page.press('KeyE'); await page.sleep(500)
c.ok(await played('powerOff') >= 1 && await played('powerOn') + await played('connect') >= 1 && (await played('powerOff') + await played('powerOn')) > p0, 'C2 E on a server: power off, then power on sounds')
await place(page, 26, 4, -Math.PI / 2)
const ticks0 = await played('packetAllow') + await played('packetBlock')
await P('FOUYE.firewall.sendWave(), true')
await page.sleep(9000)
const ticks = await played('packetAllow') + await played('packetBlock')
const verdicts = await P('FOUYE.firewall.history.length')
c.ok(await played('waveStart') >= 1 && ticks > ticks0, 'C3 test wave: wave start + packet ticks', `${ticks - ticks0} ticks for ${verdicts} verdicts`)
c.ok((ticks - ticks0) <= 2 * 9 / 0.16 + 2, 'C4 packet ticks are rate-limited (≤ 1 per kind per 0.16 s)')
await place(page, 0, -34, Math.PI)
const decisions = await P(`(() => {
  const out = []
  for (const [who, act, door] of [['developer', 'storage:Read', 'vault0'], ['intern', 'db:Write', 'vault1'], ['developer', 'storage:Read', 'vault0'], ['intern', 'db:Write', 'vault1']]) out.push(FOUYE.iam.attempt(who, act, door).allowed)
  return out
})()`)
await page.sleep(900)
const lastIam = (await ev()).lastIam
c.ok(lastIam === (decisions.at(-1) ? 'accessGranted' : 'accessDenied'), 'C5 IAM: 4 decisions in one frame → the last sound matches the latest decision', `decisions ${decisions.join(',')} → ${lastIam}`)
c.ok(await played('doorOpen') >= 1, 'C6 vault door: open sound on a grant')
report.events = await ev()

// ---------- D. Challenge Mode, restarts, loops ----------
const loops0 = await P('JSON.stringify([FOUYE.audio.stats().modules.music, FOUYE.audio.stats().modules.ambience.starts])')
for (let i = 0; i < 4; i++) {
  await P('FOUYE.challenge.start(1), true'); await page.sleep(700)
  if (i === 0) c.ok(await played('missionIntro') >= 1 && (await stats()).modules.music.mood === 'focus', 'D1 mission start: intro sound + focus music')
  await P('FOUYE.challenge.exit({ silent: true }), true'); await page.sleep(400)
}
c.ok((await stats()).modules.music.mood === 'play', 'D2 leaving a mission returns the music to its play mood')
for (let i = 0; i < 4; i++) {
  await P('FOUYE.flow.quitToMenu(), true'); await page.sleep(300)
  await P('FOUYE.flow.startFreeRoam(), true'); await page.sleep(300)
  await P('FOUYE.flow.pause(), true'); await page.sleep(200)
  await P('FOUYE.flow.resume(), true'); await page.sleep(200)
}
const loops1 = await P('JSON.stringify([FOUYE.audio.stats().modules.music, FOUYE.audio.stats().modules.ambience.starts])')
const m0 = JSON.parse(loops0); const m1 = JSON.parse(loops1)
c.ok(m1[0].oscillators === m0[0].oscillators && m1[0].starts === 1 && m1[1] === 1 && (await stats()).contexts === 1, 'D3 4 mission restarts + 4 menu/play/pause cycles: one context, one pad, one set of beds', `${loops0} → ${loops1}`)
await P('FOUYE.challenge.start(1), true'); await page.sleep(500)
await P('FOUYE.challenge.mission.finish(true), true'); await page.sleep(2600)
c.ok(await played('missionSuccess') >= 1 && await played('star') >= 1, 'D4 mission success: success sound + stars', `stars played ${await played('star')}`)
await P('FOUYE.challenge.exit({ silent: true }), FOUYE.flow.ui.closeAll(), true')
await place(page, 0, 2, 0) // at the hub: out of earshot of the gate's ambient packet ticks
// Byte beside the player (13.6): otherwise he trots over from the mission and his paw steps keep starting new voices.
await P('FOUYE.companion.controller.teleportToSlot(), true')
await page.waitFor('FOUYE.audio.voices.active.size === 0', 5000).catch(() => {})
c.ok((await stats()).voices === 0, 'D5 all one-shot voices finished and released after the sounds end', await P(`JSON.stringify([...FOUYE.audio.voices.active].map((v) => [v.name, +(v.end - FOUYE.audio.ac.currentTime).toFixed(2), v.sources.map((x) => x._done ? 1 : 0).join('')]))`))

// ---------- E. district beds (analyser on the limiter) ----------
await P(`(() => { const a = FOUYE.audio; const an = a.ac.createAnalyser(); an.fftSize = 2048; a.buses.limiter.connect(an); window.__an = an; window.__buf = new Float32Array(2048); return true })()`)
const level = async () => { await page.sleep(1400); let sum = 0, peak = 0; for (let i = 0; i < 6; i++) { const [r, p] = await P(`(() => { __an.getFloatTimeDomainData(__buf); let s = 0, p = 0; for (const x of __buf) { s += x * x; p = Math.max(p, Math.abs(x)) } return [Math.sqrt(s / __buf.length), p] })()`); sum += r; peak = Math.max(peak, p); await page.sleep(120) } return { rms: +(sum / 6).toFixed(4), peak: +peak.toFixed(3) } }
report.beds = {}
for (const [id, x, z] of [['hub', 0, 2], ['compute', -34, 4], ['security', 27, 4], ['identity', 0, -34], ['harborwalk', 40, 30], ['between', -14, 14]]) {
  await place(page, x, z, 0)
  const lv = await level()
  report.beds[id] = { ...lv, audible: (await stats()).modules.ambience.audible }
}
c.ok(['hub', 'compute', 'security', 'identity', 'harborwalk'].every((id) => report.beds[id].audible.join() === id) && report.beds.between.audible.length === 0, 'E1 exactly one district bed per district, none in between', JSON.stringify(Object.fromEntries(Object.entries(report.beds).map(([k, v]) => [k, v.audible.join('+')]))))
c.ok(Object.values(report.beds).every((b) => b.peak < 0.5 && b.rms > 0.005), 'E2 background level present and far below clipping', JSON.stringify(Object.fromEntries(Object.entries(report.beds).map(([k, v]) => [k, v.rms]))))

// ---------- F. offline render of every recipe (click / level proxy) ----------
report.render = await P(`(async () => {
  const { Voices } = await import('/src/audio/voices.js')
  const { SFX } = await import('/src/audio/sfx.js')
  const out = {}
  for (const name of Object.keys(SFX)) {
    const ac = new OfflineAudioContext(1, 48000 * 2, 48000)
    new Voices({ ac, out: ac.destination, config: FOUYE.config.audio }).play(name)
    const d = (await ac.startRendering()).getChannelData(0)
    let peak = 0, first = -1, last = -1, jump = 0
    for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a; if (a > 1e-4) { if (first < 0) first = i; last = i } if (i) jump = Math.max(jump, Math.abs(d[i] - d[i - 1])) }
    out[name] = { peak: +peak.toFixed(3), start: +Math.abs(d[first] ?? 0).toFixed(4), end: +Math.abs(d[last] ?? 0).toFixed(4), jump: +jump.toFixed(3), dur: +((last - first) / 48000).toFixed(2) }
  }
  return out
})()`)
const r = Object.entries(report.render)
c.ok(r.every(([, v]) => v.start < 0.002 && v.end < 0.002), 'F1 every recipe starts and ends silent (no click at the edges)', `${r.length} recipes`)
c.ok(r.every(([, v]) => v.peak < 0.4 && v.peak > 0.01), 'F2 every recipe audible and far from clipping before the bus gains', `peaks ${Math.min(...r.map(([, v]) => v.peak))}–${Math.max(...r.map(([, v]) => v.peak))}`)
c.ok(r.every(([, v]) => v.jump < 0.1), 'F3 no sample-to-sample steps (click proxy)', `max ${Math.max(...r.map(([, v]) => v.jump))}`)

// ---------- G. settings UI and movement (12.5 / 12.6) ----------
await settingsChecks({ page, c, report })
await movementChecks({ page, c, report })

// ---------- H. reload: preferences persist, still one context after a new gesture ----------
await P(`FOUYE.settings.set('musicVolume', 0.3), FOUYE.settings.set('muted', true), true`)
await page.reload()
await page.waitFor('window.FOUYE && FOUYE.flow.state === "MENU"', 30000)
s = await stats()
c.ok(s.contexts === 0 && s.muted && (await P(`FOUYE.settings.get('musicVolume')`)) === 0.3, 'H1 after a reload: no context until a gesture; mute + volume restored')
await page.press('Enter'); await page.sleep(1200)
s = await stats()
c.ok(s.contexts === 1 && s.targets.master === 0, 'H2 first gesture after reload: one context, still muted')
await P(`FOUYE.settings.resetKeys(['masterVolume', 'musicVolume', 'ambienceVolume', 'sfxVolume', 'muted']), true`)

report.final = await stats()
writeFileSync(evidence('docs/screenshots/phase-12/t12audio-report.json'), JSON.stringify(report, null, 2))
c.done(page)
await page.close()
