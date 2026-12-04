import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Object3D, PerspectiveCamera, Vector3 } from 'three'
import { ThirdPersonCamera } from '../src/player/ThirdPersonCamera.js'
import { config } from '../src/config.js'

function setup (overrides = {}) {
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 500)
  const target = new Object3D()
  // Fake InputManager: `held` and `pressed` are sets of action names.
  const held = new Set()
  const pressed = new Set()
  const input = {
    mouseDelta: { x: 0, y: 0 },
    wheelDelta: 0,
    isActionDown: (a) => held.has(a),
    wasActionPressed: (a) => pressed.has(a)
  }
  const rig = new ThirdPersonCamera({
    camera, input, target,
    config: { ...config.thirdPerson, ...overrides },
    inputConfig: { ...config.input }
  })
  const frame = (dx = 0, dy = 0, wheel = 0, dt = 1 / 60) => {
    input.mouseDelta.x = dx
    input.mouseDelta.y = dy
    input.wheelDelta = wheel
    rig.update(dt)
    pressed.clear() // presses last one frame
  }
  return { camera, target, rig, frame, held, pressed }
}

test('starts behind the player (+Z side) and looks at the pivot', () => {
  const { camera, rig } = setup()
  assert.ok(camera.position.z > 0)
  const toPivot = rig.pivot.clone().sub(camera.position).normalize()
  const looking = camera.getWorldDirection(new Vector3())
  assert.ok(looking.dot(toPivot) > 0.99999)
  assert.ok(Math.abs(camera.position.distanceTo(rig.pivot) - config.thirdPerson.distance) < 1e-9)
})

test('mouse right turns the view right (camera forward rotates toward +X at yaw 0)', () => {
  const { camera, frame } = setup()
  frame(200, 0)
  const looking = camera.getWorldDirection(new Vector3())
  assert.ok(looking.x > 0.3, `looking ${looking.toArray()}`)
})

test('pitch is clamped: the camera cannot flip over the top or go under', () => {
  const { rig, frame } = setup()
  for (let i = 0; i < 100; i++) frame(0, 250) // drag down a lot (look down)
  assert.equal(rig.pitch, config.thirdPerson.maxPitch)
  for (let i = 0; i < 100; i++) frame(0, -250) // drag up a lot (look up)
  assert.equal(rig.pitch, config.thirdPerson.minPitch)
})

test('the camera never goes below the minimum height, even when looking up', () => {
  const { camera, frame } = setup({ distance: 9 })
  for (let i = 0; i < 100; i++) frame(0, -250)
  assert.ok(camera.position.y >= config.thirdPerson.minHeight - 1e-9, `y = ${camera.position.y}`)
})

test('zoom is clamped and eased', () => {
  const { rig, frame } = setup()
  frame(0, 0, 100000)
  assert.equal(rig.targetDistance, config.thirdPerson.maxDistance)
  assert.ok(rig.distance < config.thirdPerson.maxDistance, 'distance eases instead of jumping')
  for (let i = 0; i < 300; i++) frame()
  assert.ok(Math.abs(rig.distance - config.thirdPerson.maxDistance) < 1e-3)
  frame(0, 0, -100000)
  assert.equal(rig.targetDistance, config.thirdPerson.minDistance)
})

test('the pivot follows a moving target smoothly and catches up', () => {
  const { rig, target, frame } = setup()
  target.position.set(10, 0, 0)
  frame()
  assert.ok(rig.pivot.x > 0 && rig.pivot.x < 10, 'first frame: partway')
  for (let i = 0; i < 120; i++) frame()
  assert.ok(Math.abs(rig.pivot.x - 10) < 1e-3, `pivot.x ${rig.pivot.x}`)
  assert.ok(Math.abs(rig.pivot.y - config.thirdPerson.pivotHeight) < 1e-9)
})

test('snap() jumps straight to the target', () => {
  const { rig, target } = setup()
  target.position.set(-5, 0, 3)
  rig.snap()
  assert.ok(rig.pivot.distanceTo(new Vector3(-5, config.thirdPerson.pivotHeight, 3)) < 1e-9)
})

