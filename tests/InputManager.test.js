import { test } from 'node:test'
import assert from 'node:assert/strict'
import { InputManager } from '../src/core/InputManager.js'
import { EventBus } from '../src/core/EventBus.js'
import { config } from '../src/config.js'

/** Builds an InputManager wired to fake event targets that behave like window / document / canvas. */
function setup (overrides = {}) {
  const keyTarget = new EventTarget()
  const doc = new EventTarget()
  doc.pointerLockElement = null
  doc.hidden = false
  doc.exitPointerLock = () => { doc.pointerLockElement = null; doc.dispatchEvent(new Event('pointerlockchange')) }
  const element = new EventTarget()
  element.requestPointerLock = () => { doc.pointerLockElement = element; doc.dispatchEvent(new Event('pointerlockchange')); return Promise.resolve() }
  const events = new EventBus()
  const cfg = { ...config.input, bindings: { ...config.input.bindings }, ...overrides }
  const input = new InputManager({ element, config: cfg, events, keyTarget, doc })
  const down = (code, extra) => keyTarget.dispatchEvent(keyEvent('keydown', code, extra))
  const up = (code) => keyTarget.dispatchEvent(keyEvent('keyup', code))
  return { input, keyTarget, doc, element, events, down, up }
}

function keyEvent (type, code, extra = {}) {
  const e = new Event(type, { cancelable: true })
  Object.assign(e, { code, repeat: false, metaKey: false, ctrlKey: false, altKey: false }, extra)
  return e
}
const mouseMove = (x, y) => Object.assign(new Event('mousemove'), { movementX: x, movementY: y })

test('default layout: arrows move, WASD are actions (not movement)', () => {
  const { input, down } = setup()
  down('ArrowUp')
  down('KeyW')
  input.update()
  assert.equal(input.isActionDown('moveForward'), true)
  assert.equal(input.wasActionPressed('inspect'), true, 'W is Inspect')
  assert.deepEqual(config.input.bindings.moveForward, ['ArrowUp'])
  for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) {
    const movementActions = ['moveForward', 'moveBack', 'moveLeft', 'moveRight']
    assert.ok(!movementActions.some((a) => config.input.bindings[a].includes(code)), `${code} must not move`)
  }
})

test('every action in the requested layout is bound exactly as specified', () => {
  const expected = {
    moveForward: 'ArrowUp', moveBack: 'ArrowDown', moveLeft: 'ArrowLeft', moveRight: 'ArrowRight',
    jump: 'Space', sprint: 'ShiftLeft', cameraLeft: 'KeyQ', inspect: 'KeyW', interact: 'KeyE',
    cameraRight: 'KeyR', toggleNetworkView: 'KeyA', openSecurity: 'KeyS', resourceInfo: 'KeyD',
    execute: 'KeyF', objectives: 'Tab', pause: 'Escape', mute: 'KeyM', cameraReset: 'KeyC'
  }
  for (const [action, code] of Object.entries(expected)) {
    assert.ok(config.input.bindings[action].includes(code), `${action} → ${code}`)
  }
  // No key may trigger two different actions.
  const all = Object.values(config.input.bindings).flat()
  assert.equal(new Set(all).size, all.length, 'duplicate key binding')
})

test('held actions vs single-press actions', () => {
  const { input, down, up } = setup()
  down('KeyE')
  input.update()
  assert.equal(input.wasActionPressed('interact'), true)
  assert.equal(input.isActionDown('interact'), true)
  input.update()
  assert.equal(input.wasActionPressed('interact'), false, 'a press lasts exactly one frame')
  assert.equal(input.isActionDown('interact'), true, 'but the key is still held')
  up('KeyE')
  input.update()
  assert.equal(input.wasActionReleased('interact'), true)
})

test('OS key-repeat does not count as a new press', () => {
  const { input, down } = setup()
  down('KeyE')
  input.update()
  down('KeyE', { repeat: true })
  input.update()
  assert.equal(input.wasActionPressed('interact'), false)
})

