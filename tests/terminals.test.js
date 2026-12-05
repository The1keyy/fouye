import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { TERMINALS, TERMINAL_COUNT } from '../src/content/terminals.js'
import { World } from '../src/world/World.js'
import { CollisionWorld } from '../src/physics/CollisionWorld.js'
import { createTerminalInteractables } from '../src/interaction/worldInteractables.js'
import { pickTarget } from '../src/interaction/targeting.js'
import { config } from '../src/config.js'

const world = new World({ scene: new Scene(), collision: new CollisionWorld(), config })
const sentences = (text) => text.split(/(?<=[.!?])\s+(?=[A-Z"(])/).filter(Boolean)

test('every terminal placed in the world has content, and every content entry is placed', () => {
  const placed = world.anchors.terminals.map((t) => t.id).sort()
  assert.deepEqual(placed, Object.keys(TERMINALS).sort())
  assert.equal(TERMINAL_COUNT, 16)
})

test('explanations are 2–4 sentences, with a summary and a "see it in the world" hint', () => {
  for (const [id, t] of Object.entries(TERMINALS)) {
    const n = sentences(t.body).length
    assert.ok(n >= 2 && n <= 4, `${id}: ${n} sentences`)
    assert.ok(t.title && t.summary && t.seeIt, `${id}: missing fields`)
  }
})

test('content is vendor-neutral (no cloud provider names)', () => {
  const text = JSON.stringify(TERMINALS)
  assert.doesNotMatch(text, /\b(AWS|Amazon|Azure|Microsoft|GCP|Google|S3|EC2|Lambda|Cloudflare|Oracle)\b/)
})

test('glossary terms are unique and defined', () => {
  const terms = Object.values(TERMINALS).flatMap((t) => t.terms)
  assert.ok(terms.length >= 20)
  assert.equal(new Set(terms.map((t) => t.term.toLowerCase())).size, terms.length, 'duplicate term')
  for (const t of terms) assert.ok(t.definition.length > 10, t.term)
})

test('every terminal can be used: the spot in front of its screen is free and targets it', () => {
  const interactables = createTerminalInteractables(world.anchors.terminals, TERMINALS)
  const colliders = world.collision.colliders
  for (const it of interactables) {
    const spot = { x: it.x + it.front.x * 1.3, z: it.z + it.front.z * 1.3 }
    const blocked = colliders.some((c) => spot.x > c.min.x - 0.3 && spot.x < c.max.x + 0.3 && spot.z > c.min.z - 0.3 && spot.z < c.max.z + 0.3 && c.min.y < 1.5)
    assert.ok(!blocked, `${it.id}: standing spot ${spot.x.toFixed(1)}, ${spot.z.toFixed(1)} is inside a collider`)
    const facing = { x: -it.front.x, z: -it.front.z }
    assert.equal(pickTarget(interactables, spot, facing, null, config.interaction), it, `${it.id} not targeted from its spot`)
  }
})

test('glossary covers the core concepts of the course (Phase 13.5)', () => {
  const terms = Object.values(TERMINALS).flatMap((t) => t.terms.map((x) => x.term.toLowerCase()))
  const required = ['cloud computing', 'internet gateway', 'load balancer', 'web server', 'database', 'public subnet', 'private subnet',
    'network traffic', 'firewall', 'authentication', 'authorization', 'iam', 'least privilege', 'explicit deny', 'implicit deny',
    'high availability', 'redundancy', 'blast radius']
  for (const r of required) assert.ok(terms.some((t) => t === r || t.startsWith(r + ' ')), `missing: ${r}`)
})

test('credits match the real dependencies (Phase 13.5)', async () => {
  const { CREDITS } = await import('../src/content/credits.js')
  const { readFileSync } = await import('node:fs')
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
  const text = CREDITS.map(([, t]) => t).join(' ')
  for (const dep of [...Object.keys(pkg.dependencies), ...Object.keys(pkg.devDependencies)]) assert.match(text, new RegExp(`\\b${dep}\\b`, 'i'), dep)
  assert.match(text, /r\d+/, 'three revision named')
  assert.ok(pkg.dependencies.three.includes(text.match(/r(\d+)/)[1]), 'three revision matches package.json')
})
