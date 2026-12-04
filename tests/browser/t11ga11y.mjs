// 11G.6 — accessibility review (evidence, not a WCAG audit): measured text contrast and the smallest text in
// every main view (standard + high contrast), Tab / ↑↓ focus passes with a visible indicator and focus kept
// inside the open panel, the OS "reduce motion" preference, accessible names, and colour-vision-deficiency
// screenshots (Chrome's emulation) of the network view in the standard and the colour-vision-safe palette.
import { writeFileSync } from 'node:fs'
import { checker, evidence } from './cdp.mjs'
import { bootToPlay, place } from './common.mjs'

const out = 'docs/screenshots/phase-11g/a11y'
const c = checker('t11ga11y')
const page = await bootToPlay()

// Contrast of every visible text element: text colour (× opacity) over its stacked backgrounds, composited over
// the scene's fog/sky colour (#0b1424) — the HUD floats over the 3D view. Translucent stacks are flagged
// "scene-dependent" (a bright prop behind them changes the ratio).
const AUDIT = `(() => {
  const SCENE = [11, 20, 36]
  const parse = (s) => { const m = s.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const v = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return [v[0], v[1], v[2], v[3] ?? 1] }
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3]))
  const lum = ([r, g, b]) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
  const visible = (el) => { for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0 || e.hidden) return false } const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth }
  const rows = []
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('.lil-gui, #stats, canvas, svg, [aria-hidden="true"]')) continue
    if (el.closest(':disabled, [aria-disabled="true"]')) continue // inactive controls are exempt from contrast targets
    // Mid-fade (a toast appearing or leaving): its opacity is not the resting value.
    let fading = false; for (let e = el; e && !fading; e = e.parentElement) fading = e.getAnimations().some((a) => a.playState === 'running' && a.effect?.getKeyframes().some((k) => 'opacity' in k))
    if (fading) continue
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    if (!own || !visible(el)) continue
    const s = getComputedStyle(el)
    let fg = parse(s.color); if (!fg) continue
    let alpha = 1; for (let e = el; e; e = e.parentElement) alpha *= +getComputedStyle(e).opacity
    const layers = []; let solid = false
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e); const bg = parse(cs.backgroundColor)
      if (bg && bg[3] > 0) { layers.push(bg); if (bg[3] >= 0.97) { solid = true; break } }
    }
    let back = SCENE; for (const l of layers.reverse()) back = over(l, back)
    const text = over([fg[0], fg[1], fg[2], fg[3] * alpha], back)
    const px = parseFloat(s.fontSize); const bold = +s.fontWeight >= 700
    const large = px >= 24 || (bold && px >= 18.66)
    const r = ratio(text, back)
    rows.push({ text: el.textContent.trim().slice(0, 40), cls: (el.className?.baseVal ?? el.className ?? '').toString().split(' ')[0], px, large, ratio: +r.toFixed(2), need: large ? 3 : 4.5, scene: !solid })
  }
  return rows
})()`

const report = {}
async function audit (name) {
  const rows = await page.eval(AUDIT)
  const fails = rows.filter((r) => r.ratio < r.need)
  const min = rows.reduce((m, r) => Math.min(m, r.px), Infinity)
  report[name] = { texts: rows.length, fails, minPx: min, lowest: [...rows].sort((a, b) => a.ratio - b.ratio).slice(0, 3) }
  return report[name]
}
const setMode = (v) => page.eval(`(() => { const s = FOUYE.settings; ${Object.entries(v).map(([k, x]) => `s.set('${k}', ${JSON.stringify(x)});`).join(' ')} return true })()`)
const toPlay = async () => { await page.eval(`FOUYE.flow.ui.closeAll(), FOUYE.flow.resume(), FOUYE.cameraModes?.exitOverview?.({ animate: false }), true`); await page.sleep(250) }
const VISIBLE = (sel) => `!!document.querySelector('${sel}')?.offsetParent`
// Each view starts from play, is opened with its real key, and is only audited once it is verified open.
async function view (name, key, expect) {
  await toPlay()
  await place(page, -23.6, 0, Math.PI / 2)
  await page.hold('ArrowUp', 250) // a real step toward the Load Balancer turns the player to face it
  await page.waitFor(`FOUYE.interaction.target?.id === 'loadBalancer'`, 3000).catch(() => {}) // the action bar names it
  if (key) { await page.press(key); await page.waitFor(expect, 3000).catch(() => {}); await page.sleep(400) }
  const open = await page.eval(expect)
  c.ok(open, `${name} is open for the audit`)
  if (open) await audit(name)
}
const views = async (mode) => {
  await toPlay(); await place(page, -24.2, 0, Math.PI / 2); await page.press('KeyF'); await page.sleep(700)
  await audit(`${mode}: free roam HUD`) // action bar + toast
  await view(`${mode}: network view`, 'KeyA', VISIBLE('.net-legend'))
  await page.press('KeyA')
  await view(`${mode}: inspect card`, 'KeyW', VISIBLE('.panel--inspect'))
  await view(`${mode}: resource info card`, 'KeyD', VISIBLE('.resource-card'))
  if (await page.eval(VISIBLE('.resource-card'))) await page.press('KeyD') // a HUD card (not a panel): D toggles it closed
  await view(`${mode}: campus map`, 'KeyN', VISIBLE('.panel--map'))
  await view(`${mode}: security console`, 'KeyS', VISIBLE('.panel--console'))
  await view(`${mode}: pause menu`, 'Escape', `FOUYE.flow.state === 'PAUSED'`)
  await toPlay(); await page.eval(`FOUYE.flow.ui.open(FOUYE.flow.panels.settings), true`); await page.sleep(500); await audit(`${mode}: settings`)
  await toPlay()
}

