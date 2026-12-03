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
