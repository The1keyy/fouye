// 11G.8 — every bound key, pressed with real key events (DevTools Input.dispatchKeyEvent) in Free Roam, and the
// effect each must have. Complements t11freg (W A S D never move, sprint speed, pause freeze) and t11faccept
// (tutorial keys Enter / Backspace). Reserved keys (Tab = Phase 10 objectives, M = Phase 12 audio) must do no harm.
import { checker } from './cdp.mjs'
import { bootToPlay, place } from './common.mjs'

const c = checker('t11gkeys')
const page = await bootToPlay()
const P = (expr) => page.eval(expr)
const pos = () => P('(({ x, y, z }) => ({ x, y, z }))(FOUYE.player.controller.position)')
const rig = () => P('(({ yaw, pitch, targetDistance }) => ({ yaw, pitch, dist: targetDistance }))(FOUYE.cameraRig)')
const visible = (sel) => P(`!!document.querySelector('${sel}')?.offsetParent`)
const reset = async () => { await P('FOUYE.flow.ui.closeAll(), FOUYE.flow.resume(), FOUYE.cameraModes.exitOverview({ animate: false }), true'); await page.sleep(200) }

try {
  // ---- Movement: camera-relative arrows ----
  await place(page, 0, 18, 0) // camera yaw 0: "forward" is −Z
  for (const [key, axis, sign] of [['ArrowUp', 'z', -1], ['ArrowDown', 'z', 1], ['ArrowLeft', 'x', -1], ['ArrowRight', 'x', 1]]) {
    await place(page, 0, 18, 0)
    const a = await pos(); await page.hold(key, 700); const b = await pos()
    const d = (b[axis] - a[axis]) * sign
    c.ok(d > 0.8, `${key} moves the player camera-relative (${sign < 0 ? '−' : '+'}${axis})`, `${d.toFixed(2)} m`)
  }
  await place(page, 0, 18, 0)
  await page.keyDown('ShiftLeft'); await page.keyDown('ArrowUp'); await page.sleep(700)
  const sprint = await P('FOUYE.player.controller.speed'); await page.keyUp('ArrowUp'); await page.keyUp('ShiftLeft')
  c.ok(sprint > 5.5, 'Shift + ↑ sprints', `${sprint.toFixed(2)} m/s`)
  await page.sleep(600)
  const y0 = (await pos()).y; await page.press('Space'); await page.sleep(250); const y1 = (await pos()).y; await page.sleep(1200); const y2 = (await pos()).y
  c.ok(y1 - y0 > 0.4 && Math.abs(y2 - y0) < 0.05, 'Space jumps and lands', `+${(y1 - y0).toFixed(2)} m, back to ${(y2 - y0).toFixed(2)}`)

  // ---- Camera ----
  await place(page, 0, 18, 0)
  let r0 = await rig(); await page.hold('KeyQ', 500); let r1 = await rig()
  const q = r1.yaw - r0.yaw
  r0 = await rig(); await page.hold('KeyR', 500); r1 = await rig()
  const rr = r1.yaw - r0.yaw
  c.ok(Math.abs(q) > 0.2 && Math.abs(rr) > 0.2 && Math.sign(q) !== Math.sign(rr), 'Q and R rotate the camera in opposite directions', `Q ${q.toFixed(2)} rad, R ${rr.toFixed(2)} rad`)
  r0 = await rig(); await page.hold('KeyZ', 600); r1 = await rig()
  const z = r1.dist - r0.dist
  r0 = await rig(); await page.hold('KeyX', 900); r1 = await rig()
  const x = r1.dist - r0.dist
  c.ok(z < -0.3 && x > 0.3, 'Z zooms in, X zooms out', `Z ${z.toFixed(2)} m, X +${x.toFixed(2)} m`)
  r0 = await rig(); await page.hold('KeyT', 500); r1 = await rig()
  const t = r1.pitch - r0.pitch
  r0 = await rig(); await page.hold('KeyG', 500); r1 = await rig()
  const g = r1.pitch - r0.pitch
  c.ok(Math.abs(t) > 0.05 && Math.abs(g) > 0.05 && Math.sign(t) !== Math.sign(g), 'T and G tilt the camera in opposite directions', `T ${t.toFixed(2)}, G ${g.toFixed(2)} rad`)
  await page.hold('KeyQ', 600); await page.press('KeyC'); await page.sleep(900)
  const back = await P(`(() => { const r = FOUYE.cameraRig, d = r.defaultView; return { dist: Math.abs(r.targetDistance - d.distance), pitch: Math.abs(r.pitch - d.pitch) } })()`)
  c.ok(back.dist < 0.2 && back.pitch < 0.1, 'C resets the camera to the chosen view', JSON.stringify(back))
  await page.press('KeyV'); await page.sleep(600); const ov = await P('FOUYE.cameraModes.overview')
  await page.press('KeyV'); await page.sleep(600); const ov2 = await P('FOUYE.cameraModes.overview')
  c.ok(ov && !ov2, 'V enters and leaves the overview')

  // ---- Actions at the Load Balancer ----
  await reset(); await place(page, -23.6, 0, Math.PI / 2); await page.hold('ArrowUp', 250)
  await page.waitFor(`FOUYE.interaction.target?.id === 'loadBalancer'`, 4000).catch(() => {})
  c.ok(await P(`FOUYE.interaction.target?.id === 'loadBalancer'`), 'facing the Load Balancer makes it the target (action bar)')
  await page.press('KeyW'); await page.waitFor(`!!document.querySelector('.panel--inspect')?.offsetParent`, 3000).catch(() => {})
  const insp = await visible('.panel--inspect'); await page.press('KeyW'); await page.sleep(400)
  c.ok(insp && !(await visible('.panel--inspect')), 'W opens the inspect card, W closes it')
  const st = () => P(`FOUYE.infrastructure.model.state.loadBalancer.status`)
  await page.press('KeyE'); await page.sleep(400); const off = await st(); await page.press('KeyE'); await page.sleep(400); const on = await st()
  c.ok(off === 'offline' && on === 'online', 'E switches the target off and on', `${off} → ${on}`)
  await page.press('KeyD'); await page.sleep(500); const card = await visible('.resource-card'); await page.press('KeyD'); await page.sleep(400)
  c.ok(card && !(await visible('.resource-card')), 'D opens and closes the live info card')
  await P(`window.__probe = 0; FOUYE.events.on('traffic:probe', () => window.__probe++), true`)
  await page.press('KeyF'); await page.sleep(300)
  c.ok(await P('window.__probe === 1'), 'F sends one test request')
  await page.press('KeyA'); await page.sleep(500); const net = await visible('.net-legend'); await page.press('KeyA'); await page.sleep(400)
  c.ok(net && !(await visible('.net-legend')), 'A shows and hides the network view')
  await page.press('KeyS'); await page.sleep(600); const sec = await visible('.panel--console'); await page.press('KeyS'); await page.sleep(400)
  c.ok(sec && !(await visible('.panel--console')), 'S opens and closes the Security Console')
  await page.press('KeyN'); await page.sleep(600); const map = await visible('.panel--map'); await page.press('KeyN'); await page.sleep(400)
  c.ok(map && !(await visible('.panel--map')), 'N opens and closes the campus map')

  // ---- Pause ----
  await page.press('Escape'); await page.sleep(400); const paused = await P(`FOUYE.flow.state`)
  await page.press('Escape'); await page.sleep(400); const resumed = await P(`FOUYE.flow.state`)
  c.ok(paused === 'PAUSED' && resumed === 'FREE_ROAM', 'Esc pauses, Esc again resumes', `${paused} → ${resumed}`)

  // ---- Reserved keys: no effect, no errors, focus stays in the game ----
  const before = await pos(); const stateBefore = await P('FOUYE.flow.state')
  for (const key of ['Tab', 'KeyM', 'Enter', 'Backspace']) { await page.press(key); await page.sleep(150) }
  const after = await pos()
  const moved = Math.hypot(after.x - before.x, after.z - before.z)
  c.ok(moved < 0.05 && (await P('FOUYE.flow.state')) === stateBefore && !(await P('FOUYE.flow.ui.isOpen')), 'Tab, M, Enter, Backspace in Free Roam: reserved, harmless (no move, no panel)', `moved ${moved.toFixed(3)} m`)
  c.ok(await P(`document.activeElement === document.body || document.activeElement?.tagName === 'CANVAS'`), 'Tab does not move keyboard focus into the HUD during play', await P('document.activeElement?.tagName + "." + document.activeElement?.className'))
} catch (e) { c.ok(false, 'script error', e.stack) }
c.done(page)
await page.close()
