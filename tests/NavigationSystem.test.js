import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { World } from '../src/world/World.js'
import { CollisionWorld } from '../src/physics/CollisionWorld.js'
import { EventBus } from '../src/core/EventBus.js'
import { config } from '../src/config.js'
import { DESTINATIONS } from '../src/content/wayfinding.js'
import { NavigationSystem } from '../src/navigation/NavigationSystem.js'

let shared = null
function campus () {
  if (!shared) {
    const collision = new CollisionWorld()
    const world = new World({ scene: new Scene(), collision, config })
    shared = { collision, world }
  }
  return shared
}

function setup ({ assist = 'full', discovered = [] } = {}) {
  const { collision, world } = campus()
  const events = new EventBus()
  const log = []
  for (const name of ['nav:route', 'nav:arrived', 'nav:zone', 'hud:toast']) events.on(name, (e) => log.push([name, e]))
  const player = { position: { x: 0, z: 18 } }
  let level = assist
  const nav = new NavigationSystem({
    events, player, collision, terminals: world.anchors.terminals,
    progress: { isDiscovered: (id) => discovered.includes(id) }, getAssist: () => level
  })
  return { nav, events, player, log, setAssist: (v) => { level = v; events.emit('settings:changed', { key: 'navAssist', value: v }) } }
}
const last = (log, name) => [...log].reverse().find(([n]) => n === name)?.[1]

test('every destination is reachable from the spawn point along clear legs', () => {
  const { nav } = setup()
  for (const d of DESTINATIONS) {
    assert.ok(nav.setDestination(d.id), d.id)
    const r = nav.route
    assert.ok(r.points.length >= 2, d.id)
    for (let i = 1; i < r.points.length - 1; i++) assert.ok(nav.graph.clear(r.points[i - 1], r.points[i]), `${d.id}: leg ${i} blocked`)
    assert.ok(r.length < 140, `${d.id}: ${r.length.toFixed(1)} m`)
  }
})

test('choosing a destination announces a route; arriving ends it with feedback', () => {
  const { nav, player, log } = setup()
  nav.setDestination('loadBalancer')
  const r = last(log, 'nav:route')
  assert.equal(r.id, 'loadBalancer')
  assert.equal(r.source, 'player')
  assert.ok(r.distance > 20)
  player.position.x = -24.4
  player.position.z = 0.3
  nav.update(0.016)
  assert.equal(last(log, 'nav:arrived').id, 'loadBalancer')
  const i = log.findIndex(([n]) => n === 'nav:arrived')
  assert.deepEqual(log[i - 1], ['nav:route', null], 'route cleared just before the arrival event')
  assert.equal(last(log, 'hud:toast').routine, true, 'arrival is a routine confirmation (action bar), not a pop-up')
  assert.equal(nav.destination, null)
})

test('objective guidance: read → nearest unread terminal; network view → nowhere in particular', () => {
  const { nav, events } = setup({ discovered: ['hub-welcome'] })
  events.emit('freeRoam:step', { id: 'read' })
  assert.equal(nav.destination.source, 'objective')
  assert.ok(nav.destination.id.startsWith('terminal:'))
  assert.notEqual(nav.destination.id, 'terminal:hub-welcome', 'already read: skipped')
  events.emit('freeRoam:step', { id: 'network' })
  assert.equal(nav.destination, null, 'A works anywhere: no destination')
  events.emit('freeRoam:step', { id: 'reroute' })
  assert.equal(nav.destination.id, 'webServers')
})

test('objective guidance re-picks the nearest terminal as the player wanders off (11G.4)', () => {
  const { nav, events, player } = setup()
  events.emit('freeRoam:step', { id: 'read' })
  assert.equal(nav.destination.id, 'terminal:hub-welcome', 'at the spawn: the hub terminal')
  player.position.x = 0; player.position.z = -36 // walked to the Identity vault instead
  nav.update(1)
  assert.ok(nav.destination.id.startsWith('terminal:') && nav.destination.id !== 'terminal:hub-welcome', nav.destination.id)
  assert.equal(nav.destination.zone, 'identity')
  const id = nav.destination.id
  nav.update(1)
  assert.equal(nav.destination.id, id, 'stable while standing still')
  nav.setDestination('vaults') // the player's own choice is never replaced
  player.position.z = 18
  nav.update(1)
  assert.equal(nav.destination.id, 'vaults')
})

test("the player's own destination is not overridden by the checklist; Stop suppresses the step's guidance", () => {
  const { nav, events } = setup()
  nav.setDestination('vaults')
  events.emit('freeRoam:step', { id: 'inspect' })
  assert.equal(nav.destination.id, 'vaults')
  nav.clearDestination(true)
  events.emit('terminal:discovered', {})
  assert.equal(nav.destination, null)
  events.emit('freeRoam:step', { id: 'reroute' })
  assert.equal(nav.destination.id, 'webServers', 'a new step is offered again')
})

test('assistance levels: Off refuses destinations and clears guidance; Minimal has no objective guidance', () => {
  const { nav, events, setAssist } = setup()
  nav.setDestination('firewall')
  setAssist('off')
  assert.equal(nav.destination, null)
  assert.equal(nav.setDestination('firewall'), false)
  setAssist('minimal')
  events.emit('freeRoam:step', { id: 'reroute' })
  assert.equal(nav.destination, null, 'Minimal: no automatic guidance')
  assert.equal(nav.setDestination('firewall'), true, 'Minimal: chosen destinations still work')
})

test('district changes are announced once per crossing', () => {
  const { nav, player, log } = setup()
  for (const x of [0, -23, -21.5, -22.8, -21, -19, -19]) {
    player.position.x = x
    player.position.z = 0
    nav.update(0.3)
  }
  assert.deepEqual(log.filter(([n]) => n === 'nav:zone').map(([, e]) => e.zone), ['hub', 'compute', 'hub'])
})

test('arriving at a machine or console always puts it within interaction reach', () => {
  // Object position, footprint and reach as registered by InfrastructureController / FirewallController /
  // the IAM info terminal (Interactable: reach is measured from the footprint's edge).
  const OBJECTS = {
    gateway: [0, 46, 1.2, 3], loadBalancer: [-27, 0, 1.6, 1.6], storage: [-32, -12, 1.6, 1.6],
    database: [-54, -6, 1.4, 1.6], firewall: [30, 0, 0.8, 2.4], iam: [0, -40, 0.4, 1.6]
  }
  for (const [id, [x, z, footprint, range]] of Object.entries(OBJECTS)) {
    const d = DESTINATIONS.find((dd) => dd.id === id)
    const worst = Math.hypot(d.target[0] - x, d.target[1] - z) + d.radius - footprint
    assert.ok(worst <= range, `${id}: up to ${worst.toFixed(2)} m from its edge on arrival (reach ${range})`)
  }
})
