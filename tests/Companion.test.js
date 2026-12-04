import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Quaternion, Vector3 } from 'three'
import { DogModel } from '../src/companion/DogModel.js'
import { DogAnimator } from '../src/companion/DogAnimator.js'
import { DogController } from '../src/companion/DogController.js'
import { CollisionWorld } from '../src/physics/CollisionWorld.js'
import { config } from '../src/config.js'

const cfg = config.companion
/** A fake player: position/orientation/speed like PlayerController. */
const makePlayer = (x = 0, z = 0) => ({ position: new Vector3(x, 0, z), orientation: new Quaternion(), speed: 0, velocity: new Vector3() })

function run (dog, player, seconds, hz = 60, move = null) {
  for (let i = 0; i < Math.round(seconds * hz); i++) {
    if (move) { player.position.addScaledVector(move, 1 / hz); player.speed = move.length(); player.velocity.copy(move) } else { player.speed = 0; player.velocity.set(0, 0, 0) }
    dog.update(1 / hz)
  }
}

test('dog model: paws on the ground, faces −Z, ~0.5 m at the shoulder, within budget', () => {
  const m = new DogModel({ config: cfg })
  m.root.updateMatrixWorld(true)
  const box = new Box3().setFromObject(m.root)
  assert.ok(Math.abs(box.min.y) < 1e-6, `paws at ${box.min.y}`)
  assert.ok(box.max.y > 0.6 && box.max.y < 0.85, `ear tips at ${box.max.y.toFixed(3)} m`)
  const head = m.bones.head.getWorldPosition(new Vector3())
  const tail = m.bones.tail.getWorldPosition(new Vector3())
  assert.ok(head.z < tail.z - 0.4, 'head toward −Z, tail toward +Z')
  assert.ok(m.triangleCount < 7000, `triangles ${m.triangleCount}`) // sculpted body + 24-link metal collar
  assert.ok(m.meshes.length <= 14, `meshes ${m.meshes.length}`)
  for (const name of ['legFL', 'legFR', 'legBL', 'legBR', 'tail', 'earL', 'earR', 'tongue', 'neck', 'head']) assert.ok(m.bones[name], name)
  m.dispose()
})

test('starts in its follow slot: behind the player and to the side', () => {
  const player = makePlayer()
  const dog = new DogController({ target: player, config: cfg })
  // Player faces −Z, so "behind" is +Z, and the default side is +X (right).
  assert.ok(dog.position.z > 1, `z ${dog.position.z}`)
  assert.ok(dog.position.x > 0.5, `x ${dog.position.x}`)
})

test('follows a walking player and settles near its slot when they stop', () => {
  const player = makePlayer()
  const dog = new DogController({ target: player, config: cfg })
  run(dog, player, 4, 60, new Vector3(0, 0, -3.2)) // walk 12.8 m forward
  const following = Math.hypot(dog.position.x - player.position.x, dog.position.z - player.position.z)
  assert.ok(following < 3.5, `fell behind: ${following.toFixed(2)} m`)
  run(dog, player, 3)
  const settled = Math.hypot(dog.position.x - player.position.x, dog.position.z - player.position.z)
  assert.ok(settled > cfg.personalSpace - 0.05 && settled < 2.3, `settled at ${settled.toFixed(2)} m`)
  assert.ok(dog.speed < 0.05, 'comes to rest (no jitter)')
})

test('keeps up with a sprinting player', () => {
  const player = makePlayer()
  const dog = new DogController({ target: player, config: cfg })
  run(dog, player, 5, 60, new Vector3(0, 0, -6.2))
  const gap = Math.hypot(dog.position.x - player.position.x, dog.position.z - player.position.z)
  assert.ok(gap < 5, `gap ${gap.toFixed(2)} m`)
})

test('never crowds the player (personal space)', () => {
  const player = makePlayer()
  const dog = new DogController({ target: player, config: cfg })
  dog.position.set(0.2, 0, 0.1) // dropped right next to the player
  let minGap = Infinity
  run(dog, player, 0.6)
  for (let i = 0; i < 120; i++) {
    dog.update(1 / 60)
    minGap = Math.min(minGap, Math.hypot(dog.position.x, dog.position.z))
  }
  assert.ok(minGap > cfg.personalSpace * 0.7, `min gap ${minGap.toFixed(2)}`)
})

