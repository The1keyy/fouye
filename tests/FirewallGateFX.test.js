import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Color, Mesh, PlaneGeometry, Scene, ShaderMaterial, Vector3 } from 'three'
import { FirewallGateFX } from '../src/visuals/FirewallGateFX.js'

function setup () {
  const scene = new Scene()
  const field = new Mesh(new PlaneGeometry(1, 1), new ShaderMaterial({ uniforms: { color: { value: new Color(0xff4a3d) } } }))
  const fx = new FirewallGateFX({ scene, field, gate: { x: 30, z: 0, yaw: Math.PI / 2 }, config: { maxShards: 64, maxRings: 4, shardLife: 0.9, ringLife: 0.6 } })
  return { scene, field, fx }
}

test('a denied packet bursts into shards that fly back, fall, and disappear; one draw each, pooled', () => {
  const { scene, fx } = setup()
  fx.deny(new Vector3(29.6, 0.3, 0.8), { x: -1, z: 0 })
  fx.update(1 / 60, 0)
  assert.equal(fx.shards.count, 22)
  assert.equal(scene.children.filter((c) => c.name === 'firewall-shards').length, 1)
  for (let i = 0; i < 20; i++) fx.update(1 / 60, i / 60)
  const pos = fx._shardPool.filter((s) => s.life > 0).map((s) => s.p.x)
  assert.ok(pos.reduce((a, b) => a + b, 0) / pos.length < 29.6, 'shards move back toward the attacker (−X)')
  for (let i = 0; i < 120; i++) fx.update(1 / 60, i / 60)
  assert.equal(fx.shards.count, 0, 'all gone after their life')
  for (let i = 0; i < 10; i++) fx.deny(new Vector3(30, 0.3, 0), { x: -1, z: 0 })
  fx.update(1 / 60, 0)
  assert.equal(fx.shards.count, 64, 'never more than the pool')
  assert.ok(fx._shardPool.every((s) => s.p.y >= 0.05), 'never below the floor')
})

test('an allowed packet makes a ring pulse; the field flashes and returns to its base color', () => {
  const { field, fx } = setup()
  const base = field.material.uniforms.color.value.clone()
  fx.allow(new Vector3(30, 0.3, 0))
  fx.update(1 / 60, 0)
  assert.equal(fx.rings.count, 1)
  assert.ok(!field.material.uniforms.color.value.equals(base), 'flashing')
  for (let i = 0; i < 60; i++) fx.update(1 / 60, i / 60)
  assert.equal(fx.rings.count, 0)
  assert.ok(field.material.uniforms.color.value.equals(base), 'back to normal')
  assert.deepEqual(fx.stats, { allowed: 1, denied: 0 })
})