test('a tap between two frames is still seen as pressed', () => {
  const { input, down, up } = setup()
  down('KeyF')
  up('KeyF')
  input.update()
  assert.equal(input.wasActionPressed('execute'), true)
  assert.equal(input.isActionDown('execute'), false)
})

test('simultaneous movement, sprint, camera rotation and a single-press action', () => {
  const { input, down } = setup()
  down('ArrowUp')
  down('ArrowLeft')
  down('ShiftLeft')
  down('KeyQ')
  input.update()
  down('KeyE') // tap interact while running and turning
  input.update()
  assert.equal(input.isActionDown('moveForward'), true)
  assert.equal(input.isActionDown('moveLeft'), true)
  assert.equal(input.isActionDown('sprint'), true)
  assert.equal(input.isActionDown('cameraLeft'), true)
  assert.equal(input.wasActionPressed('interact'), true)
})

test('actionAxis combines opposite actions', () => {
  const { input, down } = setup()
  down('ArrowUp')
  assert.equal(input.actionAxis('moveBack', 'moveForward'), 1)
  down('ArrowDown')
  assert.equal(input.actionAxis('moveBack', 'moveForward'), 0)
})

test('either Shift key sprints', () => {
  const { input, down } = setup()
  down('ShiftRight')
  assert.equal(input.isActionDown('sprint'), true)
})

test('unknown action names fail loudly (typo protection)', () => {
  const { input } = setup()
  assert.throws(() => input.isActionDown('moveFoward'), /unknown action/)
})

test('setBindings rebinds an action at runtime', () => {
  const { input, down } = setup()
  input.setBindings({ ...config.input.bindings, interact: ['KeyG'] })
  down('KeyG')
  input.update()
  assert.equal(input.wasActionPressed('interact'), true)
})

test('arrow keys, Space and Tab have their browser default prevented during gameplay', () => {
  const { keyTarget } = setup()
  for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']) {
    const e = keyEvent('keydown', code)
    keyTarget.dispatchEvent(e)
    assert.equal(e.defaultPrevented, true, code)
  }
})

test('browser shortcuts, Escape and unbound keys are left alone', () => {
  const { keyTarget } = setup()
  const copy = keyEvent('keydown', 'KeyC', { metaKey: true })
  const esc = keyEvent('keydown', 'Escape')
  const unbound = keyEvent('keydown', 'F5')
  for (const e of [copy, esc, unbound]) keyTarget.dispatchEvent(e)
  assert.equal(copy.defaultPrevented, false)
  assert.equal(esc.defaultPrevented, false)
  assert.equal(unbound.defaultPrevented, false)
})

test('when gameplay input is disabled (menus), browser defaults are restored', () => {
  const { input, keyTarget } = setup()
  input.setEnabled(false)
  const tab = keyEvent('keydown', 'Tab')
  keyTarget.dispatchEvent(tab)
  assert.equal(tab.defaultPrevented, false, 'Tab must still move focus between menu buttons')
})

test('keys typed into a configuration field are ignored (and not prevented)', () => {
  const { input, keyTarget } = setup()
  const e = keyEvent('keydown', 'ArrowUp')
  Object.defineProperty(e, 'target', { value: { tagName: 'INPUT' } })
  keyTarget.dispatchEvent(e)
  input.update()
  assert.equal(input.isActionDown('moveForward'), false)
  assert.equal(e.defaultPrevented, false, 'the caret must still move inside the field')
})

test('focusing a text field releases held movement keys', () => {
  const { input, keyTarget, down } = setup()
  down('ArrowUp')
  const focus = new Event('focusin')
  Object.defineProperty(focus, 'target', { value: { tagName: 'TEXTAREA' } })
  keyTarget.dispatchEvent(focus)
  input.update()
  assert.equal(input.isActionDown('moveForward'), false)
})

