import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Interactable } from '../src/interaction/Interactable.js'
import { pickTarget, targetScore } from '../src/interaction/targeting.js'
import { createTerminalInteractables } from '../src/interaction/worldInteractables.js'

const OPTS = { range: 1.6, minFacingDot: 0.3, centerWeight: 0.6, stickiness: 0.35 }
const NORTH = { x: 0, z: -1 } // player facing −Z
const make = (id, x, z, extra = {}) => new Interactable({ id, kind: 'terminal', name: id, x, z, footprint: 0.4, verbs: { interact: 'Read' }, ...extra })

test('in range and in front → targeted; out of range → not', () => {
  const near = make('near', 0, -1.5) // 1.1 m from its edge
  const far = make('far', 0, -2.5) // 2.1 m from its edge > 1.6
  assert.equal(pickTarget([near], { x: 0, z: 0 }, NORTH, null, OPTS), near)
  assert.equal(pickTarget([far], { x: 0, z: 0 }, NORTH, null, OPTS), null)
})

test('the facing test uses the dot product: behind or beside (> ~72°) is rejected', () => {
  const behind = make('behind', 0, 1.2)
  const side = make('side', 1.2, 0) // 90° to the right: dot = 0
  const diagonal = make('diag', 0.8, -0.8) // 45°: dot ≈ 0.71
  assert.equal(targetScore(behind, { x: 0, z: 0 }, NORTH, OPTS), null)
  assert.equal(targetScore(side, { x: 0, z: 0 }, NORTH, OPTS), null)
  assert.notEqual(targetScore(diagonal, { x: 0, z: 0 }, NORTH, OPTS), null)
})

test('exactly one target: the nearest, centered object wins', () => {
  const a = make('a', 0, -1.2)
  const b = make('b', 0.9, -1.4)
  const c = make('c', -0.5, -1.9)
  assert.equal(pickTarget([b, c, a], { x: 0, z: 0 }, NORTH, null, OPTS), a)
})

test('stickiness keeps the current target when a neighbor is only marginally better (no flicker)', () => {
  const a = make('a', -0.3, -1.3)
  const b = make('b', 0.3, -1.25) // very slightly closer
  assert.equal(pickTarget([a, b], { x: 0, z: 0 }, NORTH, null, OPTS), b)
  assert.equal(pickTarget([a, b], { x: 0, z: 0 }, NORTH, a, OPTS), a, 'current target kept')
  const c = make('c', 0, -0.9) // clearly better
  assert.equal(pickTarget([a, c], { x: 0, z: 0 }, NORTH, a, OPTS), c, 'switches when clearly better')
})

test('a screen is usable only from its front side', () => {
  const screen = make('s', 0, -1.2, { front: { x: 0, z: 1, minDot: 0 } }) // faces +Z, toward the player
  const backwards = make('b', 0, -1.2, { front: { x: 0, z: -1, minDot: 0 } }) // faces away
  assert.equal(pickTarget([screen], { x: 0, z: 0 }, NORTH, null, OPTS), screen)
  assert.equal(pickTarget([backwards], { x: 0, z: 0 }, NORTH, null, OPTS), null)
})

test('prompts list only supported verbs, in E/W/D order, and are cached until the label changes', () => {
  const it = new Interactable({ id: 'lb', kind: 'resource', name: 'LB', x: 0, z: 0, verbs: { interact: 'Power off', resourceInfo: true } })
  const p1 = it.prompts()
  assert.deepEqual(p1.map((p) => p.action), ['interact', 'inspect', 'resourceInfo'])
  assert.equal(it.prompts(), p1, 'same array (no per-frame allocation)')
  const rev = it.revision
  it.setInteractLabel('Power on')
  assert.equal(it.revision, rev + 1)
  assert.equal(it.prompts()[0].text, 'Power on')
  const terminal = make('t', 0, 0)
  assert.deepEqual(terminal.prompts().map((p) => p.action), ['interact', 'inspect'], 'no Info on a terminal')
})

test('terminal interactables come from world anchors with front = screen direction', () => {
  const [t] = createTerminalInteractables([{ id: 'hub-welcome', zone: 'hub', title: 'Welcome', position: { x: 3, z: 8 }, yaw: 0 }])
  assert.equal(t.kind, 'terminal')
  assert.deepEqual([t.front.x, t.front.z], [0, 1])
  assert.equal(t.inspectInfo.subtitle, 'Info terminal · Central Hub')
  // A player standing 1.3 m in front of the screen (at +Z), facing it (−Z), targets it.
  assert.equal(pickTarget([t], { x: 3, z: 9.3 }, NORTH, null, OPTS), t)
})
