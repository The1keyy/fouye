// 11F.7 regression of earlier phases not covered by t11faccept: no WASD movement, dog companion, pendant,
// firewall console + IAM tab, sprint, Esc pause freezes the world, quit to menu and back.
import { checker } from './cdp.mjs'
import { bootToPlay, place } from './common.mjs'

const c = checker('t11freg')
const page = await bootToPlay()
const pos = () => page.eval('(() => { const p = FOUYE.player.controller.position; return [p.x, p.z] })()')
try {
  await place(page, 0, 14, 0)
  const p0 = await pos()
  for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) {
    await page.hold(k, 300)
    if (await page.eval('FOUYE.flow.ui.isOpen')) { await page.press('Escape'); await page.sleep(200) }
  }
  if (await page.eval('FOUYE.flow.state === "PAUSED"')) { await page.press('Escape'); await page.sleep(200) }
  const p1 = await pos()
  c.ok(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) < 0.05, 'W A S D never move the character')
  await page.hold('ArrowUp', 1500)
  const p2 = await pos()
  c.ok(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) > 2, 'arrow keys move the character')
  await page.keyDown('ShiftLeft'); await page.keyDown('ArrowDown'); await page.sleep(900); const sp = await page.eval('FOUYE.player.controller.speed'); await page.keyUp('ArrowDown'); await page.keyUp('ShiftLeft')
  c.ok(sp > 5, 'Shift sprints', sp.toFixed(2) + ' m/s')
  await page.sleep(2500)
  const dog = await page.eval('(() => { const d = FOUYE.companion.model.root.position, p = FOUYE.player.controller.position; return Math.hypot(d.x - p.x, d.z - p.z) })()')
  c.ok(dog < 6, 'dog companion Byte follows the player', dog.toFixed(2) + ' m')
  // Emit + read in one tick: near the gateway cable 'traffic' indicators follow quickly (K53).
  c.ok(await page.eval(`(FOUYE.events.emit('security:indicator', { state: 'threat', duration: 2 }), FOUYE.player.model.pendant.state)`) === 'threat', 'gold cloud pendant reacts to security:indicator')

  // Firewall console (S) and the Identity tab.
  await page.press('KeyS'); await page.sleep(500)
  const con = await page.eval(`({ open: !!document.querySelector('.panel--console')?.offsetParent, tabs: [...document.querySelectorAll('.console-tab')].map((t) => t.textContent + (t.disabled ? '(off)' : '')) })`)
  c.ok(con.open, 'S opens the Security Console')
  c.ok(con.tabs.length >= 2 && !con.tabs.some((t) => /\(off\)/.test(t)), 'Firewall and Identity tabs both available', con.tabs.join(' | '))
  await page.press('Escape'); await page.sleep(300)
  // Firewall gate simulation: walk to the gate area and send a test wave from the console.
  await place(page, 22, 0, -Math.PI / 2)
  await page.eval('window.__toasts.length = 0, true')
  await page.press('KeyS'); await page.sleep(400); await page.press('KeyF'); await page.sleep(500)
  c.ok(await page.eval(`window.__toasts.some((t) => /Test wave/.test(t.title))`), 'firewall test wave runs')
  await page.press('Escape'); await page.sleep(300)
  // Pause freezes the world; quit to menu and back.
  await page.press('Escape'); await page.sleep(300)
  const t1 = await page.eval('FOUYE.loop.elapsed ?? 0'); const a = await pos(); await page.sleep(600)
  c.ok(await page.eval('FOUYE.flow.state') === 'PAUSED', 'Esc pauses')
  const b = await pos(); c.ok(a[0] === b[0] && a[1] === b[1], 'paused: the player is frozen')
  await page.eval(`[...document.querySelectorAll('.panel button')].find((x) => /Quit to menu|Main menu/i.test(x.textContent))?.click(), true`)
  await page.waitFor('FOUYE.flow.state === "MENU"', 5000).catch(() => {})
  c.ok(await page.eval('FOUYE.flow.state') === 'MENU', 'quit to the main menu')
  await page.press('Enter'); await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 5000).catch(() => {})
  c.ok(await page.eval('FOUYE.flow.state') === 'FREE_ROAM', 'back into Free Roam')
} catch (e) { c.ok(false, 'script error', e.message) }
c.done(page)
await page.close()
