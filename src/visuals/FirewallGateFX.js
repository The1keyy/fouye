import {
  AdditiveBlending, Color, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, Object3D, RingGeometry, TetrahedronGeometry, Vector3
} from 'three'
import { STATUS_COLORS } from './statusColors.js'

const ALLOW_COLOR = STATUS_COLORS.allow // shared + switchable (Settings → Colour vision, Phase 11F)
const DENY_COLOR = STATUS_COLORS.deny
const SHARDS_PER_BURST = 22
const RING_HEIGHT = 1.7 // rings pulse in the middle of the energy field, not at cable level
const BURST_HEIGHT = 0.9
const _dummy = new Object3D()
const _c = new Color()

/**
 * What the firewall gate does to each packet, readable from across the zone:
 *  - ALLOWED: a green ring pulses outward in the plane of the gate where the packet passed, and the
 *    energy field flashes green;
 *  - DENIED: the packet shatters into red shards that burst back toward the attacker and fall, and the
 *    field flashes red/white.
 *
 * CG CONCEPT: A CPU particle system on an InstancedMesh.
 * Each shard is an instance with its own position, velocity and remaining life, integrated every frame
 * with gravity (explicit Euler: v += g·dt, p += v·dt) and drawn by ONE InstancedMesh. Shards live in a
 * fixed pool and are recycled oldest-first, so a flood of attacks never allocates or grows the draw
 * count. Fading uses additive blending: scaling an instance's color toward black makes it invisible,
 * with no sorting or per-instance opacity needed.
 */
