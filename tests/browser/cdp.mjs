// Minimal headless-Chrome driver over the DevTools protocol (Node's built-in WebSocket; no dependencies).
// Used by the Phase 11F browser checks: `node tests/browser/<script>.mjs [url]`. Not part of `npm test`.
import { spawn } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/**
 * Where an evidence file (screenshot, JSON report) is written. The committed evidence under `docs/` is only
 * overwritten on purpose: `FOUYE_SHOTS=1 node tests/browser/<script>.mjs`. Otherwise files go to a temp folder,
 * so an ordinary test run never replaces a phase's screenshots (11G.8: re-runs had rewritten phase-11f).
 * @param {string} file path relative to the repo, e.g. 'docs/screenshots/phase-11f/09-tutorial-welcome.jpg'
 */
export function evidence (file) {
  const target = process.env.FOUYE_SHOTS === '1' ? file : join(tmpdir(), 'fouye-evidence', file)
  mkdirSync(dirname(target), { recursive: true })
  return target
}

const KEYS = {
  ArrowUp: [38, 'ArrowUp'], ArrowDown: [40, 'ArrowDown'], ArrowLeft: [37, 'ArrowLeft'], ArrowRight: [39, 'ArrowRight'],
  Space: [32, ' '], Enter: [13, 'Enter'], Escape: [27, 'Escape'], Backspace: [8, 'Backspace'], Tab: [9, 'Tab'],
  ShiftLeft: [16, 'Shift'], Equal: [187, '='], Minus: [189, '-'],
  PageUp: [33, 'PageUp'], PageDown: [34, 'PageDown'], End: [35, 'End'], Home: [36, 'Home']
}
function keyInfo (code) {
  if (KEYS[code]) return { keyCode: KEYS[code][0], key: KEYS[code][1] }
  const m = /^Key([A-Z])$/.exec(code)
  if (m) return { keyCode: m[1].charCodeAt(0), key: m[1].toLowerCase() }
  const d = /^Digit(\d)$/.exec(code)
  if (d) return { keyCode: 48 + Number(d[1]), key: d[1] }
  throw new Error('unknown key ' + code)
}

/** Launches Chrome, opens `url`, returns a page handle. */
export async function launch (url, { width = 1280, height = 720, port = 9333 + Math.floor(Math.random() * 400), extraArgs = [] } = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'fouye-cdp-'))
  const chrome = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${width},${height}`,
    '--no-first-run', '--no-default-browser-check', '--enable-unsafe-swiftshader', '--use-angle=metal', '--ignore-gpu-blocklist', ...extraArgs, 'about:blank'
  ], { stdio: 'ignore' })
  // Never leave a headless Chrome rendering the game after the script ends, crashes or is interrupted (11G.4:
  // three orphans from failed runs kept the GPU busy for hours and throttled later measurements).
  const reap = () => { try { chrome.kill('SIGKILL') } catch {} try { rmSync(profile, { recursive: true, force: true }) } catch {} }
  process.once('exit', reap)
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(sig, () => { reap(); process.exit(130) })
  process.once('uncaughtException', (e) => { globalThis.console.error(e); reap(); process.exit(1) })
  process.once('unhandledRejection', (e) => { globalThis.console.error(e); reap(); process.exit(1) })
  let targets
  for (let i = 0; i < 60; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (targets.some((t) => t.type === 'page')) break } catch {}
    await sleep(150)
  }
  const target = targets.find((t) => t.type === 'page')
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
  let id = 0
  const pending = new Map()
  const console = []
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.id && pending.has(msg.id)) { const { res, rej } = pending.get(msg.id); pending.delete(msg.id); msg.error ? rej(new Error(msg.error.message)) : res(msg.result) }
    if (msg.method === 'Runtime.consoleAPICalled' && ['warning', 'error'].includes(msg.params.type)) {
      console.push(`${msg.params.type}: ${msg.params.args.map((a) => a.value ?? a.description).join(' ')}`)
    }
    if (msg.method === 'Runtime.exceptionThrown') console.push('exception: ' + (msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text))
    if (msg.method === 'Log.entryAdded' && ['warning', 'error'].includes(msg.params.entry.level)) console.push(`log ${msg.params.entry.level}: ${msg.params.entry.text}`)
  }
  // Every protocol call times out (K71: a rare headless hang used to stall a script forever; now it fails loudly).
  const SEND_TIMEOUT = Number(process.env.CDP_TIMEOUT ?? 60000)
  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id
    const timer = setTimeout(() => { pending.delete(i); rej(new Error(`CDP timeout after ${SEND_TIMEOUT} ms: ${method}`)) }, SEND_TIMEOUT)
    pending.set(i, { res: (v) => { clearTimeout(timer); res(v) }, rej: (e) => { clearTimeout(timer); rej(e) } })
    ws.send(JSON.stringify({ id: i, method, params }))
  })
  await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable')
  await send('Emulation.setFocusEmulationEnabled', { enabled: true })
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
  await send('Page.navigate', { url })

  const page = {
    send, console, sleep,
    /** Evaluates an expression (async allowed) and returns its JSON value. */
    async eval (expr) {
      const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
      return r.result.value
    },
    async waitFor (expr, timeout = 20000) {
      const t0 = Date.now()
      while (Date.now() - t0 < timeout) { try { if (await page.eval(expr)) return true } catch {} await sleep(100) }
      throw new Error('timeout waiting for ' + expr)
    },
    async keyDown (code) {
      const k = keyInfo(code)
      const text = code === 'Enter' ? '\r' : code === 'Space' ? ' ' : undefined // Enter/Space activate focused buttons
      await send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', code, key: k.key, windowsVirtualKeyCode: k.keyCode, text })
    },
    async keyUp (code) { const k = keyInfo(code); await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: k.key, windowsVirtualKeyCode: k.keyCode }) },
    async press (code, holdMs = 60) { await page.keyDown(code); await sleep(holdMs); await page.keyUp(code); await sleep(60) },
    async hold (code, ms) { await page.press(code, ms) },
    async click (x, y) {
      for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })
    },
    async screenshot (file, quality = 85) {
      const r = await send('Page.captureScreenshot', { format: 'jpeg', quality })
      writeFileSync(evidence(file), Buffer.from(r.data, 'base64'))
    },
    async reload () { await send('Page.reload', { ignoreCache: false }) },
    async close () { try { ws.close() } catch {} chrome.kill('SIGKILL'); await sleep(200); try { rmSync(profile, { recursive: true, force: true }) } catch {} }
  }
  return page
}

/** Tiny check recorder: prints ✔/✘ lines and a summary; exit code 1 on failure. */
export function checker (name) {
  const results = []
  return {
    ok (cond, label, detail = '') { results.push(!!cond); console.log(`${cond ? '✔' : '✘'} ${label}${detail ? ' — ' + detail : ''}`) },
    done (page) {
      const pass = results.filter(Boolean).length
      const warn = page?.console ?? []
      console.log(`\n${name}: ${pass}/${results.length} checks, ${warn.length} console warnings/errors`)
      warn.forEach((w) => console.log('  ' + w))
      process.exitCode = pass === results.length && warn.length === 0 ? 0 : 1
    }
  }
}