test('sits after the player stays still, stands up when they move', () => {
  const player = makePlayer()
  const dog = new DogController({ target: player, config: cfg })
  run(dog, player, cfg.sitAfter + 0.5)
  assert.equal(dog.sitting, true)
  run(dog, player, 0.2, 60, new Vector3(0, 0, -3))
  assert.equal(dog.sitting, false)
})

test('turns to look at the player when idle', () => {
  const player = makePlayer()
  const dog = new DogController({ target: player, config: cfg })
  run(dog, player, 4)
  assert.ok(Math.abs(dog.lookYaw) < 0.1, `still looking away by ${dog.lookYaw.toFixed(2)} rad`)
})

test('catches up instantly when left far behind (e.g. after a teleport)', () => {
  const player = makePlayer()
  const dog = new DogController({ target: player, config: cfg })
  player.position.set(50, 0, 50)
  dog.update(1 / 60)
  const gap = Math.hypot(dog.position.x - 50, dog.position.z - 50)
  assert.ok(gap < 2.5, `gap ${gap.toFixed(2)}`)
})

test('walls block the dog; if it stays stuck it recovers by reappearing near the player', () => {
  const collision = new CollisionWorld()
  collision.addBox(new Box3(new Vector3(-10, 0, -3), new Vector3(10, 2, -2))) // wall across the path
  const player = makePlayer(0, 0)
  const dog = new DogController({ target: player, config: cfg, collision })
  player.position.set(0, 0, -6) // player is beyond the wall
  run(dog, player, cfg.stuckTimeout * 0.9)
  assert.ok(dog.position.z > -2 + cfg.radius - 1e-6, `walked through the wall: z ${dog.position.z}`)
  assert.equal(dog.recoveries, 0)
  run(dog, player, 1.5)
  assert.ok(dog.recoveries >= 1, 'stuck recovery fired')
  assert.ok(dog.position.z < -3, `ended up on the player's side (z ${dog.position.z.toFixed(2)})`)
})

test('no false recoveries while following normally', () => {
  const player = makePlayer()
  const dog = new DogController({ target: player, config: cfg })
  run(dog, player, 4, 60, new Vector3(0, 0, -6.2))
  run(dog, player, 3)
  assert.equal(dog.recoveries, 0)
})

test('animator: trot moves diagonal legs together, tail wags, sitting lowers the hips', () => {
  const m = new DogModel({ config: cfg })
  const a = new DogAnimator({ model: m, config: cfg })
  for (let i = 0; i < 40; i++) a.update(1 / 60, { speed: 3, sitting: false, lookYaw: 0 })
  const b = m.bones
  assert.ok(Math.sign(b.legFL.rotation.x) === Math.sign(b.legBR.rotation.x) || Math.abs(b.legFL.rotation.x) < 1e-3, 'FL with BR')
  assert.ok(Math.sign(b.legFL.rotation.x) !== Math.sign(b.legFR.rotation.x) || Math.abs(b.legFL.rotation.x) < 1e-3, 'FL opposite FR')
  const tail1 = b.tail.rotation.y
  a.update(0.05, { speed: 3, sitting: false, lookYaw: 0 })
  assert.notEqual(b.tail.rotation.y, tail1, 'tail wags')
  const standingY = b.body.position.y
  for (let i = 0; i < 120; i++) a.update(1 / 60, { speed: 0, sitting: true, lookYaw: 0 })
  assert.ok(b.body.position.y < standingY - 0.05, 'hips lowered')
  assert.ok(b.body.rotation.x > 0.3, 'chest up')
  m.dispose()
})

