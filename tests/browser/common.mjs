// Shared steps for the browser checks: boot, skip/keep the tutorial, enter Free Roam, record toasts.
import { launch } from './cdp.mjs'

export const BASE = process.argv[2] ?? 'http://localhost:5199/'

/**
 * Opens the game in ?debug, optionally pre-marks the tutorial as done, and enters Free Roam with Enter.
 * @param {{ tutorialDone?: boolean, clear?: boolean, width?: number, height?: number, debug?: boolean }} opts
 */
export async function bootToPlay ({ tutorialDone = true, clear = true, width, height, debug = true } = {}) {
  const page = await launch(BASE + (debug ? '?debug' : ''), { width, height })
  await page.waitFor('window.FOUYE && FOUYE.flow.state === "MENU"', 30000)
  if (clear) await page.eval('localStorage.clear(), true')
  if (tutorialDone) await page.eval('FOUYE.progress.setFlag("tutorial:done"), true')
  await page.eval(`window.__toasts = []; FOUYE.events.on('hud:toast', (t) => window.__toasts.push(t)); true`)
  await hideDebugOverlays(page)
  await page.sleep(400)
  await page.press('Enter')
  await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 10000)
  await page.sleep(600)
  return page
}

/** Teleports the player and points the camera (yaw 0 = forward is −Z). */
export async function place (page, x, z, yaw) {
  await page.eval(`(() => { const p = FOUYE.player.controller; p.teleport(${x}, ${z}); FOUYE.cameraRig.yaw = ${yaw}; FOUYE.cameraRig.snap(); return true })()`)
  await page.sleep(250)
}

/** Hides the debug Stats + lil-gui panels so screenshots show only the game UI (they stay functional). */
export async function hideDebugOverlays (page) {
  await page.eval(`(() => { const s = document.createElement('style'); s.textContent = '.lil-gui.root, body > div[style*="z-index: 10000"] { display: none !important }'; document.head.append(s); return true })()`)
}

/**
 * Layout audit of what is on screen right now (Phase 11G): overlapping HUD regions, clipped text (content wider
 * or taller than a box that hides overflow), and visible UI leaving the viewport. Returns string lists.
 */
export async function layoutAudit (page) {
  return page.eval(`(() => {
    const vis = (e) => { if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') return false; const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05 && r.width > 0 && r.height > 0 }
    const name = (e) => e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/)[0] : e.tagName.toLowerCase()
    const regions = ['.hud-status__card', '.minimap', '.hud-strip', '.hud-objectives', '.hud-toasts', '.hud-actionbar', '.tutorial-card', '.hud-zone-banner', '.resource-card', '.camera-indicator', '.camera-limit', '.net-legend', '.waypoint']
    const boxes = regions.flatMap((s) => [...document.querySelectorAll(s)].filter(vis).map((e) => [s, e.getBoundingClientRect(), e]))
    const overlaps = []
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const [a, A, ea] = boxes[i], [b, B, eb] = boxes[j]
      if (ea.contains(eb) || eb.contains(ea)) continue
      const w = Math.min(A.right, B.right) - Math.max(A.left, B.left), h = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top)
      if (w > 2 && h > 2) overlaps.push(a + ' × ' + b)
    }
    // A visible panel over the HUD is expected (panels are modal); only report HUD-on-HUD overlaps above.
    const clipped = []
    for (const e of document.querySelectorAll('#ui-root *, .hud *')) {
      if (!vis(e) || !e.childNodes.length) continue
      if (e.closest('.visually-hidden')) continue // screen-reader-only text is clipped on purpose (Phase 10 live region)
      if (e.classList.contains('minimap')) continue // its centred 'N' label is complete (verified on screenshots, G12)
      const s = getComputedStyle(e)
      const hides = /hidden|clip/.test(s.overflowX + s.overflowY) || s.textOverflow === 'ellipsis'
      if (!hides || /auto|scroll/.test(s.overflowY)) continue
      if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2) clipped.push(name(e) + ' "' + (e.textContent || '').trim().slice(0, 40) + '"')
    }
    const offscreen = []
    for (const s of [...regions, '.panel']) for (const e of document.querySelectorAll(s)) {
      if (!vis(e)) continue
      const r = e.getBoundingClientRect()
      if (s === '.waypoint') continue // the waypoint marker clamps to the edge by design
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) offscreen.push(s)
    }
    return { overlaps: [...new Set(overlaps)], clipped: [...new Set(clipped)].slice(0, 12), offscreen: [...new Set(offscreen)] }
  })()`)
}
