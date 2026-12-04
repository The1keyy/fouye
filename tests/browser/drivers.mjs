// Phase 13.7 — page drivers for Firefox (WebDriver BiDi, built into Firefox) and Safari (classic WebDriver through
// macOS's safaridriver), with the same surface as cdp.mjs's page (eval, waitFor, keyDown/keyUp, press, hold,
// screenshot, close, console). No dependencies: Node's built-in fetch and WebSocket.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { evidence } from './cdp.mjs'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const FIREFOX = process.env.FIREFOX ?? '/Applications/Firefox.app/Contents/MacOS/firefox'

/** KeyboardEvent.code → WebDriver key value (the browser derives `code` from it). */
const WD_KEYS = { ArrowUp: '\uE013', ArrowDown: '\uE015', ArrowLeft: '\uE012', ArrowRight: '\uE014', Enter: '\uE006', Escape: '\uE00C', ShiftLeft: '\uE008', Tab: '\uE004', Space: ' ' } // \uE006 = Enter (\uE007 is the numpad Enter)
function wdKey (code) {
  if (WD_KEYS[code]) return WD_KEYS[code]
  const m = /^Key([A-Z])$/.exec(code)
  if (m) return m[1].toLowerCase()
  throw new Error('unknown key ' + code)
}

/** Wraps an expression so it returns { ok, v } as a JSON string (await allowed), for both protocols. */
const wrap = (expr) => `(async () => { try { return JSON.stringify({ ok: true, v: await (${expr}) }) } catch (e) { return JSON.stringify({ ok: false, v: String(e && e.stack || e) }) } })()`
const unwrap = (s) => { const r = JSON.parse(s); if (!r.ok) throw new Error(r.v); return r.v }

/** Shared helpers built on eval + key primitives. */
function common (page) {
  page.sleep = sleep
  page.waitFor = async (expr, timeout = 20000) => {
    const t0 = Date.now()
    while (Date.now() - t0 < timeout) { try { if (await page.eval(expr)) return true } catch {} await sleep(150) }
    throw new Error('timeout waiting for ' + expr)
  }
  page.press = async (code, holdMs = 60) => { await page.keyDown(code); await sleep(holdMs); await page.keyUp(code); await sleep(60) }
  page.hold = (code, ms) => page.press(code, ms)
  return page
}

/** Firefox over WebDriver BiDi. Headed by default (FOUYE_HEADLESS=1 for headless). */
export async function launchFirefox (url, { width = 1280, height = 720, port = 9700 + Math.floor(Math.random() * 200) } = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'fouye-ff-'))
  writeFileSync(join(profile, 'user.js'), [
    ['browser.shell.checkDefaultBrowser', false], ['datareporting.policy.dataSubmissionEnabled', false],
    ['toolkit.telemetry.reportingpolicy.firstRun', false], ['browser.aboutwelcome.enabled', false],
    ['browser.startup.homepage_override.mstone', '"ignore"'], ['app.update.auto', false]
  ].map(([k, v]) => `user_pref("${k}", ${v});`).join('\n'))
  const args = ['--remote-debugging-port', String(port), '--profile', profile, '--no-remote', '--new-instance', '--width', String(width), '--height', String(height + 90)]
  if (process.env.FOUYE_HEADLESS === '1') args.push('--headless')
  const ff = spawn(FIREFOX, args, { stdio: 'ignore' })
  const reap = () => { try { ff.kill('SIGKILL') } catch {} try { rmSync(profile, { recursive: true, force: true }) } catch {} }
  process.once('exit', reap)
  let ws
  for (let i = 0; i < 100 && !ws; i++) {
    await sleep(200)
    try { const s = new WebSocket(`ws://127.0.0.1:${port}/session`); await new Promise((r, j) => { s.onopen = r; s.onerror = j }); ws = s } catch {}
  }
  if (!ws) { reap(); throw new Error('Firefox BiDi did not start') }
  let id = 0
  const pending = new Map()
  const console = []
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data)
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.type === 'error' ? p.rej(new Error(`${m.error}: ${m.message}`)) : p.res(m.result) }
    if (m.method === 'log.entryAdded' && ['warn', 'error'].includes(m.params.level)) console.push(`${m.params.level}: ${m.params.text}`)
  }
  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id
    const t = setTimeout(() => { pending.delete(i); rej(new Error('BiDi timeout: ' + method)) }, 60000)
    pending.set(i, { res: (v) => { clearTimeout(t); res(v) }, rej: (e) => { clearTimeout(t); rej(e) } })
    ws.send(JSON.stringify({ id: i, method, params }))
  })
  const session = await send('session.new', { capabilities: {} })
  await send('session.subscribe', { events: ['log.entryAdded'] })
  const context = (await send('browsingContext.getTree', {})).contexts[0].context
  await send('browsingContext.setViewport', { context, viewport: { width, height } }).catch(() => {})
  await send('browsingContext.navigate', { context, url, wait: 'complete' })
  const keys = (actions) => send('input.performActions', { context, actions: [{ type: 'key', id: 'kb', actions }] })
  return common({
    name: 'firefox', version: session.capabilities.browserVersion, console, send,
    async eval (expr) {
      const r = await send('script.evaluate', { expression: wrap(expr), target: { context }, awaitPromise: true, resultOwnership: 'none' })
      if (r.type === 'exception') throw new Error(r.exceptionDetails.text)
      return unwrap(r.result.value)
    },
    keyDown: (code) => keys([{ type: 'keyDown', value: wdKey(code) }]),
    keyUp: (code) => keys([{ type: 'keyUp', value: wdKey(code) }]),
    async screenshot (file) {
      const r = await send('browsingContext.captureScreenshot', { context })
      writeFileSync(evidence(file.replace(/\.jpg$/, '.png')), Buffer.from(r.data, 'base64'))
    },
    async close () { try { await send('session.end') } catch {} try { ws.close() } catch {} reap(); await sleep(300) }
  })
}