test('Q rotates the view left and R right, with eased (not instant) turn speed', () => {
  const { rig, held, frame } = setup()
  held.add('cameraLeft')
  frame()
  const firstFrameTurn = rig.yaw
  assert.ok(firstFrameTurn > 0, 'Q increases yaw (view turns left)')
  assert.ok(firstFrameTurn < config.thirdPerson.keyTurnSpeed / 60 * 0.5, 'starts slowly (ease-in)')
  for (let i = 0; i < 60; i++) frame()
  assert.ok(Math.abs(rig.keyTurnVelocity - config.thirdPerson.keyTurnSpeed) < 0.01, 'reaches full speed')
  held.clear()
  frame()
  assert.ok(rig.keyTurnVelocity > 0, 'eases out instead of stopping dead')
  for (let i = 0; i < 90; i++) frame()
  assert.equal(rig.keyTurnVelocity, 0, 'comes to a full stop')
  const yawAfterQ = rig.yaw
  held.add('cameraRight')
  for (let i = 0; i < 30; i++) frame()
  assert.ok(rig.yaw < yawAfterQ, 'R turns the other way')
})

test('keyboard turning is frame-rate independent (30 Hz vs 144 Hz)', () => {
  const turned = (hz) => {
    const { rig, held, frame } = setup()
    held.add('cameraLeft')
    for (let i = 0; i < hz; i++) frame(0, 0, 0, 1 / hz)
    return rig.yaw
  }
  const slow = turned(30)
  const fast = turned(144)
  assert.ok(Math.abs(slow - fast) < 0.03, `30 Hz ${slow.toFixed(3)} vs 144 Hz ${fast.toFixed(3)}`)
})

test('C smoothly resets the camera behind the player at default pitch and distance', () => {
  const { rig, target, pressed, frame } = setup()
  target.rotation.y = 1.2 // player faces a different direction
  target.updateMatrixWorld()
  rig.yaw = -2
  rig.pitch = 0.9
  rig.targetDistance = 8
  pressed.add('cameraReset')
  frame()
  assert.equal(rig.resetting, true)
  assert.ok(Math.abs(rig.yaw - -2) > 0 && Math.abs(rig.yaw - 1.2) > 0.5, 'moves gradually, no snap')
  for (let i = 0; i < 120; i++) frame()
  assert.ok(Math.abs(rig.yaw - 1.2) < 0.01, `yaw ${rig.yaw}`)
  assert.ok(Math.abs(rig.pitch - config.thirdPerson.startPitch) < 0.01)
  assert.equal(rig.targetDistance, config.thirdPerson.distance)
  assert.equal(rig.resetting, false)
})

test('manual rotation during a reset cancels it', () => {
  const { rig, held, pressed, frame } = setup()
  rig.yaw = 2
  pressed.add('cameraReset')
  frame()
  held.add('cameraRight')
  frame()
  assert.equal(rig.resetting, false)
})

test('camera collision: a wall behind the player pulls the camera in front of it', async () => {
  const { CollisionWorld } = await import('../src/physics/CollisionWorld.js')
  const { Box3 } = await import('three')
  const collision = new CollisionWorld()
  collision.addBox(new Box3(new Vector3(-5, 0, 2), new Vector3(5, 4, 3))) // wall 2 m behind the player
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 500)
  const target = new Object3D()
  const input = { mouseDelta: { x: 0, y: 0 }, wheelDelta: 0, isActionDown: () => false, wasActionPressed: () => false }
  const rig = new ThirdPersonCamera({ camera, input, target, config: { ...config.thirdPerson }, inputConfig: { ...config.input }, collision })
  for (let i = 0; i < 10; i++) rig.update(1 / 60)
  assert.ok(camera.position.z < 2, `camera z ${camera.position.z.toFixed(3)} must be in front of the wall face (z = 2)`)
  assert.ok(rig.collisionDistance < config.thirdPerson.distance)
  // Remove the wall: the camera eases back out (not instantly) to the full distance.
  collision.removeByTag('solid')
  rig.update(1 / 60)
  assert.ok(rig.collisionDistance < config.thirdPerson.distance - 0.1, 'eases out')
  for (let i = 0; i < 180; i++) rig.update(1 / 60)
  assert.ok(Math.abs(rig.collisionDistance - config.thirdPerson.distance) < 1e-6)
})

