import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Object3D, PerspectiveCamera } from 'three'
import { ThirdPersonCamera } from '../src/player/ThirdPersonCamera.js'
import { CameraModes } from '../src/player/CameraModes.js'
import { EventBus } from '../src/core/EventBus.js'
import { config } from '../src/config.js'

function setup () {
  const held = new Set()
  const pressed = new Set()
  const input = { mouseDelta: { x: 0, y: 0 }, wheelDelta: 0, isActionDown: (a) => held.has(a), wasActionPressed: (a) => pressed.has(a) }
  const events = new EventBus()
  const modes = []
  events.on('camera:mode', ({ mode }) => modes.push(mode))
  const cfg = { ...config.thirdPerson }
  const rig = new ThirdPersonCamera({ camera: new PerspectiveCamera(60, 16 / 9, 0.1, 500), input, target: new Object3D(), config: cfg, inputConfig: { ...config.input } })
  const cam = new CameraModes({ rig, input, events, config: cfg })
  const frame = (n = 1) => { for (let i = 0; i < n; i++) { cam.update(); rig.update(1 / 60); pressed.clear() } }
  const press = (a) => { pressed.add(a); frame() }
  return { rig, cam, frame, press, held, events, modes }
}
const O = config.thirdPerson.overview

test('V enters the overview: elevated view, its own limits, no camera collision; V again restores the view', () => {
  const { rig, cam, frame, press, modes } = setup()
  rig.setView({ distance: 7, pitch: 0.4 })
  frame(300)
  press('overview')
  assert.equal(cam.mode, 'overview')
  assert.equal(rig.collisionEnabled, false)
  assert.equal(rig.limits.minDistance, O.minDistance)
  frame(1)
  assert.ok(rig.distance < O.distance, 'rises smoothly, not a cut')
  frame(300)
  assert.ok(Math.abs(rig.distance - O.distance) < 0.05 && Math.abs(rig.pitch - O.pitch) < 1e-3)
  const yaw = rig.yaw
  press('overview')
  frame(300)
  assert.equal(cam.mode, 'normal')
  assert.ok(rig.collisionEnabled)
  assert.ok(Math.abs(rig.distance - 7) < 0.05 && Math.abs(rig.pitch - 0.4) < 1e-3, 'previous view restored')
  assert.equal(rig.yaw, yaw, 'yaw kept: forward stays forward')
  assert.deepEqual(modes, ['overview', 'normal'])
})

test('zoom and tilt work inside the overview range', () => {
  const { rig, frame, press, held } = setup()
  press('overview')
  held.add('zoomOut'); frame(600); held.clear()
  assert.equal(rig.targetDistance, O.maxDistance)
  held.add('tiltUp'); frame(600); held.clear()
  assert.equal(rig.pitch, O.minPitch)
})

test('C in the overview returns to the chosen view behind the player', () => {
  const { rig, cam, frame, press } = setup()
  cam.setPreset('wide')
  frame(300)
  press('overview')
  frame(200)
  press('cameraReset')
  frame(400)
  assert.equal(cam.mode, 'normal')
  assert.ok(Math.abs(rig.distance - config.thirdPerson.presets.wide.distance) < 0.05)
  assert.ok(Math.abs(rig.pitch - config.thirdPerson.presets.wide.pitch) < 1e-2)
})

test('presets: Close / Standard / Wide set the view C returns to; a preset chosen in the overview applies on exit', () => {
  const { rig, cam, frame, press } = setup()
  for (const name of ['close', 'wide', 'standard']) {
    cam.setPreset(name)
    frame(400)
    assert.ok(Math.abs(rig.distance - config.thirdPerson.presets[name].distance) < 0.05, name)
    assert.deepEqual(rig.defaultView, config.thirdPerson.presets[name])
  }
  press('overview')
  frame(100)
  cam.setPreset('close')
  assert.equal(cam.mode, 'overview', 'stays in the overview')
  press('overview')
  frame(400)
  assert.ok(Math.abs(rig.distance - config.thirdPerson.presets.close.distance) < 0.05)
})

test('inspecting (W) or quitting to the menu leaves the overview', () => {
  const { rig, cam, frame, press, events } = setup()
  rig.setView({ distance: 6, pitch: 0.3 })
  frame(300)
  press('overview')
  frame(60)
  rig.focusOn({ x: 0, y: 1, z: -3 })
  events.emit('interact:inspect', { id: 'x', kind: 'resource' })
  assert.equal(cam.mode, 'normal')
  assert.equal(rig.collisionEnabled, true)
  frame(300)
  assert.ok(Math.abs(rig.distance - config.thirdPerson.focusDistance) < 0.05, 'inspect framing wins')
  rig.focusOn(null)
  frame(300)
  assert.ok(Math.abs(rig.distance - 6) < 0.05, 'after the card: the pre-overview distance')
  press('overview')
  events.emit('state:changed', { from: 'FREE_ROAM', to: 'MENU' })
  assert.equal(cam.mode, 'normal')
  assert.equal(rig.limits.maxDistance, config.thirdPerson.maxDistance)
})