try {
  // ---- Contrast + text size: standard, high contrast, and 150 % text ----
  await views('standard')
  await setMode({ highContrast: true }); await views('high contrast')
  await setMode({ highContrast: false, textSize: '150' })
  await audit('150 %: free roam HUD (min size)')
  await setMode({ textSize: '100' })
  for (const [name, r] of Object.entries(report)) {
    const solidFails = r.fails.filter((f) => !f.scene)
    c.ok(solidFails.length === 0, `contrast · ${name}`, `${r.texts} texts, ${r.fails.length} below the target${r.fails.length ? ' (' + r.fails.slice(0, 3).map((f) => `"${f.text}" ${f.ratio}:1${f.scene ? ' scene-dependent' : ''}`).join('; ') + ')' : ''}; lowest ${r.lowest[0]?.ratio}:1; smallest ${r.minPx} px`)
  }
  c.ok(report['standard: free roam HUD'].minPx >= 11, 'smallest HUD text ≥ 11 px at 100 %', `${report['standard: free roam HUD'].minPx} px`)
  c.ok(report['150 %: free roam HUD (min size)'].minPx >= 15, 'smallest HUD text ≥ 15 px at 150 %', `${report['150 %: free roam HUD (min size)'].minPx} px`)

  // ---- Keyboard: focus visible and kept inside the open panel (Tab and ↑/↓) ----
  const FOCUS = `(() => { const a = document.activeElement; const top = FOUYE.flow.ui.top?.el ?? FOUYE.flow.ui.top?.root ?? null
    const s = a ? getComputedStyle(a) : null
    const ring = !!s && ((s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== 'none'))
    return { tag: a?.tagName, label: (a?.getAttribute('aria-label') || a?.textContent || '').trim().slice(0, 30), inside: !!top && !!a && top.contains(a), ring } })()`
  async function focusPass (name, open, keys = ['Tab', 'ArrowDown']) {
    for (const key of keys) {
      await open(); await page.sleep(400)
      const seen = []; let outside = 0; let noRing = 0; const bare = new Set()
      for (let i = 0; i < 40; i++) {
        await page.press(key); await page.sleep(40)
        const f = await page.eval(FOCUS)
        if (!f.inside) outside++
        else if (!f.ring) { noRing++; bare.add(`${f.tag} "${f.label}"`) }
        seen.push(f.label)
      }
      c.ok(outside === 0 && noRing === 0, `${key === 'Tab' ? 'Tab' : '↓'} · ${name}: focus stays in the panel with a visible indicator`, `${new Set(seen).size} stops; ${outside} presses left the panel; ${noRing} without a visible focus ring${bare.size ? ' (' + [...bare].slice(0, 3).join(', ') + ')' : ''}`)
      await page.eval('FOUYE.flow.ui.closeAll(), true'); await page.sleep(200)
    }
  }
  await page.eval(`FOUYE.flow.quitToMenu(), true`); await page.sleep(800)
  await focusPass('main menu', () => page.eval(`FOUYE.flow.ui.isOpen || FOUYE.flow.ui.open(FOUYE.flow.panels.main), true`))
  await focusPass('settings', () => page.eval(`FOUYE.flow.ui.open(FOUYE.flow.panels.settings), true`))
  await focusPass('controls guide', () => page.eval(`FOUYE.flow.ui.open(FOUYE.flow.panels.controls), true`))
  await page.eval(`FOUYE.flow.ui.closeAll(), FOUYE.flow.startFreeRoam(), true`); await page.sleep(800)
  await focusPass('pause menu', async () => { await page.eval('FOUYE.flow.resume(), true'); await page.press('Escape') })
  await focusPass('campus map', async () => { await page.eval('FOUYE.flow.resume(), true'); await page.press('KeyN') }, ['Tab'])
  await focusPass('security console', async () => { await page.eval('FOUYE.flow.resume(), true'); await page.press('KeyS') }, ['Tab'])
  await page.eval('FOUYE.flow.resume(), true')

  // ---- Accessible names: every visible button in the open panels has a name ----
  const unnamed = await page.eval(`(() => { const bad = []
    for (const p of Object.values(FOUYE.flow.panels)) { if (!p) continue; FOUYE.flow.ui.open(p)
      for (const b of document.querySelectorAll('button, [role="button"], input, select')) {
        if (!b.offsetParent) continue
        const name = b.getAttribute('aria-label') || b.textContent.trim() || (b.id && document.querySelector('label[for="' + b.id + '"]')?.textContent) || b.closest('label')?.textContent?.trim() || b.getAttribute('title')
        if (!name) bad.push(b.className || b.tagName)
      }
      FOUYE.flow.ui.closeAll() }
    return bad })()`)
  c.ok(unnamed.length === 0, 'every visible control in every menu has an accessible name', unnamed.slice(0, 5).join(', ') || 'all named')

  // ---- Colour-vision deficiency: network view with a server off, standard vs safe palette ----
  await page.eval('FOUYE.flow.resume(), true')
  await place(page, -30, 6, Math.PI / 2); await page.sleep(400)
  // Online, Off and Failed side by side: status = colour + shape + word (11F.5) must survive every deficiency.
  await page.eval(`FOUYE.infrastructure.model.setStatus('web2', 'offline'), FOUYE.infrastructure.model.setStatus('web3', 'failed'), true`)
  await page.press('KeyV'); await page.sleep(1800)
  await page.press('KeyA'); await page.sleep(900)
  for (const palette of ['standard', 'safe']) {
    await setMode({ colorVision: palette }); await page.sleep(400)
    for (const type of ['none', 'deuteranopia', 'protanopia', 'achromatopsia']) {
      await page.send('Emulation.setEmulatedVisionDeficiency', { type })
      await page.sleep(250)
      await page.screenshot(`${out}/network-${palette}-${type}.jpg`)
    }
  }
  await page.send('Emulation.setEmulatedVisionDeficiency', { type: 'none' })
  await page.press('KeyA'); await page.press('KeyV'); await setMode({ colorVision: 'standard' })
  await page.eval(`FOUYE.infrastructure.model.setStatus('web2', 'online'), FOUYE.infrastructure.model.setStatus('web3', 'online'), true`)
  c.ok(true, 'colour-vision screenshots captured', `${out}/network-{standard,safe}-{none,deuteranopia,protanopia,achromatopsia}.jpg`)

  // ---- Reduced motion: the OS preference alone switches it on ----
  await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await page.reload(); await page.waitFor('window.FOUYE && FOUYE.flow.state === "MENU"', 30000); await page.sleep(500)
  const rm = await page.eval(`({ attr: document.documentElement.hasAttribute('data-reduced-motion'), rig: FOUYE.cameraRig.reducedMotion, setting: FOUYE.settings.values.reduceCameraMotion,
    transition: getComputedStyle(document.querySelector('.menu-btn') ?? document.body).transitionDuration })`)
  c.ok(rm.attr && rm.rig && !rm.setting, 'OS "reduce motion" turns reduced motion on without the setting', JSON.stringify(rm))
  c.ok(/^0s(, 0s)*$/.test(rm.transition) || rm.transition === '0s', 'menu transitions are off with reduced motion', rm.transition)
} catch (e) { c.ok(false, 'script error', e.stack) }
writeFileSync(evidence(`${out}/contrast-report.json`), JSON.stringify(report, null, 1))
c.done(page)
await page.close()