test('camera collision: a thin overhead plate the head ray clears but that hides the body still pulls the camera in (11G.10)', async () => {
  const { CollisionWorld } = await import('../src/physics/CollisionWorld.js')
  const { Box3 } = await import('three')
  // The IAM plate case: bottom 2 m, top 2.8 m, 4.5 m behind the player. At the standard view (pitch 0.32) the
  // ray from the pivot (1.45 m) passes ~0.1 m over its top edge, the one from the waist hits it.
  const plate = () => { const w = new CollisionWorld(); w.addBox(new Box3(new Vector3(-1.5, 2, 4.45), new Vector3(1.5, 2.8, 4.6))); return w }
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 500)
  const input = { mouseDelta: { x: 0, y: 0 }, wheelDelta: 0, isActionDown: () => false, wasActionPressed: () => false }
  const headOnly = new ThirdPersonCamera({ camera, input, target: new Object3D(), config: { ...config.thirdPerson, bodyProbeDrop: 0 }, inputConfig: { ...config.input }, collision: plate() })
  headOnly.update(1 / 60)
  assert.equal(headOnly.collisionDistance, config.thirdPerson.distance, 'the head ray alone misses the plate (the old behaviour)')
  const rig = new ThirdPersonCamera({ camera, input, target: new Object3D(), config: { ...config.thirdPerson }, inputConfig: { ...config.input }, collision: plate() })
  for (let i = 0; i < 10; i++) rig.update(1 / 60)
  assert.ok(camera.position.z < 4.45, `camera z ${camera.position.z.toFixed(2)} is in front of the plate, so it can't hide the player`)
})

test('camera collision ignores invisible walls (blocksCamera: false)', async () => {
  const { CollisionWorld } = await import('../src/physics/CollisionWorld.js')
  const { Box3 } = await import('three')
  const collision = new CollisionWorld()
  collision.addBox(new Box3(new Vector3(-5, 0, 2), new Vector3(5, 4, 3)), { blocksCamera: false })
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 500)
  const input = { mouseDelta: { x: 0, y: 0 }, wheelDelta: 0, isActionDown: () => false, wasActionPressed: () => false }
  const rig = new ThirdPersonCamera({ camera, input, target: new Object3D(), config: { ...config.thirdPerson }, inputConfig: { ...config.input }, collision })
  rig.update(1 / 60)
  assert.equal(rig.collisionDistance, config.thirdPerson.distance)
})

test('inspect focus swings the camera to look toward the object, then restores the zoom', () => {
  const { rig, frame, camera } = setup()
  rig.targetDistance = 7
  for (let i = 0; i < 10; i++) frame()
  // Object 4 m east of the player: the camera should end up looking roughly toward +X.
  rig.focusOn({ x: 4, y: 1.2, z: 0 })
  assert.equal(rig.targetDistance, config.thirdPerson.focusDistance)
  for (let i = 0; i < 180; i++) frame()
  const look = camera.getWorldDirection(new Vector3())
  assert.ok(look.x > 0.7, `camera looks east (x = ${look.x.toFixed(2)})`)
  assert.ok(rig.pivot.x > 1.5, 'pivot moved toward the object to frame both')
  rig.focusOn(null)
  assert.equal(rig.focus, null)
  assert.equal(rig.targetDistance, 7, 'previous zoom restored')
  for (let i = 0; i < 240; i++) frame()
  assert.ok(Math.abs(rig.pivot.x) < 0.05, 'pivot back on the player')
})

// ---- Phase 11D: keyboard zoom and tilt, views, limits, collision lift ----

test('Z / X zoom continuously while held, exponentially (same feel near and far), within the limits', () => {
  const { rig, frame, held } = setup()
  const lim = config.thirdPerson
  const before = rig.targetDistance
  held.add('zoomIn')
  for (let i = 0; i < 30; i++) frame() // 0.5 s
  const ratio = before / rig.targetDistance
  assert.ok(Math.abs(ratio - Math.exp(lim.keyZoomRate * 0.5)) < 1e-6, `zoomed by ×${ratio.toFixed(3)}`)
  for (let i = 0; i < 300; i++) frame()
  assert.equal(rig.targetDistance, lim.minDistance)
  held.clear()
  held.add('zoomOut')
  for (let i = 0; i < 600; i++) frame()
  assert.equal(rig.targetDistance, lim.maxDistance)
})

