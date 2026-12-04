// Phase 10 — Challenge Mode acceptance: every level played end to end with real keys (arrows to walk along the
// mission arrows, W/E/F/S at the machines, ←/→ + Enter in the consoles), success and failure, wrong choices,
// hints (Tab), restart, exit, saved stars, Free Roam restored, repeated cycles without leaks.
// Usage: node tests/browser/t10challenge.mjs [url] (FOUYE_SHOTS=1 writes the screenshots into docs/, see cdp.evidence)
// Notes: the camera yaw is set by the script while walking (a player steers with Q/R); keyboard focus is moved to a
// control directly instead of pressing Tab many times, then the real key (Enter, ←/→) is sent.
import { launch, checker } from './cdp.mjs'
import { BASE, hideDebugOverlays, place } from './common.mjs'

const out = 'docs/screenshots/phase-10'
const c = checker('t10challenge')
const page = await launch(BASE + '?debug', { width: 1280, height: 720 })
const P = (e) => page.eval(e)
const visible = (s) => P(`!!document.querySelector('${s}')?.offsetParent`)
const obj = () => P('FOUYE.challenge.mission?.objective?.id ?? null')
const shot = async (name) => { await page.sleep(300); await page.screenshot(`${out}/${name}.jpg`) }
/** Moves keyboard focus to a control (instead of repeated Tab) and presses Enter on it. */
const enterOn = async (sel) => { const ok = await P(`(() => { const b = document.querySelector('${sel}'); if (!b || !b.offsetParent || b.disabled) return false; b.focus(); return true })()`); if (ok) await page.press('Enter'); await page.sleep(250); return ok }
const enterButton = (re) => P(`(() => { const b = [...document.querySelectorAll('.panel button')].filter((x) => x.offsetParent && !x.disabled).find((x) => ${re}.test(x.textContent)); if (!b) return false; b.setAttribute('data-t10', '1'); return true })()`).then((ok) => ok ? enterOn('[data-t10]').then(async (r) => { await P(`document.querySelectorAll('[data-t10]').forEach((b) => b.removeAttribute('data-t10')), true`); return r }) : false)

/** Holds ↑ (Shift sprint) along the mission route until the arrows' destination is reached. */
async function followArrows (ms = 60000) {
  const id = await P('FOUYE.nav.destination?.id ?? null')
  if (!id) return false
  await P(`window.__arrived = null; true`)
  const t0 = Date.now()
  let arrived = false
  await page.keyDown('ShiftLeft'); await page.keyDown('ArrowUp')
  try {
    while (Date.now() - t0 < ms) {
      // Arrived, or the objective completed on its own radius and moved the arrows on (or cleared them).
      if (await P(`window.__arrived === '${id}' || FOUYE.nav.destination?.id !== '${id}'`)) { arrived = true; break }
      await P(`(() => { const r = FOUYE.nav.route; if (!r) return false; const p = FOUYE.player.controller.position, pts = r.points
        let b = 0, bd = Infinity; for (let i = 0; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - p.x, pts[i][1] - p.z); if (d < bd) { bd = d; b = i } }
        let k = b; while (k < pts.length - 1 && Math.hypot(pts[k][0] - p.x, pts[k][1] - p.z) < 1.6) k++
        FOUYE.cameraRig.yaw = Math.atan2(-(pts[k][0] - p.x), -(pts[k][1] - p.z)); return true })()`)
      await page.sleep(120)
    }
  } finally { await page.keyUp('ArrowUp'); await page.keyUp('ShiftLeft') }
  await page.sleep(500)
  return arrived
}

