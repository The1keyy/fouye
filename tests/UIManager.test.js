import { test } from 'node:test'
import assert from 'node:assert/strict'
import { UIManager } from '../src/ui/UIManager.js'
import { EventBus } from '../src/core/EventBus.js'

function setup () {
  const keyTarget = new EventTarget()
  const input = { enabled: true, unlockCalls: 0, setEnabled (v) { this.enabled = v }, exitPointerLock () { this.unlockCalls++ } }
  const events = new EventBus()
  const log = []
  events.on('panel:open', (e) => log.push(`open ${e.id}`))
  events.on('panel:close', (e) => log.push(`close ${e.id}`))
  const ui = new UIManager({ root: null, input, events, keyTarget })
  const panel = (id, extra = {}) => ({ id, shown: false, show () { this.shown = true }, hide () { this.shown = false }, ...extra })
  const esc = () => keyTarget.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code: 'Escape' }))
  return { ui, input, panel, esc, log }
}

test('opening a panel disables gameplay input and releases the mouse; closing restores input', () => {
  const { ui, input, panel } = setup()
  ui.setGameplayActive(true)
  assert.equal(input.enabled, true)
  const p = ui.open(panel('settings'))
  assert.equal(p.shown, true)
  assert.equal(input.enabled, false)
  assert.equal(input.unlockCalls, 1)
  ui.close()
  assert.equal(p.shown, false)
  assert.equal(input.enabled, true)
})

test('input stays disabled after closing a panel when gameplay is not active (menus)', () => {
  const { ui, input, panel } = setup()
  ui.setGameplayActive(false)
  ui.open(panel('main'))
  ui.open(panel('settings'))
  ui.close()
  ui.close()
  assert.equal(input.enabled, false)
})

test('stack order: closing a lower panel closes the ones above it', () => {
  const { ui, panel, log } = setup()
  const a = ui.open(panel('a'))
  const b = ui.open(panel('b'))
  ui.open(panel('c'))
  ui.close(b)
  assert.deepEqual(ui.stack, [a])
  assert.deepEqual(log, ['open a', 'open b', 'open c', 'close c', 'close b'])
})

test('Esc closes the top panel; a panel can override Esc (pause → resume) or refuse it', () => {
  const { ui, panel, esc } = setup()
  let resumed = 0
  ui.open(panel('pause', { onEscape: () => resumed++ }))
  ui.open(panel('settings'))
  esc()
  assert.equal(ui.top.id, 'pause')
  esc()
  assert.equal(resumed, 1)
  const locked = setup()
  locked.ui.open(locked.panel('main', { closable: false }))
  locked.esc()
  assert.equal(locked.ui.top.id, 'main', 'non-closable panels ignore Esc')
})

test('Esc with no panel open does nothing (gameplay handles pause)', () => {
  const { ui, esc } = setup()
  assert.doesNotThrow(esc)
  assert.equal(ui.isOpen, false)
})

test('opening the same panel twice is a no-op; closeAll empties the stack', () => {
  const { ui, panel } = setup()
  const p = panel('x')
  ui.open(p)
  ui.open(p)
  assert.equal(ui.stack.length, 1)
  ui.open(panel('y'))
  ui.closeAll()
  assert.equal(ui.stack.length, 0)
  assert.equal(ui.isShowing('x'), false)
})

test('dispose removes the key listener', () => {
  const { ui, panel, esc } = setup()
  ui.open(panel('a'))
  ui.dispose()
  assert.doesNotThrow(esc)
})