/**
 * Safari over classic WebDriver (safaridriver ships with macOS). Needs one-time setup by the user:
 * `safaridriver --enable` (admin password) — Safari then opens a separate, visibly marked automation window.
 */
export async function launchSafari (url, { width = 1280, height = 720, port = 4440 + Math.floor(Math.random() * 50) } = {}) {
  const driver = spawn('safaridriver', ['-p', String(port)], { stdio: 'ignore' })
  const reap = () => { try { driver.kill('SIGKILL') } catch {} }
  process.once('exit', reap)
  const base = `http://127.0.0.1:${port}`
  const call = async (method, path, body) => {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
    const j = await r.json()
    if (j.value && j.value.error) throw new Error(`${j.value.error}: ${j.value.message}`)
    return j.value
  }
  let created
  for (let i = 0; i < 50 && !created; i++) {
    await sleep(200)
    try { created = await call('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'safari' } } }) } catch (e) { if (!/ECONNREFUSED|fetch failed/.test(e.message + e.cause)) { reap(); throw e } }
  }
  if (!created) { reap(); throw new Error('safaridriver did not start') }
  const sid = created.sessionId
  const s = (path) => `/session/${sid}${path}`
  await call('POST', s('/window/rect'), { width, height: height + 80, x: 0, y: 0 }).catch(() => {})
  await call('POST', s('/url'), { url })
  const keys = (actions) => call('POST', s('/actions'), { actions: [{ type: 'key', id: 'kb', actions }] })
  // Safari's WebDriver has no console log endpoint: record warnings/errors from the moment the page answers.
  const console = []
  const page = common({
    name: 'safari', version: created.capabilities.browserVersion, console,
    async eval (expr) {
      return unwrap(await call('POST', s('/execute/async'), { script: `const done = arguments[arguments.length - 1]; ${wrap(expr)}.then(done)`, args: [] }))
    },
    keyDown: (code) => keys([{ type: 'keyDown', value: wdKey(code) }]),
    keyUp: (code) => keys([{ type: 'keyUp', value: wdKey(code) }]),
    async screenshot (file) { writeFileSync(evidence(file.replace(/\.jpg$/, '.png')), Buffer.from(await call('GET', s('/screenshot')), 'base64')) },
    async collectConsole () {
      const got = await page.eval('window.__fouyeLog ? window.__fouyeLog.splice(0) : []')
      console.push(...got)
    },
    async close () { try { await page.collectConsole() } catch {} try { await call('DELETE', s('')) } catch {} reap(); await sleep(300) }
  })
  return page
}

/** Installs a console.warn / console.error / window error recorder (for drivers without a log channel). */
export const LOG_HOOK = `(() => { if (window.__fouyeLog) return true; window.__fouyeLog = []
  for (const k of ['warn', 'error']) { const f = console[k].bind(console); console[k] = (...a) => { window.__fouyeLog.push(k + ': ' + a.join(' ')); f(...a) } }
  addEventListener('error', (e) => window.__fouyeLog.push('exception: ' + e.message))
  addEventListener('unhandledrejection', (e) => window.__fouyeLog.push('rejection: ' + e.reason)); return true })()`