/** Stands ~2.5 m in front of an interactable, then walks (↑) until it becomes the target. */
async function approach (id) {
  const s = await P(`(() => { const it = FOUYE.interaction.get('${id}'); const p = FOUYE.player.controller.position
    let fx, fz; if (it.front) { fx = it.front.x; fz = it.front.z } else { const d = Math.hypot(p.x - it.x, p.z - it.z) || 1; fx = (p.x - it.x) / d; fz = (p.z - it.z) / d }
    const r = it.footprint + 2.4; return { x: it.x + fx * r, z: it.z + fz * r, yaw: Math.atan2(fx, fz) } })()`)
  await place(page, s.x, s.z, s.yaw)
  for (let i = 0; i < 12; i++) {
    if (await P(`FOUYE.interaction.target?.id === '${id}'`)) return true
    await page.hold('ArrowUp', 150)
  }
  return P(`FOUYE.interaction.target?.id === '${id}'`)
}

/** Sets a firewall rule field with ←/→ on its dropdown (the console's keyboard model). */
async function setField (ruleIndex, field, value) {
  const key = await P(`(() => { const r = FOUYE.firewall.engine.rules[${ruleIndex}]; const s = document.querySelector('[data-focus-key="' + r.id + ':${field}"]'); s.focus(); return [s.selectedIndex, [...s.options].findIndex((o) => o.value === '${value}')] })()`)
  const [from, to] = key
  for (let i = 0; i < Math.abs(to - from); i++) await page.press(to > from ? 'ArrowRight' : 'ArrowLeft')
  return P(`String(FOUYE.firewall.engine.rules[${ruleIndex}].${field}) === '${value}'`)
}

const waitResults = (ms = 90000) => page.waitFor(`!!document.querySelector('.challenge-results')?.offsetParent`, ms).then(() => true).catch(() => false)
const result = () => P(`({ ok: document.querySelector('.panel[data-result]')?.dataset.result === 'success', title: document.querySelector('.panel[data-result] .panel__title')?.textContent ?? '', stars: document.querySelector('.challenge-results .challenge-stars')?.getAttribute('aria-label') ?? '', text: document.querySelector('.challenge-results')?.innerText ?? '' })`)
const freeRoamState = () => P(`({ infra: Object.fromEntries(Object.keys(FOUYE.infrastructure.model.state).map((k) => [k, FOUYE.infrastructure.model.status(k)])), rules: JSON.stringify(FOUYE.firewall.engine.toJSON()), att: JSON.stringify(FOUYE.iam.iam.attachments()), amb: FOUYE.firewall.scheduler.ambient, ramb: FOUYE.iam.routine.ambient })`)
const leakProbe = () => P(`(() => { let n = 0; for (const l of FOUYE.events._handlers.values()) n += l.length; const i = FOUYE.renderer.webgl.info; return { handlers: n, dom: document.getElementsByTagName('*').length, geo: i?.memory?.geometries ?? -1, tex: i?.memory?.textures ?? -1, scene: (() => { let k = 0; FOUYE.scene.traverse(() => k++); return k })(), interactables: FOUYE.interaction.interactables.length } })()`)

