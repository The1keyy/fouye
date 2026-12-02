import { test } from 'node:test'
import assert from 'node:assert/strict'
import { layoutLabels } from '../src/ui/labelLayout.js'
import { nearMiss } from '../src/interaction/targeting.js'
import { Interactable } from '../src/interaction/Interactable.js'

const overlaps = (a, b) => a.visible && b.visible && Math.abs(a.x - b.x) < 100 && Math.abs(a.y - b.y) < 20

test('labels never overlap: lower-priority labels stack upward, then hide', () => {
  const items = [0, 1, 2, 3].map((i) => ({ id: `l${i}`, x: 400 + i * 10, y: 300, w: 100, h: 20, priority: 10 - i }))
  const out = layoutLabels(items, { maxShifts: 2 })
  assert.deepEqual([...out.values()].map((p) => p.visible), [true, true, true, false], 'three fit (one + two stacked), the farthest is hidden')
  assert.equal(out.get('l0').y, 300, 'the nearest stays at its anchor')
  assert.ok(out.get('l1').y < out.get('l0').y - 20, 'the next stacks above')
  const vis = [...out.values()].filter((p) => p.visible)
  for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) assert.ok(!overlaps(vis[i], vis[j]))
})

test('labels that do not touch keep their anchors', () => {
  const out = layoutLabels([{ id: 'a', x: 100, y: 100, w: 80, h: 20, priority: 1 }, { id: 'b', x: 400, y: 100, w: 80, h: 20, priority: 2 }])
  assert.deepEqual([out.get('a').y, out.get('b').y], [100, 100])
})

const NORTH = { x: 0, z: -1 }
const OPTS = { range: 1.6, minFacingDot: 0.3 }
const screen = () => new Interactable({ id: 's', kind: 'terminal', name: 'Terminal', x: 0, z: -1.2, footprint: 0.4, front: { x: 0, z: 1 }, verbs: { interact: 'Read' } })

test('near-miss hint: turn toward it / stand in front / get closer', () => {
  const t = screen()
  assert.equal(nearMiss([t], { x: 0, z: 0 }, { x: 0, z: 1 }, OPTS).reason, 'face', 'in range but behind the player')
  assert.equal(nearMiss([t], { x: 0, z: -2.4 }, { x: 0, z: 1 }, OPTS).reason, 'front', 'facing it from behind the screen')
  assert.equal(nearMiss([t], { x: 0, z: 1.5 }, NORTH, OPTS).reason, 'closer', 'facing it but 2.3 m from its edge')
  assert.equal(nearMiss([t], { x: 0, z: 0 }, NORTH, OPTS), null, 'targetable: no hint')
  assert.equal(nearMiss([t], { x: 0, z: 6 }, NORTH, OPTS), null, 'far away: no hint')
})

test('labels avoid HUD panels (obstacles): stacked above or hidden, never underneath', () => {
  const panel = { left: 900, top: 60, right: 1260, bottom: 330 }
  const out = layoutLabels([{ id: 'under', x: 1000, y: 200, w: 120, h: 30, priority: 1 }, { id: 'free', x: 300, y: 200, w: 120, h: 30, priority: 2 }], { obstacles: [panel] })
  const u = out.get('under')
  assert.ok(!u.visible || u.y <= panel.top - 4, 'not under the panel')
  assert.deepEqual([out.get('free').y, out.get('free').visible], [200, true])
})