test('holding a zoom or tilt key against its limit reports it once per press', () => {
  const { rig, frame, held } = setup()
  const seen = []
  rig.onLimit = (kind) => seen.push(kind)
  held.add('zoomIn')
  for (let i = 0; i < 400; i++) frame()
  held.clear(); frame()
  held.add('zoomIn'); for (let i = 0; i < 10; i++) frame()
  held.clear(); held.add('tiltUp')
  for (let i = 0; i < 400; i++) frame()
  assert.deepEqual(seen, ['zoomIn', 'zoomIn', 'tiltUp'])
})

test('T tilts the view up (camera lower), G down, eased and clamped', () => {
  const { rig, frame, held } = setup()
  const p0 = rig.pitch
  held.add('tiltUp')
  frame()
  const firstStep = p0 - rig.pitch
  for (let i = 0; i < 20; i++) frame()
  assert.ok(rig.pitch < p0 && firstStep < (p0 - rig.pitch) / 10, 'eases in')
  for (let i = 0; i < 400; i++) frame()
  assert.equal(rig.pitch, config.thirdPerson.minPitch)
  held.clear(); held.add('tiltDown')
  for (let i = 0; i < 600; i++) frame()
  assert.equal(rig.pitch, config.thirdPerson.maxPitch)
})

test('setView eases to a distance and pitch; tilting takes over; C returns to the chosen view', () => {
  const { rig, frame, held, pressed } = setup()
  rig.setView(config.thirdPerson.presets.wide)
  frame()
  assert.ok(rig.pitch < config.thirdPerson.presets.wide.pitch, 'eases, not instant')
  for (let i = 0; i < 240; i++) frame()
  assert.ok(Math.abs(rig.pitch - config.thirdPerson.presets.wide.pitch) < 1e-3)
  assert.ok(Math.abs(rig.distance - config.thirdPerson.presets.wide.distance) < 1e-2)
  rig.setView(config.thirdPerson.presets.close)
  held.add('tiltDown'); frame(); held.clear()
  assert.equal(rig.pitchGoal, null, 'manual tilt cancels the transition')
  rig.defaultView = { ...config.thirdPerson.presets.close }
  pressed.add('cameraReset')
  for (let i = 0; i < 300; i++) frame()
  assert.ok(Math.abs(rig.targetDistance - config.thirdPerson.presets.close.distance) < 1e-9)
  assert.ok(Math.abs(rig.pitch - config.thirdPerson.presets.close.pitch) < 1e-2)
})

test('collision lift: a low wall behind the player raises the camera over it instead of pulling it into the player', async () => {
  const { CollisionWorld } = await import('../src/physics/CollisionWorld.js')
  const { Box3 } = await import('three')
  const collision = new CollisionWorld()
  collision.addBox(new Box3(new Vector3(-6, 0, 1.2), new Vector3(6, 1.9, 1.6))) // waist-high wall 1.2 m behind
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 500)
  const target = new Object3D()
  const input = { mouseDelta: { x: 0, y: 0 }, wheelDelta: 0, isActionDown: () => false, wasActionPressed: () => false }
  const rig = new ThirdPersonCamera({ camera, input, target, config: { ...config.thirdPerson }, inputConfig: { ...config.input }, collision })
  for (let i = 0; i < 120; i++) rig.update(1 / 60)
  assert.ok(rig.lift > 0.1, `lift ${rig.lift.toFixed(2)}`)
  assert.ok(rig.collisionDistance > config.thirdPerson.distance * 0.6, `kept ${rig.collisionDistance.toFixed(2)} m`)
  assert.ok(camera.position.y > 1.9, 'the camera is above the wall')
})