try {
  await page.waitFor('window.FOUYE && FOUYE.flow.state === "MENU"', 30000)
  await P('localStorage.clear(), FOUYE.progress.setFlag("tutorial:done"), true')
  await hideDebugOverlays(page)
  await P(`window.__toasts = []; FOUYE.events.on('hud:toast', (t) => window.__toasts.push(t)); FOUYE.events.on('nav:arrived', (e) => { window.__arrived = e.id }); window.__party = []; FOUYE.events.on('challenge:finished', (r) => setTimeout(() => window.__party.push([r.success, FOUYE.companion.animator.party > 0]), 200)); true`)
  // Free Roam baseline: sandbox state before any mission (the firewall/IAM sandbox are saved by the game).
  await page.press('Enter'); await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 10000); await page.sleep(500)
  // A customised sandbox (saved): the missions must neither change nor overwrite it.
  await P(`FOUYE.firewall.engine.setRules([{ action: 'ALLOW', protocol: 'TCP', port: 443, source: 'INTERNET' }, { action: 'ALLOW', protocol: 'TCP', port: 80, source: 'INTERNET' }]), true`)
  const before = await freeRoamState()
  const pauseItems = async () => { await page.press('Escape'); await page.sleep(300); const t = await P(`[...document.querySelectorAll('.panel button')].filter((b) => b.offsetParent).map((b) => b.textContent).join('|')`); await page.press('Escape'); await page.sleep(300); return t }
  const pFree = await pauseItems()
  c.ok(!/Restart mission|Exit mission/.test(pFree) && /Return to Central Hub/.test(pFree), 'Free Roam pause menu has no mission items')
  const savedSandbox = () => P(`(() => { const d = JSON.parse(localStorage.getItem('fouye:v1') ?? '{}'); delete d.progress; return JSON.stringify(d) })()`)
  const saved = await savedSandbox()
  await page.press('Escape'); await page.sleep(300); await enterButton('/Quit to Menu/'); await page.sleep(600)
  const leak0 = await leakProbe()

  // ---------------- Level select ----------------
  await page.press('ArrowDown'); await page.press('Enter'); await page.sleep(400)
  c.ok(await visible('.challenge-list'), 'main menu → Challenges opens the level select')
  const cards = await P(`[...document.querySelectorAll('.challenge-level')].map((e) => ({ locked: e.classList.contains('is-locked'), play: !e.querySelector('button').disabled }))`)
  c.ok(cards.length === 3 && !cards[0].locked && cards[1].locked && cards[2].locked && !cards[1].play, 'Level 1 open, Levels 2–3 locked (Play disabled)', JSON.stringify(cards))
  await shot('01-level-select')
  c.ok(!(await enterOn('[data-focus-key="level:2"]')) && !(await visible('.challenge-briefing')), 'a locked level cannot be started')
  await enterOn('[data-focus-key="level:1"]')
  c.ok(await visible('.challenge-briefing'), 'Play opens the briefing (scenario, what you will learn, keys)')
  await shot('02-briefing-level1')
  await page.press('Enter'); await page.waitFor('FOUYE.challenge.active && FOUYE.flow.state === "FREE_ROAM"', 8000)

  // ---------------- Level 1: Bring It Online ----------------
  const s1 = await P(`({ lb: FOUYE.infrastructure.model.status('loadBalancer'), web1: FOUYE.infrastructure.model.status('web1'), db: FOUYE.infrastructure.model.status('database'), dest: FOUYE.nav.destination?.id, tut: FOUYE.tutorial.active, card: !!document.querySelector('.challenge-card')?.offsetParent })`)
  c.ok(s1.lb === 'offline' && s1.web1 === 'failed' && s1.db === 'offline' && s1.dest === 'loadBalancer' && !s1.tut && s1.card, 'L1 initial state: LB off, web1 failed, DB off; arrows lead to the Load Balancer; mission card shown', JSON.stringify(s1))
  await page.keyDown('Tab'); await page.sleep(300)
  c.ok(await P(`/Hint:/.test(document.querySelector('.challenge-card').innerText)`), 'holding Tab shows the objective list and a hint')
  await shot('03-level1-hint'); await page.keyUp('Tab')
  const pMission = await pauseItems()
  c.ok(/Restart mission/.test(pMission) && /Exit mission/.test(pMission) && !/Return to Central Hub|Replay tutorial/.test(pMission), 'mission pause menu: Restart mission + Exit mission (Esc resumes)')
  await page.press('KeyF'); await page.sleep(400)
  c.ok(await obj() === 'inspectLb', 'objectives are sequential (F before the fix does not skip ahead)')
  c.ok(await followArrows(), 'L1: the mission arrows lead to the Load Balancer')
  c.ok(await approach('loadBalancer'), 'L1: facing the Load Balancer')
  await page.press('KeyW'); await page.sleep(500); await page.press('KeyW'); await page.sleep(300)
  c.ok(await obj() === 'lbOn', 'L1: W (inspect) completes objective 1')
  await page.press('KeyE'); await page.sleep(400)
  c.ok(await obj() === 'servers', 'L1: E switches the Load Balancer on')
  for (const w of ['web1', 'web2', 'web3']) { await approach(w); await page.press('KeyE'); await page.sleep(300) }
  c.ok(await obj() === 'database', 'L1: three web servers online (the failed one restarted with E)', await P(`FOUYE.infrastructure.model.onlineServers().join(',')`))
  await approach('database'); await page.press('KeyE'); await page.sleep(400)
  c.ok(await P(`FOUYE.flow.ui.isShowing('db-access')`), 'L1: E at the database asks who may connect')
  await shot('04-level1-database-access')
  await enterButton('/Private/'); await page.sleep(400)
  c.ok(await obj() === 'probe' && await P(`FOUYE.challenge.mission.dbAccess === 'private'`), 'L1: database running with private access')
  await page.press('KeyF')
  await page.waitFor(`FOUYE.challenge.mission?.objective?.id === 'watch'`, 30000).catch(() => {})
  c.ok(await obj() === 'watch', 'L1: F → the test request is answered')
  await page.waitFor(`FOUYE.infrastructure.model.status('web1') === 'failed'`, 20000).catch(() => {})
  c.ok(await P(`window.__toasts.some((t) => t.kind === 'danger')`), 'L1: the twist — a web server fails during the watch')
  await shot('05-level1-twist')
  await approach('web4'); await page.press('KeyE'); await page.sleep(300)
  c.ok(await P(`FOUYE.infrastructure.model.status('web4') === 'online'`), 'L1: reacted by switching on the spare server (E)')
  c.ok(await waitResults(), 'L1: results screen after 60 s')
  const r1 = await result()
  c.ok(r1.ok && r1.stars === '3 of 3 stars', 'L1: completed with 3 stars (service kept up, private database)', `${r1.title} · ${r1.stars}`)
  await shot('06-level1-results')
  c.ok(JSON.stringify(await P('window.__party[0]')) === '[true,true]', '10.7: Byte celebrates a completed mission')
  const p1 = await P(`FOUYE.progress.levelResult(1)`)
  c.ok(p1?.completed && p1.stars === 3 && await P(`FOUYE.progress.isLevelUnlocked(2)`), 'L1: stars saved, Level 2 unlocked', JSON.stringify(p1))

  // L1 failure path (retry): public database and no reaction → service falls under 80 % → not completed.
  await enterButton('/Play again|Retry/'); await page.waitFor('FOUYE.challenge.active && !FOUYE.flow.ui.isOpen', 8000)
  c.ok(await obj() === 'inspectLb' && await P(`FOUYE.infrastructure.model.status('loadBalancer') === 'offline'`), 'L1 retry: back to the starting state')
  await followArrows(); await approach('loadBalancer'); await page.press('KeyW'); await page.sleep(400); await page.press('KeyW'); await page.press('KeyE')
  for (const w of ['web1', 'web2', 'web3']) { await approach(w); await page.press('KeyE'); await page.sleep(300) }
  await approach('database'); await page.press('KeyE'); await page.sleep(400); await enterButton('/Public/'); await page.sleep(300)
  c.ok(await P(`window.__toasts.at(-1)?.kind === 'warning' || window.__toasts.some((t) => t.kind === 'warning')`), 'L1: a public database is flagged (warning feedback)')
  await page.press('KeyF'); await page.waitFor(`FOUYE.challenge.mission?.objective?.id === 'watch'`, 30000).catch(() => {})
  c.ok(await waitResults(), 'L1 (no reaction): results screen')
  const r1f = await result()
  c.ok(!r1f.ok && /Retry/.test(await P(`document.querySelector('.panel[data-result]').innerText`)), 'L1: ignoring the failure is not a pass; explanation + Retry offered', r1f.title)
  c.ok(await P(`[...document.querySelectorAll('.panel[data-result] button')].every((b) => !b.offsetParent || !/Next mission/.test(b.textContent))`), 'L1: no Next mission on a failed result')
  c.ok(JSON.stringify(await P('window.__party[1]')) === '[false,false]', '10.7: no celebration after a failed mission')
  await shot('07-level1-failed')
  c.ok((await P(`FOUYE.progress.levelResult(1)`)).stars === 3, 'L1: a failed retry keeps the best result')
  await enterButton('/Free Roam/'); await page.sleep(600)
  const after1 = await freeRoamState()
  c.ok(!(await P('FOUYE.challenge.active')) && JSON.stringify(after1) === JSON.stringify(before), 'Free Roam restored exactly after the mission (machines, rules, attachments, ambient)', JSON.stringify(after1).slice(0, 160))

  // ---------------- Level 2: Hold the Line ----------------
  await page.press('Escape'); await page.sleep(300); await enterButton('/Quit to Menu/'); await page.sleep(500)
  // The main menu remembers the last focused item (Challenges), so choose it by name.
  await enterButton('/^Challenges/'); await page.sleep(300)
  await enterOn('[data-focus-key="level:2"]'); await shot('08-briefing-level2'); await page.press('Enter')
  await page.waitFor('FOUYE.challenge.active && !FOUYE.flow.ui.isOpen', 8000)
  c.ok(await P(`FOUYE.nav.destination?.id === 'firewall' && FOUYE.firewall.engine.rules.length === 1`), 'L2 initial state: gate wide open, arrows to the Firewall')
  c.ok(await followArrows(), 'L2: the mission arrows lead to the Firewall')
  await page.waitFor(`FOUYE.challenge.mission?.objective?.id === 'console'`, 25000).catch(() => {})
  c.ok(await obj() === 'console', 'L2: the open-gate demo wave plays')
  await page.press('KeyS'); await page.sleep(500)
  c.ok(await obj() === 'wave1' && await P(`FOUYE.flow.ui.isShowing('security-console')`), 'L2: S opens the Firewall Console')
  c.ok(await P(`[...document.querySelectorAll('.panel button')].filter((b) => b.offsetParent).every((b) => !/Recommended/.test(b.textContent))`), 'L2: the solution preset is hidden in a mission')
  await page.press('KeyF') // wave 1 with the gate wide open: attacks get in
  await page.waitFor(`FOUYE.challenge.mission.strikes === 1`, 25000).catch(() => {})
  c.ok(await P(`FOUYE.challenge.mission.strikes === 1 && /Too open|got in/i.test(window.__toasts.at(-1)?.text + window.__toasts.at(-1)?.title)`), 'L2: a wide-open wave fails with an explanation and a strike (the player can recover)', await P(`JSON.stringify(window.__toasts.at(-1))`))
  // Fix with the keyboard: rule 1 → Block anything from the known-bad range; add Allow HTTPS from the internet; add Allow SSH from the admin office.
  await setField(0, 'action', 'DENY'); await setField(0, 'source', 'BAD_RANGE')
  await enterOn('[data-focus-key="tool:+ Add rule"]')
  await enterOn('[data-focus-key="tool:+ Add rule"]')
  await setField(2, 'port', '22'); await setField(2, 'source', 'ADMIN_OFFICE')
  c.ok(await P(`FOUYE.firewall.engine.rules.length === 3`), 'L2: rules edited with ←/→ and Add rule', await P(`JSON.stringify(FOUYE.firewall.engine.toJSON())`))
  await shot('09-level2-console')
  // Wave 1 from the world (console closed with Esc, then F); waves 2–3 from inside the console (S, then F there).
  await page.press('Escape'); await page.sleep(300)
  for (const w of ['wave1', 'wave2', 'wave3']) {
    if (w !== 'wave1' && !(await P(`FOUYE.flow.ui.isShowing('security-console')`))) { await page.press('KeyS'); await page.sleep(400) }
    await page.press('KeyF')
    await page.waitFor(`FOUYE.challenge.mission?.finished || FOUYE.challenge.mission?.objective?.id !== '${w}'`, 30000).catch(() => {})
    c.ok(await P(`FOUYE.challenge.mission?.finished || FOUYE.challenge.mission?.objective?.id !== '${w}'`), `L2: ${w} held`)
  }
  if (await P(`FOUYE.flow.ui.isShowing('security-console') && !FOUYE.flow.ui.isShowing('challenge-results')`)) await page.press('Escape')
  c.ok(await waitResults(20000), 'L2: results screen')
  const r2 = await result()
  c.ok(r2.ok && r2.stars === '3 of 3 stars', 'L2: completed with 3 stars (perfect last wave, 3 rules)', `${r2.title} · ${r2.stars}`)
  await shot('10-level2-results')
  // Failure path: block everything → never a pass.
  await enterButton('/Play again|Retry/'); await page.waitFor('FOUYE.challenge.active && !FOUYE.flow.ui.isOpen', 8000)
  await P(`FOUYE.player.controller.teleport(FOUYE.firewall.gatePoint.x, FOUYE.firewall.gatePoint.z + 4), true`)
  await page.waitFor(`FOUYE.challenge.mission?.objective?.id === 'console'`, 25000).catch(() => {})
  await page.press('KeyS'); await page.sleep(400)
  await enterOn(`[data-focus-key="${await P('FOUYE.firewall.engine.rules[0].id')}:remove"]`)
  c.ok(await P('FOUYE.firewall.engine.rules.length === 0'), 'L2 retry: all rules removed (everything blocked)')
  for (let i = 0; i < 3; i++) {
    await page.press('KeyF') // focus is inside the console: F sends the wave
    await page.waitFor(`FOUYE.challenge.mission?.strikes > ${i} || FOUYE.challenge.mission?.finished`, 30000).catch(() => {})
  }
  if (await P(`FOUYE.flow.ui.isShowing('security-console') && !FOUYE.flow.ui.isShowing('challenge-results')`)) await page.press('Escape')
  c.ok(await waitResults(20000), 'L2 (block all): results screen')
  const r2f = await result()
  c.ok(!r2f.ok && /strict/i.test(r2f.text), 'L2: blocking all traffic is not a pass ("Too strict" explained)', r2f.text.slice(0, 120))
  await shot('11-level2-failed')
  c.ok(await P(`FOUYE.progress.isLevelUnlocked(3)`), 'L2: Level 3 unlocked')

  // ---------------- Level 3: Least Privilege (via Next mission from the L2 results) ----------------
  await enterButton('/Free Roam/'); await page.sleep(400)
  await P(`FOUYE.challenge.openSelect(), true`); await enterOn('[data-focus-key="level:3"]'); await shot('12-briefing-level3'); await page.press('Enter')
  await page.waitFor('FOUYE.challenge.active && !FOUYE.flow.ui.isOpen', 8000)
  c.ok(await P(`JSON.stringify(FOUYE.iam.iam.attachments().intern) === '["FullAccess"]' && FOUYE.nav.destination?.id === 'iam'`), 'L3 initial state: the Intern has FullAccess; arrows to the IAM Terminal')
  c.ok(await followArrows(), 'L3: the mission arrows lead to the IAM Terminal')
  await page.sleep(400)
  await page.press('KeyS'); await page.sleep(400)
  await enterOn('.console-tab:last-of-type')
  c.ok(await obj() === 'jobs', 'L3: S + Identity & access tab completes the review objective')
  c.ok(await P(`[...document.querySelectorAll('.panel button')].filter((b) => b.offsetParent).every((b) => !/Least privilege/.test(b.textContent))`), 'L3: the solution preset is hidden in a mission')
  await page.press('Escape'); await page.sleep(300); await page.press('KeyF') // a wrong setup first: the Auditor has no policy
  await page.waitFor(`window.__toasts.some((t) => /shift/i.test(t.title + t.text))`, 40000).catch(() => {})
  c.ok(await P(`FOUYE.challenge.mission.strikes === 0 && window.__toasts.some((t) => /shift/i.test(t.title + t.text))`), 'L3: a shift with missing access is explained (no strike)')
  await page.press('KeyS'); await page.sleep(300)
  const pick = async (who) => enterOn(`[data-focus-key="who:${who}"]`)
  const detach = async (who, pol) => { await pick(who); return enterOn(`[data-focus-key="detach:${who}:${pol}"]`) }
  const attach = async (who, pol) => {
    await pick(who)
    const [from, to] = await P(`(() => { const s = document.querySelector('[data-focus-key="attach-select:${who}"]'); s.focus(); return [s.selectedIndex, [...s.options].findIndex((o) => o.value === '${pol}')] })()`)
    for (let i = 0; i < Math.abs(to - from); i++) await page.press(to > from ? 'ArrowRight' : 'ArrowLeft')
    return enterOn(`[data-focus-key="attach:${who}"]`)
  }
  await detach('developer', 'FullAccess'); await attach('developer', 'DbRead'); await attach('developer', 'StorageWrite')
  await attach('auditor', 'LogsRead')
  await detach('intern', 'FullAccess'); await attach('intern', 'StorageRead')
  await detach('backup', 'DbAdmin'); await attach('backup', 'DbRead')
  const att = await P(`JSON.stringify(FOUYE.iam.iam.attachments())`)
  c.ok(att === JSON.stringify({ developer: ['DbRead', 'StorageWrite'], auditor: ['LogsRead'], intern: ['StorageRead'], backup: ['StorageRead', 'DbRead'] }), 'L3: least-privilege policies set with the keyboard', att)
  await shot('13-level3-console')
  await page.press('Escape'); await page.sleep(300)
  await page.press('KeyF')
  await page.waitFor(`FOUYE.challenge.mission?.objective?.id === 'drill'`, 60000).catch(() => {})
  c.ok(await obj() === 'drill', 'L3: F → the whole shift works (everyone can do their job)')
  await shot('14-level3-shift')
  await page.press('KeyF')
  c.ok(await waitResults(60000), 'L3: stolen-badge drill → results')
  const r3 = await result()
  c.ok(r3.ok && r3.stars === '3 of 3 stars', 'L3: completed with 3 stars (no FullAccess, nobody over-privileged)', `${r3.title} · ${r3.stars}`)
  await shot('15-level3-results')
  c.ok(await P(`![...document.querySelectorAll('.panel[data-result] button')].some((b) => !b.hidden && /Next mission/.test(b.textContent))`), 'L3 results: no Next mission after the last level')

  // ---------------- Saved progress, restore, cycles ----------------
  await enterButton('/Free Roam/'); await page.sleep(500)
  c.ok(JSON.stringify(await freeRoamState()) === JSON.stringify(before), 'Free Roam restored after Levels 2 and 3')
  c.ok(await savedSandbox() === saved && /443/.test(saved), 'saved sandbox and settings untouched by missions (save minus progress identical)', saved.slice(0, 120))
  await page.reload(); await page.waitFor('window.FOUYE && FOUYE.flow.state === "MENU"', 30000); await hideDebugOverlays(page)
  const levels = await P(`[1, 2, 3].map((n) => FOUYE.progress.levelResult(n)?.stars ?? 0)`)
  c.ok(levels.join() === '3,3,3', 'stars persist after a reload', levels.join())
  await enterButton('/^Challenges/'); await page.sleep(400); await shot('16-level-select-after')
  await page.press('Escape'); await page.sleep(300)
  const leakA = await leakProbe()
  for (let i = 0; i < 6; i++) {
    await P(`FOUYE.challenge.start(${1 + (i % 3)}), true`); await page.sleep(500)
    await P(`FOUYE.challenge.restart(), true`); await page.sleep(300)
    await P(`FOUYE.challenge.exit(), true`); await page.sleep(200)
  }
  await P(`FOUYE.flow.quitToMenu(), true`); await page.sleep(800)
  const leakB = await leakProbe()
  c.ok(leakB.handlers === leakA.handlers && leakB.interactables === leakA.interactables && leakB.scene === leakA.scene && leakB.geo <= leakA.geo + 2 && leakB.dom <= leakA.dom + 20, '18 start/restart/exit cycles: no leaked listeners, objects, geometries or DOM', `${JSON.stringify(leakA)} → ${JSON.stringify(leakB)}`)
  console.log(`  leak probe at first menu: ${JSON.stringify(leak0)}`)
} catch (e) { c.ok(false, 'script error', e.stack) }
c.done(page)
await page.close()
