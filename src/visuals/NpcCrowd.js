import {
  BoxGeometry, Color, CylinderGeometry, DynamicDrawUsage, Euler, IcosahedronGeometry, InstancedMesh, Matrix4,
  MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3
} from 'three'

const SKIN = [0x8d5524, 0xc68642, 0x5c3a21, 0xe0ac69]
const PANTS = 0x23262f
const _root = new Matrix4()
const _local = new Matrix4()
const _q = new Quaternion()
const _e = new Euler()
const _p = new Vector3()
const _s = new Vector3()
const _c = new Color()

/**
 * The campus team's avatars (Phase 9): simple low-poly figures — a role-colored jacket, a glowing ID
 * badge — plus the Backup Service as a small hovering drone (it's a program, not a person).
 *
 * They are deliberately NOT clones of the player's character: that sculpted model costs ~19 draw calls
 * (×2 with shadows) and carries the player's signature look. Here every body part is ONE InstancedMesh
 * shared by all avatars (torso, head, leg, arm, badge, drone ring = 6 draw calls for the whole team).
 *
 * CG CONCEPT: Hierarchical transforms without a scene graph.
 * Each part's world matrix = avatar root matrix (position + heading) × the part's local matrix (offset
 * from the root, then a swing rotation around its hip or shoulder pivot). Computing that product per
 * instance per frame gives animated limbs while keeping one draw call per part type.
 */
export class NpcCrowd {
  /**
   * @param {object} opts
   * @param {import('three').Scene} opts.scene
   * @param {{ id: string, kind: 'person'|'service', color: number }[]} opts.people
   */
  constructor ({ scene, people }) {
    this.people = people
    const n = people.length
    const solid = (color) => new MeshStandardMaterial({ color, flatShading: true, roughness: 0.7, metalness: 0.1 })
    this.parts = {
      torso: new InstancedMesh(new CylinderGeometry(0.2, 0.25, 0.62, 7), solid(0xffffff), n),
      head: new InstancedMesh(new IcosahedronGeometry(0.135, 1), solid(0xffffff), n),
      leg: new InstancedMesh(boxFromTop(0.13, 0.8, 0.15), solid(PANTS), n * 2),
      arm: new InstancedMesh(boxFromTop(0.09, 0.58, 0.1), solid(0xffffff), n * 2),
      badge: new InstancedMesh(new BoxGeometry(0.09, 0.12, 0.02), new MeshBasicMaterial({ color: 0xffffff }), n),
      ring: new InstancedMesh(new CylinderGeometry(0.34, 0.34, 0.05, 12), new MeshBasicMaterial({ color: 0xffffff }), n)
    }
    for (const [name, mesh] of Object.entries(this.parts)) {
      mesh.name = `npc-${name}`
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      mesh.frustumCulled = false
      mesh.castShadow = name !== 'badge' && name !== 'ring'
      scene.add(mesh)
    }
    people.forEach((p, i) => {
      const jacket = _c.setHex(p.color).multiplyScalar(0.75)
      this.parts.torso.setColorAt(i, p.kind === 'service' ? _c.setHex(0x4d5d7e) : jacket)
      this.parts.head.setColorAt(i, p.kind === 'service' ? _c.setHex(0x2a2f3a) : _c.setHex(SKIN[i % SKIN.length]))
      this.parts.badge.setColorAt(i, _c.setHex(p.color).multiplyScalar(1.8))
      this.parts.ring.setColorAt(i, _c.setHex(p.color).multiplyScalar(1.6))
      for (const k of [0, 1]) this.parts.arm.setColorAt(i * 2 + k, _c.setHex(p.color).multiplyScalar(0.6))
    })
  }

  /**
   * Places and animates every avatar.
   * @param {{ x: number, z: number, heading: number, moving: boolean, walk: number }[]} avatars same order as `people`
   * @param {number} elapsed
   */
  update (avatars, elapsed) {
    avatars.forEach((a, i) => {
      const service = this.people[i].kind === 'service'
      const bob = service ? 0.12 * Math.sin(elapsed * 2.2 + i) : (a.moving ? 0.03 * Math.abs(Math.sin(a.walk * 4)) : 0)
      _root.compose(_p.set(a.x, (service ? 0.9 : 0) + bob, a.z), _q.setFromEuler(_e.set(0, a.heading, 0)), _s.set(1, 1, 1))
      const swing = a.moving ? Math.sin(a.walk * 4) * 0.55 : 0
      if (service) {
        // Drone: body + sensor head + glowing ring; no limbs (scale 0).
        this._set('torso', i, 0, 0.35, 0, 0, 0.7, 0.45, 0.7)
        this._set('head', i, 0, 0.62, 0.12, 0, 0.8, 0.8, 0.8)
        this._set('ring', i, 0, 0.2, 0, 0, 1, 1, 1)
        this._set('badge', i, 0, 0.36, 0.25, 0)
        for (const k of [0, 1]) { this._set('leg', i * 2 + k, 0, 0, 0, 0, 0, 0, 0); this._set('arm', i * 2 + k, 0, 0, 0, 0, 0, 0, 0) }
        return
      }
      this._set('torso', i, 0, 1.12, 0, 0)
      this._set('head', i, 0, 1.6, 0, 0)
      this._set('badge', i, 0.08, 1.2, 0.21, 0)
      this._set('ring', i, 0, 0, 0, 0, 0, 0, 0)
      this._set('leg', i * 2, -0.09, 0.82, 0, swing)
      this._set('leg', i * 2 + 1, 0.09, 0.82, 0, -swing)
      this._set('arm', i * 2, -0.27, 1.38, 0, -swing * 0.8)
      this._set('arm', i * 2 + 1, 0.27, 1.38, 0, swing * 0.8)
    })
    for (const mesh of Object.values(this.parts)) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }
  }

  dispose () {
    for (const mesh of Object.values(this.parts)) {
      mesh.removeFromParent()
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh.dispose()
    }
  }

  /** world = root × local(offset, swing about X at the part's pivot, scale). @private */
  _set (part, index, x, y, z, swing, sx = 1, sy = 1, sz = 1) {
    _local.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(swing, 0, 0)), _s.set(sx, sy, sz))
    this.parts[part].setMatrixAt(index, _local.premultiply(_root))
  }
}

/** A box whose origin is at its TOP center, so rotating it swings it like a limb from the hip/shoulder. */
function boxFromTop (w, h, d) {
  const g = new BoxGeometry(w, h, d)
  g.translate(0, -h / 2, 0)
  return g
}