test('at every zoom distance the camera stays outside every solid box (enclosed courtyard sweep)', async () => {
  const { CollisionWorld } = await import('../src/physics/CollisionWorld.js')
  const { Box3 } = await import('three')
  const collision = new CollisionWorld()
  const boxes = [
    new Box3(new Vector3(-8, 0, 3), new Vector3(8, 6, 4)), new Box3(new Vector3(-8, 0, -4), new Vector3(8, 6, -3)),
    new Box3(new Vector3(3, 0, -4), new Vector3(4, 6, 4)), new Box3(new Vector3(-4, 0, -4), new Vector3(-3, 6, 4)),
    new Box3(new Vector3(-8, 7, -8), new Vector3(8, 8, 8)) // a roof too
  ]
  boxes.forEach((b) => collision.addBox(b))
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 500)
  const target = new Object3D()
  const input = { mouseDelta: { x: 0, y: 0 }, wheelDelta: 0, isActionDown: () => false, wasActionPressed: () => false }
  const rig = new ThirdPersonCamera({ camera, input, target, config: { ...config.thirdPerson }, inputConfig: { ...config.input }, collision })
  for (let d = config.thirdPerson.minDistance; d <= config.thirdPerson.maxDistance; d += 0.7) {
    for (const yaw of [0, 1, 2.2, 3.1, -1.4]) {
      rig.targetDistance = d
      rig.yaw = yaw
      for (let i = 0; i < 40; i++) rig.update(1 / 60)
      for (const b of boxes) assert.ok(!b.containsPoint(camera.position), `inside a box at d=${d.toFixed(1)} yaw=${yaw}`)
      assert.ok(camera.position.y >= config.thirdPerson.minHeight - 1e-9)
    }
  }
})

test('reduced camera motion: view changes and the C swing finish in ~0.1 s instead of gliding', () => {
  const glide = (reduced) => {
    const { rig, frame, pressed } = setup()
    rig.reducedMotion = reduced
    const frames = (n) => { for (let i = 0; i < n; i++) frame() } // frame(dx) is mouse input here
    rig.setView(config.thirdPerson.presets.wide)
    frames(6) // 0.1 s
    const viewDone = Math.abs(rig.pitch - config.thirdPerson.presets.wide.pitch)
    rig.yaw = 2
    pressed.add('cameraReset')
    frames(6)
    return { viewDone, yawLeft: Math.abs(rig.yaw) }
  }
  const normal = glide(false)
  const reduced = glide(true)
  assert.ok(reduced.viewDone < 0.02 && normal.viewDone > 0.05, JSON.stringify({ normal, reduced }))
  assert.ok(reduced.yawLeft < 0.2 && normal.yawLeft > 0.6, JSON.stringify({ normal, reduced }))
})

test('spawn ease-in (13.4): starts wider and higher, glides into the chosen view in about a second', () => {
  const { rig, frame } = setup()
  rig.snap()
  const view = { distance: rig.targetDistance, pitch: rig.pitch }
  rig.introGlide(config.thirdPerson.spawnIntro)
  assert.ok(rig.distance > view.distance * 1.5 && rig.pitch > view.pitch, 'starts wider and higher')
  for (let i = 0; i < 30; i++) frame()
  assert.ok(rig.distance > view.distance + 0.3, 'still gliding after 0.5 s (not a cut)')
  for (let i = 0; i < 90; i++) frame()
  assert.ok(Math.abs(rig.distance - view.distance) < 0.15 && Math.abs(rig.pitch - view.pitch) < 0.02, 'arrived after 2 s')
  for (let i = 0; i < 120; i++) frame()
  assert.equal(rig._introSharpness, null, 'the glide ends; normal zoom damping again')
})

test('spawn ease-in: none with reduced motion; manual zoom takes over at once', () => {
  const calm = setup()
  calm.rig.reducedMotion = true
  calm.rig.snap()
  const d = calm.rig.distance
  calm.rig.introGlide(config.thirdPerson.spawnIntro)
  assert.equal(calm.rig.distance, d)
  const { rig, frame, held } = setup()
  rig.snap()
  rig.introGlide(config.thirdPerson.spawnIntro)
  held.add('zoomIn'); frame(); held.delete('zoomIn')
  assert.equal(rig._introSharpness, null)
})