test('steps out of the way when the player walks toward it (never blocks the player)', () => {
  const player = makePlayer()
  const dog = new DogController({ target: player, config: cfg })
  dog.position.set(0.1, 0, -2.2) // standing right in the player's path
  const bodies = config.player.radius + cfg.radius // closer than this, the two would overlap
  let minGap = Infinity
  for (let i = 0; i < 90; i++) {
    player.velocity.set(0, 0, -3.2)
    player.position.z -= 3.2 / 60
    player.speed = 3.2
    dog.update(1 / 60)
    const ahead = -(dog.position.z - player.position.z)
    if (ahead > -0.2) minGap = Math.min(minGap, Math.hypot(dog.position.x - player.position.x, dog.position.z - player.position.z))
  }
  assert.ok(minGap > bodies, `dog got in the way: closest ${minGap.toFixed(2)} m (bodies need ${bodies.toFixed(2)} m)`)
})

test('animator: gallop at run speed moves the front legs together, trot moves diagonals together', () => {
  const m = new DogModel({ config: cfg })
  const a = new DogAnimator({ model: m, config: cfg })
  for (let i = 0; i < 180; i++) a.update(1 / 60, { speed: 6.5, sitting: false, lookYaw: 0 })
  assert.ok(a.runWeight > 0.95, `run weight ${a.runWeight}`)
  const b = m.bones
  let sameFront = 0
  let samples = 0
  for (let i = 0; i < 60; i++) {
    a.update(1 / 60, { speed: 6.5, sitting: false, lookYaw: 0 })
    if (Math.abs(b.legFL.rotation.x - b.legFR.rotation.x) < 0.5) sameFront++ // trot pairs differ by up to 2·swing ≈ 1.7
    samples++
  }
  assert.ok(sameFront / samples > 0.95, 'gallop: front legs together')
  m.dispose()
})

test('rejoins the player when it falls far behind and stops closing the gap (Phase 11G.4)', () => {
  const collision = new CollisionWorld()
  collision.addBox(new Box3(new Vector3(-30, 0, -3), new Vector3(30, 2, -2))) // long wall between dog and player
  const walkAway = (config) => {
    const player = makePlayer(0, 0)
    const dog = new DogController({ target: player, config, collision })
    run(dog, player, 0.5, 60, new Vector3(3.2, 0, 0)) // get the dog sliding along its side of the wall
    player.position.z = -9 // the player is now beyond the wall, still walking parallel to it
    run(dog, player, cfg.stuckTimeout * 3, 60, new Vector3(3.2, 0, 0))
    return { player, dog }
  }
  // Without the lag check the sliding dog never counts as stuck (it is moving) and trails ~10 m behind.
  assert.equal(walkAway({ ...cfg, lagDistance: Infinity }).dog.recoveries, 0)
  const { player, dog } = walkAway(cfg)
  assert.ok(dog.recoveries >= 1, 'catch-up fired')
  const d = Math.hypot(dog.position.x - player.position.x, dog.position.z - player.position.z)
  assert.ok(d < cfg.lagDistance, `back near the player (${d.toFixed(1)} m)`)
})

test('animator: celebrate (10.7) spins once with hops and ends facing forward; reduced motion skips the spin', () => {
  const m = new DogModel({ config: cfg })
  const a = new DogAnimator({ model: m, config: cfg })
  const idle = { speed: 0, sitting: false, lookYaw: 0 }
  for (let i = 0; i < 30; i++) a.update(1 / 60, idle)
  const b = m.bones
  const restY = b.body.position.y
  a.celebrate()
  let maxSpin = 0
  let maxHop = 0
  for (let i = 0; i < Math.ceil(cfg.anim.celebrateTime * 60) + 5; i++) {
    a.update(1 / 60, idle)
    maxSpin = Math.max(maxSpin, b.body.rotation.y)
    maxHop = Math.max(maxHop, b.body.position.y - restY)
  }
  assert.ok(maxSpin > 6, `one full turn (${maxSpin.toFixed(2)} rad)`)
  assert.ok(maxHop > 0.1, `hops (${maxHop.toFixed(3)} m)`)
  assert.equal(b.body.rotation.y, 0, 'faces forward again')
  a.celebrate(false)
  let spun = 0
  for (let i = 0; i < 100; i++) { a.update(1 / 60, idle); spun = Math.max(spun, Math.abs(b.body.rotation.y)) }
  assert.equal(spun, 0, 'reduced motion: no spin')
  m.dispose()
})
