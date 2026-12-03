// 11F.5 — accessibility + comfort settings: rows, keyboard, effects, persistence across reload, HUD overlap.
import { checker } from './cdp.mjs'
import { bootToPlay, hideDebugOverlays } from './common.mjs'

const c = checker('t11fa11y')
const page = await bootToPlay()
const clickText = (sel, re) => page.eval(`(() => { const b = [...document.querySelectorAll('${sel}')].find((x) => ${re}.test(x.textContent)); b?.click(); return !!b })()`)
const rowControl = (label) => `[...document.querySelectorAll('.panel--settings .setting')].find((r) => r.querySelector('.setting__label').textContent === '${label}')?.querySelector('input,select')`
const setRow = (label, value) => page.eval(`(() => { const c = ${rowControl(label)}; if (c.type === 'checkbox') c.checked = ${JSON.stringify(value)}; else c.value = ${JSON.stringify(value)}; c.dispatchEvent(new Event(c.type === 'range' ? 'input' : 'change', { bubbles: true })); return true })()`)
/** Overlapping visible HUD regions (px² > 4). */
const overlaps = () => page.eval(`(() => {
  const sel = ['.hud-status__card', '.hud-strip', '.hud-objectives', '.hud-toasts', '.hud-actionbar', '.minimap', '.tutorial-card', '.hud-zone-banner']
  const boxes = sel.flatMap((s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().height > 0).map((e) => [s, e.getBoundingClientRect()]))
  const out = []
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const [a, A] = boxes[i]; const [b, B] = boxes[j]
    if (A.width && B.width && (a.includes(b) || b.includes(a) || A.contains)) {}
    const w = Math.min(A.right, B.right) - Math.max(A.left, B.left); const h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top)
    if (w > 2 && h > 2 && !(document.querySelector(a)?.contains(document.querySelector(b)) || document.querySelector(b)?.contains(document.querySelector(a)))) out.push(a + ' × ' + b)
  }
  return out
})()`)
try {
  // Open Esc → Settings like a player.
  await page.press('Escape')
  await page.waitFor('FOUYE.flow.state === "PAUSED"', 5000)
  await clickText('.panel button', '/^Settings/')
  await page.waitFor('document.querySelector(".panel--settings")?.offsetParent', 5000)
  const labels = await page.eval(`[...document.querySelectorAll('.panel--settings .setting__label')].map((e) => e.textContent)`)
  for (const l of ['Text size', 'High-contrast interface', 'Status colours', 'HUD panel opacity', 'Show key help (bottom right)', 'Show minimap', 'Tutorial hints when stuck', 'Camera distance (C returns here)', 'Keyboard camera speed (Q / R, T / G)', 'Reduce camera motion', 'Navigation help']) {
    c.ok(labels.includes(l), `setting present: ${l}`)
  }
  const fit = await page.eval(`(() => { const p = document.querySelector('.panel--settings'); return [p.scrollHeight, p.clientHeight, Math.round(p.getBoundingClientRect().bottom), innerHeight] })()`)
  c.ok(fit[0] <= fit[1] + 2 && fit[2] <= fit[3], 'Settings card fits the 1280×720 window without scrolling (100 % text)', fit.join(' / '))
  const reset = await page.eval(`[...document.querySelectorAll('.panel--settings .panel__footer button')].map((b) => b.textContent).join(' | ')`)
  c.ok(/Reset all settings/.test(reset), 'Reset all settings in the footer', reset)

  // Keyboard: focus the High-contrast checkbox and toggle it with Space (visible focus ring).
  await page.eval(`(${rowControl('High-contrast interface')}).focus(), true`)
  await page.press('Space')
  await page.sleep(150)
  const hc = await page.eval(`({ attr: document.documentElement.hasAttribute('data-contrast'), outline: getComputedStyle(document.activeElement).outlineStyle + ' ' + getComputedStyle(document.activeElement).outlineWidth })`)
  c.ok(hc.attr, 'Space toggles High contrast from the keyboard')
  c.ok(/solid 3px/.test(hc.outline), 'keyboard focus is visible (3 px ring in high contrast)', hc.outline)

  // Text size via the keyboard: focus the select, then pick 150 %.
  await setRow('Text size', '150')
  await setRow('Status colours', 'safe')
  await setRow('HUD panel opacity', '0.7')
  await setRow('Show key help (bottom right)', false)
  await page.sleep(200)
  const fx = await page.eval(`(async () => {
    // In-world colours read from the live vault-door effect (works in dev and in the production build).
    const doors = FOUYE.iam.doorFX, d = doors.doors[0]
    doors.grant(d.id); const allow = d.flashColor.getHexString()
    doors.deny(d.id); const deny = d.flashColor.getHexString()
    const STATUS_COLORS = { allow: { getHexString: () => allow }, deny: { getHexString: () => deny } }
    const root = document.documentElement
    return { font: getComputedStyle(root).fontSize, cv: root.dataset.colorVision, danger: getComputedStyle(root).getPropertyValue('--fy-danger').trim(),
      deny: STATUS_COLORS.deny.getHexString(), allow: STATUS_COLORS.allow.getHexString(), help: getComputedStyle(document.querySelector('.hud-strip')).display,
      op: getComputedStyle(document.querySelector('.hud-status')).opacity }
  })()`)
  c.ok(fx.font === '24px', 'text size 150 % scales the interface text', fx.font)
  c.ok(fx.cv === 'safe' && fx.danger === '#e69f00', 'colour-vision-safe UI status colours', fx.danger)
  c.ok(fx.deny === 'e69f00' && fx.allow === '56b4e9', 'in-world firewall/door colours switch too (orange / blue)', `${fx.allow} / ${fx.deny}`)
  c.ok(fx.help === 'none', 'key help can be hidden')
  c.ok(fx.op === '1', 'high contrast keeps HUD panels fully opaque', fx.op)
  await page.screenshot('docs/screenshots/phase-11f/07-settings-accessibility.jpg')

  // Reload: everything persists and is applied at boot.
  await page.reload()
  await page.waitFor('window.FOUYE && FOUYE.flow.state === "MENU"', 30000)
  await hideDebugOverlays(page)
  const after = await page.eval(`(() => { const r = document.documentElement; return { size: r.dataset.textSize, hc: r.hasAttribute('data-contrast'), cv: r.dataset.colorVision, hide: r.hasAttribute('data-hide-help'), op: r.style.getPropertyValue('--fy-hud-opacity') } })()`)
  c.ok(after.size === '150' && after.hc && after.cv === 'safe' && after.hide && after.op === '0.7', 'all accessibility preferences persist across a reload', JSON.stringify(after))
  await page.press('Enter')
  await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 10000)
  await page.sleep(1200)
  const ov150 = await overlaps()
  await page.eval(`FOUYE.settings.set('textSize', '125'), true`); await page.sleep(400)
  const ov125 = await overlaps()
  c.ok(ov125.length === 0, 'no HUD overlaps at 125 % text', ov125.join(', '))
  await page.eval(`FOUYE.settings.set('textSize', '150'), true`); await page.sleep(400)
  c.ok(ov150.length === 0, 'no HUD overlaps at 150 % text, 1280×720', ov150.join(', '))
  await page.screenshot('docs/screenshots/phase-11f/08-high-contrast-150.jpg')

  // Reset all settings restores defaults (and the attributes).
  await page.press('Escape')
  await page.waitFor('FOUYE.flow.state === "PAUSED"', 5000)
  await clickText('.panel button', '/^Settings/')
  await page.waitFor('document.querySelector(".panel--settings")?.offsetParent', 5000)
  await clickText('.panel--settings .panel__footer button', '/Reset all settings/')
  await page.sleep(200)
  const def = await page.eval(`(() => { const r = document.documentElement; return { size: r.dataset.textSize, hc: r.hasAttribute('data-contrast'), cv: r.dataset.colorVision ?? null, hide: r.hasAttribute('data-hide-help') } })()`)
  c.ok(def.size === '100' && !def.hc && def.cv === null && !def.hide, 'Reset all settings restores the defaults', JSON.stringify(def))
  await page.press('Escape'); await page.sleep(200); await page.press('Escape')
  await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 5000)
  await page.sleep(800)
  const ov100 = await overlaps()
  c.ok(ov100.length === 0, 'no HUD overlaps at 100 %', ov100.join(', '))
} catch (e) { c.ok(false, 'script error', e.message) }
c.done(page)
await page.close()
