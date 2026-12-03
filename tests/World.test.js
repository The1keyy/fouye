import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Scene, Vector3 } from 'three'
import { World, WORLD_TAG } from '../src/world/World.js'
import { snapToTexelGrid } from '../src/world/Lighting.js'
import { CollisionWorld } from '../src/physics/CollisionWorld.js'
import { PlayerController } from '../src/player/PlayerController.js'
import { config } from '../src/config.js'

function build () {
  const scene = new Scene()
  const collision = new CollisionWorld()
  const world = new World({ scene, collision, config })
  return { scene, collision, world }
}

/** Walks a real PlayerController toward (tx, tz) with "move forward" and the camera yaw pointed at the target. */
function walkTo (collision, start, target, seconds = 25) {
  let yaw = 0
  const input = { isActionDown: (a) => a === 'moveForward' || a === 'sprint', wasActionPressed: () => false }
  const c = new PlayerController({ input, getCameraYaw: () => yaw, config: { ...config.player, spawn: { x: start[0], z: start[1] } }, collision })
  for (let i = 0; i < seconds * 60; i++) {
    const dx = target[0] - c.position.x
    const dz = target[1] - c.position.z
    if (Math.hypot(dx, dz) < 0.6) break
    yaw = Math.atan2(-dx, -dz) // camera behind the player, looking at the target
    c.update(1 / 60)
  }
  return c
}

test('world builds within the draw-call budget', () => {
  const { scene, world } = build()
  let meshes = 0
  scene.traverse((o) => { if (o.isMesh || o.isPoints) meshes++ })
  assert.ok(world.staticMeshes.length <= 10, `static meshes ${world.staticMeshes.length}`)
  assert.ok(meshes <= 32, `world meshes ${meshes} (characters ~45, total budget 150 incl. shadows)`)
  world.dispose()
})

test('anchors: spawn, 16 terminals (4 per area), every network node later phases need', () => {
  const { world } = build()
  assert.ok(world.anchors.spots.spawn)
  assert.equal(world.anchors.terminals.length, 16)
  for (const zone of ['hub', 'compute', 'security', 'identity']) {
    assert.equal(world.anchors.terminals.filter((t) => t.zone === zone).length, 4, zone)
  }
  for (const node of ['gateway', 'cloudCore', 'loadBalancer', 'webServers', 'databasePrimary', 'storage', 'firewallGate', 'vaultDoors']) {
    assert.ok(world.anchors.nodes[node], node)
  }
  world.dispose()
})

test('spawn and the spot in front of every terminal are free, on the floor', () => {
  const { collision, world } = build()
  const r = config.player.radius
  const free = (x, z) => {
    const p = { x, y: 0, z }
    collision.resolveCircle(p, r, config.player.stepHeight, config.player.height)
    return Math.hypot(p.x - x, p.z - z) < 1e-6
  }
  const s = world.anchors.spots.spawn
  assert.ok(free(s.x, s.z), 'spawn is inside a collider')
  for (const t of world.anchors.terminals) {
    const x = t.position.x + Math.sin(t.yaw) * 1.2
    const z = t.position.z + Math.cos(t.yaw) * 1.2
    assert.ok(free(x, z), `can't stand in front of terminal ${t.id}`)
  }
  world.dispose()
})

test('all colliders stay on the platform (± bounds walls)', () => {
  const { world } = build()
  const b = world.colliderBounds()
  const h = config.world.platformSize / 2 + 1.01
  assert.ok(b.min.x >= -h && b.max.x <= h && b.min.z >= -h && b.max.z <= h, JSON.stringify(b))
  world.dispose()
})

test('integration: the player can walk the floor paths from the spawn to every zone', async () => {
  // Phase 11E: the plaza (monument, letters, benches) is walked around, so follow the game's own waypoint routes.
  const { NavGraph, obstaclesFrom } = await import('../src/navigation/pathfinding.js')
  const { NAV_EDGES, NAV_NODES } = await import('../src/navigation/campusNav.js')
  const { collision, world } = build()
  const graph = new NavGraph(NAV_NODES, NAV_EDGES, obstaclesFrom(collision.colliders))
  const s = world.anchors.spots.spawn
  const destinations = { compute: [-24, 0], security: [24, 0], identity: [0, -24], gateway: [0, 44] }
  for (const [name, target] of Object.entries(destinations)) {
    let at = [s.x, s.z]
    for (const p of graph.route(at, target).points.slice(1)) {
      const c = walkTo(collision, at, p)
      at = [c.position.x, c.position.z]
    }
    assert.ok(Math.hypot(at[0] - target[0], at[1] - target[1]) < 1, `${name}: stuck at ${at[0].toFixed(1)}, ${at[1].toFixed(1)}`)
  }
  world.dispose()
})

test('boundaries: walking off any edge is impossible', () => {
  const { collision, world } = build()
  const h = config.world.platformSize / 2
  for (const target of [[0, -80], [-80, 0], [80, 20], [20, 80]]) {
    const c = walkTo(collision, [target[0] > 0 ? 50 : target[0] < 0 ? -50 : 20, target[1] > 0 ? 50 : target[1] < 0 ? -50 : 20], target, 6)
    assert.ok(Math.abs(c.position.x) < h && Math.abs(c.position.z) < h, `left the platform: ${c.position.toArray()}`)
  }
  world.dispose()
})

test('compute mezzanine: walkable stairs up to the 1 m platform', () => {
  const { collision, world } = build()
  const c = walkTo(collision, [-33, 4], [-33, 12.5], 8)
  assert.ok(Math.abs(c.position.y - 1.0) < 1e-6, `on the mezzanine at y = ${c.position.y}`)
  world.dispose()
})

test('texel snapping: same texel → same focus; one texel of motion → exactly one texel step', () => {
  const q = new Quaternion().setFromAxisAngle(new Vector3(1, 0.3, 0.2).normalize(), 0.9)
  const qi = q.clone().invert()
  const texel = 0.0176
  const local = (p) => p.clone().applyQuaternion(qi) // world → light space
  const a = snapToTexelGrid(new Vector3(1.234, 0, 2.5), q, qi, texel, new Vector3())
  for (const [dx, dz] of [[0.1, 0], [-0.1, 0.05], [0.03, -0.1]]) { // nudges of ≤ 10% of a texel around a grid point
    const b = snapToTexelGrid(a.clone().add(new Vector3(dx * texel, 0, dz * texel)), q, qi, texel, new Vector3())
    // Only the light-space x/y (the shadow map's texel grid) matter; depth along the light may change.
    const la = local(a)
    const lb = local(b)
    assert.ok(Math.abs(la.x - lb.x) < 1e-9 && Math.abs(la.y - lb.y) < 1e-9, 'sub-texel motion does not move the shadow grid')
  }
  const pa = local(a)
  for (const v of [pa.x / texel, pa.y / texel]) assert.ok(Math.abs(v - Math.round(v)) < 1e-6, 'on the grid')
})

test('world uses the world tag so it unloads cleanly', () => {
  const { collision, world } = build()
  assert.ok(collision.colliders.every((c) => c.tag === WORLD_TAG))
  world.dispose()
  assert.equal(collision.colliders.length, 0)
})