test('window blur and hidden tab release all held keys (no stuck movement)', () => {
  const { input, keyTarget, doc, down } = setup()
  down('ArrowUp')
  keyTarget.dispatchEvent(new Event('blur'))
  input.update()
  assert.equal(input.isActionDown('moveForward'), false)
  assert.equal(input.wasActionReleased('moveForward'), true)
  down('ArrowLeft')
  doc.hidden = true
  doc.dispatchEvent(new Event('visibilitychange'))
  assert.equal(input.isActionDown('moveLeft'), false)
})

test('optional mouse look: counts only while pointer-locked, summed per frame', () => {
  const { input, doc, element, events } = setup()
  const lockEvents = []
  events.on('input:pointerlock', (p) => lockEvents.push(p.locked))
  doc.dispatchEvent(mouseMove(10, 5)) // not locked: ignored
  input.update()
  assert.deepEqual(input.mouseDelta, { x: 0, y: 0 })
  element.dispatchEvent(new Event('click'))
  assert.equal(input.locked, true)
  doc.dispatchEvent(mouseMove(10, 5))
  doc.dispatchEvent(mouseMove(-4, 1))
  input.update()
  assert.deepEqual(input.mouseDelta, { x: 6, y: 6 })
  input.update()
  assert.deepEqual(input.mouseDelta, { x: 0, y: 0 })
  input.exitPointerLock()
  assert.deepEqual(lockEvents, [true, false])
})

test('with mouseLook off, clicking does not capture the mouse', () => {
  const { input, element } = setup({ mouseLook: false })
  element.dispatchEvent(new Event('click'))
  assert.equal(input.locked, false)
})

test('setMouseLook(false) releases a captured mouse', () => {
  const { input, element } = setup()
  element.dispatchEvent(new Event('click'))
  input.setMouseLook(false)
  assert.equal(input.locked, false)
})

test('glitch-sized mouse jumps are discarded', () => {
  const { input, doc, element } = setup()
  element.dispatchEvent(new Event('click'))
  doc.dispatchEvent(mouseMove(5000, -3000))
  doc.dispatchEvent(mouseMove(3, 2))
  input.update()
  assert.deepEqual(input.mouseDelta, { x: 3, y: 2 })
})

test('wheel deltas are normalized to pixels and the page scroll is prevented', () => {
  const { input, element } = setup()
  const lines = Object.assign(new Event('wheel', { cancelable: true }), { deltaY: 3, deltaMode: 1 })
  element.dispatchEvent(lines)
  input.update()
  assert.equal(input.wheelDelta, 48)
  assert.equal(lines.defaultPrevented, true)
})

test('setEnabled(false) releases keys and ignores further input', () => {
  const { input, down } = setup()
  down('ArrowUp')
  input.setEnabled(false)
  down('ArrowLeft')
  input.update()
  assert.equal(input.isActionDown('moveForward'), false)
  assert.equal(input.isActionDown('moveLeft'), false)
  input.setEnabled(true)
  down('ArrowLeft')
  assert.equal(input.isActionDown('moveLeft'), true)
})

test('dispose removes every listener', () => {
  const { input, down } = setup()
  input.dispose()
  down('ArrowUp')
  input.update()
  assert.equal(input.isActionDown('moveForward'), false)
})

test('Phase 11D camera keys (Z X T G V) are ignored while typing and while a menu is open', () => {
  const { input, keyTarget } = setup()
  for (const code of ['KeyZ', 'KeyX', 'KeyT', 'KeyG', 'KeyV']) {
    const e = keyEvent('keydown', code)
    Object.defineProperty(e, 'target', { value: { tagName: 'TEXTAREA' } })
    keyTarget.dispatchEvent(e)
  }
  input.update()
  for (const a of ['zoomIn', 'zoomOut', 'tiltUp', 'tiltDown']) assert.equal(input.isActionDown(a), false, a)
  assert.equal(input.wasActionPressed('overview'), false)
  input.setEnabled(false)
  keyTarget.dispatchEvent(keyEvent('keydown', 'KeyV'))
  input.update()
  assert.equal(input.wasActionPressed('overview'), false, 'menu open: no overview')
})
