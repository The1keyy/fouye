import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AccessRoutine } from '../src/simulation/iam/accessRoutine.js'
import { mulberry32 } from '../src/simulation/network/trafficGen.js'

const DOORS = { vault0: { x: -8 }, vault1: { x: 0 }, vault2: { x: 8 } }
const HOMES = { dev: { x: -4, z: -33 }, intern: { x: -11, z: -33 } }
function setup () {
  const attempts = []
  const r = new AccessRoutine({
    principals: [{ id: 'dev', jobs: [['db:Read', 'vault1'], ['storage:Write', 'vault0']] }, { id: 'intern', jobs: [['storage:Read', 'vault0']] }],
    doors: DOORS,
    homes: HOMES,
    onAttempt: (id, action, door) => { attempts.push({ id, action, door, at: { ...pos(id) } }); return { allowed: id === 'dev' } },
    random: mulberry32(1)
  })
  const pos = (id) => { const a = r.avatar(id); return { x: +a.x.toFixed(2), z: +a.z.toFixed(2) } }
  const run = (s) => { for (let t = 0; t < s; t += 1 / 30) r.update(1 / 30) }
  return { r, attempts, run, pos }
}

test('avatars walk to the door their job needs, try it there, and walk back home', () => {
  const { r, attempts, run, pos } = setup()
  run(50) // a round trip is ~15 m each way at 1.6 m/s, plus waiting
  const dev = attempts.filter((a) => a.id === 'dev')
  assert.ok(dev.length >= 2, `dev attempts ${dev.length}`)
  assert.deepEqual(dev.slice(0, 2).map((a) => [a.action, a.door]), [['db:Read', 'vault1'], ['storage:Write', 'vault0']], 'jobs in order')
  assert.deepEqual(dev[0].at, { x: 0, z: -47.4 }, 'attempt happens standing at the door')
  assert.ok(attempts.some((a) => a.id === 'intern' && a.door === 'vault0'))
  run(0.01)
  r.ambient = false
  run(40)
  assert.deepEqual(pos('dev'), HOMES.dev, 'back home once there is nothing to do')
})

test('an access test jumps the queue and is tried promptly', () => {
  const { r, attempts, run } = setup()
  r.ambient = false
  run(1)
  assert.equal(r.request('intern', 'db:Read', 'vault1'), true)
  assert.equal(r.request('nobody', 'db:Read', 'vault1'), false)
  assert.equal(r.request('intern', 'db:Read', 'vault9'), false)
  run(15)
  assert.deepEqual(attempts.map((a) => [a.id, a.action, a.door]), [['intern', 'db:Read', 'vault1']])
  assert.equal(r.avatar('intern').lastResult.allowed, false)
})

test('walking speed is constant and the avatar faces where it goes', () => {
  const { r, run } = setup()
  r.ambient = false
  r.request('dev', 'db:Read', 'vault1')
  run(0.5)
  const a = r.avatar('dev')
  const x0 = a.x; const z0 = a.z
  run(1)
  const moved = Math.hypot(a.x - x0, a.z - z0)
  assert.ok(Math.abs(moved - 1.6) < 0.06, `moved ${moved.toFixed(2)} m in 1 s`)
  assert.ok(a.moving)
  assert.ok(Math.cos(a.heading) < 0, 'heading toward −Z (the vault)')
})

test('a tour (Phase 10) tries every door in order, door to door, then goes home; resetAvatars clears it', () => {
  const { r, attempts, run, pos } = setup()
  r.ambient = false
  assert.equal(r.tour('intern', [['storage:Read', 'vault0'], ['db:Read', 'vault1'], ['logs:Read', 'vault2']]), true)
  assert.equal(r.tour('intern', [['x', 'nowhere']]), false, 'unknown doors are refused')
  assert.equal(r.busy, true)
  run(60)
  const tour = attempts.filter((a) => a.id === 'intern')
  assert.deepEqual(tour.map((a) => a.door), ['vault0', 'vault1', 'vault2'], 'every door, in order')
  assert.ok(tour.every((a) => a.at.z === tour[0].at.z), 'each attempt happens at the door line (no trip home in between)')
  assert.equal(r.busy, false)
  assert.deepEqual(pos('intern'), HOMES.intern, 'home after the tour')
  r.tour('dev', [['db:Read', 'vault1']])
  run(1)
  r.resetAvatars()
  assert.equal(r.busy, false)
  assert.deepEqual(pos('dev'), HOMES.dev)
})