export class FirewallGateFX {
  /**
   * @param {object} opts
   * @param {import('three').Scene} opts.scene
   * @param {import('three').Mesh|null} opts.field the gate's energy-field mesh (ShaderMaterial with a `color` uniform)
   * @param {{ x: number, z: number, yaw: number }} opts.gate gate center and facing
   * @param {{ maxShards: number, maxRings: number, shardLife: number, ringLife: number }} opts.config
   */
  constructor ({ scene, field, gate, config }) {
    this.config = config
    this.gate = gate
    this.field = field
    this.fieldBase = field ? field.material.uniforms.color.value.clone() : null
    this._flash = { color: new Color(), amount: 0 }

    const additive = () => new MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: AdditiveBlending, depthWrite: false })
    this.shards = new InstancedMesh(new TetrahedronGeometry(0.15, 0), additive(), config.maxShards)
    this.rings = new InstancedMesh(new RingGeometry(0.35, 0.5, 24), additive(), config.maxRings)
    for (const m of [this.shards, this.rings]) {
      m.instanceMatrix.setUsage(DynamicDrawUsage)
      m.setColorAt(0, _c.setRGB(0, 0, 0))
      m.instanceColor.setUsage(DynamicDrawUsage)
      m.count = 0
      m.frustumCulled = false
      scene.add(m)
    }
    this.shards.name = 'firewall-shards'
    this.rings.name = 'firewall-rings'
    this._shardPool = Array.from({ length: config.maxShards }, () => ({ p: new Vector3(), v: new Vector3(), spin: new Vector3(), life: 0, color: new Color() }))
    this._ringPool = Array.from({ length: config.maxRings }, () => ({ p: new Vector3(), life: 0 }))
    this._nextShard = 0
    this._nextRing = 0
    this.stats = { allowed: 0, denied: 0 }
  }

  /** A packet passed the gate at `point`. */
  allow (point) {
    const r = this._ringPool[this._nextRing]
    this._nextRing = (this._nextRing + 1) % this._ringPool.length
    r.p.set(point.x, RING_HEIGHT, point.z)
    r.life = this.config.ringLife
    this._flashField(ALLOW_COLOR, 0.85)
    this.stats.allowed++
  }

  /**
   * A packet was blocked at `point`. `from` is the direction it came from (unit vector, floor plane):
   * shards fly back that way.
   */
  deny (point, from, color = DENY_COLOR) {
    for (let k = 0; k < SHARDS_PER_BURST; k++) {
      const s = this._shardPool[this._nextShard]
      this._nextShard = (this._nextShard + 1) % this._shardPool.length
      s.p.set(point.x, point.y + BURST_HEIGHT * Math.random(), point.z + (Math.random() - 0.5) * 0.6)
      const a = Math.random() * Math.PI * 2
      const spread = 1.2 + Math.random() * 2.2
      s.v.set(from.x * (1.5 + Math.random() * 2.5) + Math.cos(a) * spread * 0.6, 1.5 + Math.random() * 3, from.z * (1.5 + Math.random() * 2.5) + Math.sin(a) * spread * 0.6)
      s.spin.set(Math.random() * 8, Math.random() * 8, 0)
      s.life = this.config.shardLife * (0.7 + Math.random() * 0.5)
      s.color.copy(k % 3 === 0 ? DENY_COLOR : color)
    }
    this._flashField(DENY_COLOR, 1)
    this.stats.denied++
  }

  /** @param {number} dt */
  update (dt, elapsed) {
    const { shardLife, ringLife } = this.config
    let n = 0
    for (const s of this._shardPool) {
      if (s.life <= 0) continue
      s.life -= dt
      s.v.y -= 9.81 * dt
      s.p.addScaledVector(s.v, dt)
      if (s.p.y < 0.05) { s.p.y = 0.05; s.v.set(s.v.x * 0.4, -s.v.y * 0.25, s.v.z * 0.4) } // skid on the floor
      const k = Math.max(0, s.life / shardLife)
      _dummy.position.copy(s.p)
      _dummy.rotation.set(elapsed * s.spin.x, elapsed * s.spin.y, 0)
      _dummy.scale.setScalar(0.6 + 0.8 * k)
      _dummy.updateMatrix()
      this.shards.setMatrixAt(n, _dummy.matrix)
      this.shards.setColorAt(n, _c.copy(s.color).multiplyScalar(2.6 * k))
      n++
    }
    this.shards.count = n
    if (n) { this.shards.instanceMatrix.needsUpdate = true; this.shards.instanceColor.needsUpdate = true }

    let m = 0
    for (const r of this._ringPool) {
      if (r.life <= 0) continue
      r.life -= dt
      const t = 1 - Math.max(0, r.life / ringLife) // 0 → 1
      _dummy.position.copy(r.p)
      _dummy.rotation.set(0, this.gate.yaw, 0) // in the plane of the gate
      _dummy.scale.setScalar(0.8 + 3.8 * t) // radius ~0.4 m → ~2.2 m
      _dummy.updateMatrix()
      this.rings.setMatrixAt(m, _dummy.matrix)
      this.rings.setColorAt(m, _c.copy(ALLOW_COLOR).multiplyScalar(3 * (1 - t * t)))
      m++
    }
    this.rings.count = m
    if (m) { this.rings.instanceMatrix.needsUpdate = true; this.rings.instanceColor.needsUpdate = true }

    if (this.field) {
      this._flash.amount = Math.max(0, this._flash.amount - dt * 3)
      // Weighted crossfade: the base fades out faster ((1−k)²) than the flash color fades in (k), so a
      // red field flashing green never passes through yellow/orange (a plain lerp would).
      const k = this._flash.amount
      this.field.material.uniforms.color.value.copy(this.fieldBase).multiplyScalar((1 - k) * (1 - k)).add(_c.copy(this._flash.color).multiplyScalar(k))
    }
  }

  dispose () {
    for (const m of [this.shards, this.rings]) {
      m.removeFromParent()
      m.geometry.dispose()
      m.material.dispose()
      m.dispose()
    }
    if (this.field) this.field.material.uniforms.color.value.copy(this.fieldBase)
  }

  /** @private */
  _flashField (color, amount) {
    if (amount >= this._flash.amount || !this._flash.color.equals(DENY_COLOR)) this._flash.color.copy(color)
    this._flash.amount = Math.max(this._flash.amount, amount)
  }
}
