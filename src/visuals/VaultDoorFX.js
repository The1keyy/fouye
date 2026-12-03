import { AdditiveBlending, BoxGeometry, Color, Mesh, MeshBasicMaterial, PlaneGeometry, TorusGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { damp } from '../utils/math.js'
import { STATUS_COLORS } from './statusColors.js'

const GRANTED = STATUS_COLORS.allow // shared + switchable (Settings → Colour vision, Phase 11F)
const DENIED = STATUS_COLORS.deny
const OPEN_TIME = 2.2 // s a granted door stays open
const DENY_TIME = 1.3 // s of red flash, shake and lock icon
const SLIDE = 1.55 // m the door leaf slides aside when open
const CLOSE_TIME = 0.5 // s of the eased close at the end of OPEN_TIME
const _c = new Color()
const _f = new Color()

/**
 * Vault door feedback for access decisions (Phase 9):
 *  - GRANTED: the ring turns green, the round door unlocks (spins a quarter turn) and slides aside, stays
 *    open a moment, then closes again;
 *  - DENIED: the ring flashes red, the door shakes, and a red padlock pops up above the door.
 * Each door has its own leaf mesh, ring and spoke materials (so one door can flash without recoloring the
 * others) and one padlock mesh that is only drawn while it is showing.
 *
 * CG CONCEPT: Keyframe-free procedural animation with easing.
 * Door motion is a function of time since the event: an "open" phase eased with smoothstep, a hold, and an
 * eased close; the shake is a damped sine (A·e^(−kt)·sin(ωt)). No animation clips or tween library needed.
 */
export class VaultDoorFX {
  /**
   * @param {object} opts
   * @param {import('three').Scene} opts.scene
   * @param {{ id: string, x: number, z: number, leaf: import('three').Object3D, ring: Mesh, spokes: Mesh }[]} opts.doors
   * @param {number} opts.baseColor sRGB hex of the rings at rest (identity purple)
   */
  constructor ({ scene, doors, baseColor }) {
    this.base = new Color(baseColor).multiplyScalar(1.35)
    const lockGeo = mergeGeometries([
      new BoxGeometry(0.52, 0.42, 0.12).translate(0, -0.12, 0),
      new TorusGeometry(0.17, 0.045, 6, 16, Math.PI).translate(0, 0.09, 0)
    ])
    this.lockGeo = lockGeo
    this.lockMaterial = new MeshBasicMaterial({ color: DENIED.clone().multiplyScalar(2) })
    // A glowing doorway revealed while a door is open: "access granted" readable from across the zone.
    this.portalGeo = new PlaneGeometry(2.5, 3.3)
    this.doors = doors.map((d) => {
      const lock = new Mesh(lockGeo, this.lockMaterial)
      lock.position.set(d.x, 4.25, d.z + 0.7)
      lock.visible = false
      lock.scale.setScalar(0)
      lock.name = `vault-lock-${d.id}`
      scene.add(lock)
      const portal = new Mesh(this.portalGeo, new MeshBasicMaterial({ color: 0x000000, transparent: true, blending: AdditiveBlending, depthWrite: false }))
      portal.position.set(d.x, 2.0, d.leaf.position.z - 0.36) // just in front of the frame, behind the closed leaf
      portal.visible = false
      portal.name = `vault-portal-${d.id}`
      scene.add(portal)
      return { ...d, lock, portal, restX: d.leaf.position.x, restRot: d.leaf.rotation.z, open: 0, deny: 0, flash: 0, flashColor: new Color() }
    })
    this.stats = { granted: 0, denied: 0 }
  }

  /**
   * The latest decision wins (Phase 11D fix): a grant right after a denial clears the red padlock and the shake,
   * so a successful retry never looks denied.
   * @param {string} id door id (vault0…)
   */
  grant (id) {
    const d = this._door(id)
    if (!d) return
    d.deny = 0
    d.open = OPEN_TIME
    d.flash = 1
    d.flashColor.copy(GRANTED)
    this.stats.granted++
  }

  /** A denial while the door is open for someone else starts closing it at once (no open door under a red lock). */
  deny (id) {
    const d = this._door(id)
    if (!d) return
    if (d.open > CLOSE_TIME) d.open = CLOSE_TIME
    d.deny = DENY_TIME
    d.flash = 1
    d.flashColor.copy(DENIED)
    this.lockMaterial.color.copy(DENIED).multiplyScalar(2) // follows the colour-vision palette
    this.stats.denied++
  }

  /** @param {number} dt @param {number} elapsed */
  update (dt, elapsed) {
    for (const d of this.doors) {
      // Open: 0.5 s ease out, hold, 0.5 s ease in.
      let o = 0
      if (d.open > 0) {
        d.open = Math.max(0, d.open - dt)
        const t = OPEN_TIME - d.open
        o = t < 0.5 ? smooth(t / 0.5) : d.open < 0.5 ? smooth(d.open / 0.5) : 1
      }
      // Deny: damped shake.
      let shake = 0
      if (d.deny > 0) {
        d.deny = Math.max(0, d.deny - dt)
        const t = DENY_TIME - d.deny
        shake = 0.06 * Math.exp(-3 * t) * Math.sin(t * 38)
      }
      d.leaf.position.x = d.restX + o * SLIDE + shake
      d.leaf.rotation.z = d.restRot - o * Math.PI * 0.5
      d.lock.visible = d.deny > 0
      if (d.lock.visible) {
        const t = DENY_TIME - d.deny
        d.lock.scale.setScalar(1.8 * Math.min(1, t * 6) * (1 + 0.08 * Math.sin(t * 14)))
        d.lock.position.y = 4.55 + 0.12 * Math.min(1, t * 3)
      }
      d.portal.visible = o > 0.01
      if (d.portal.visible) d.portal.material.color.copy(GRANTED).multiplyScalar(1.4 * o)
      // The ring holds its color while the door stays open (or the lock shows), then fades back to purple.
      d.flash = d.open > 0.5 || d.deny > 0.4 ? 1 : damp(d.flash, 0, 3, dt)
      // Weighted crossfade (as at the firewall gate): purple fades out faster than green/red fades in,
      // so the ring reads clearly green or red instead of a washed-out pink.
      const k = Math.min(1, d.flash * 1.2)
      _f.copy(d.flashColor).multiplyScalar(2 * k)
      _c.copy(this.base).multiplyScalar((1 + 0.12 * Math.sin(elapsed * 1.3 + d.x)) * (1 - k) * (1 - k)).add(_f)
      d.ring.material.color.copy(_c)
      d.spokes.material.color.copy(_c)
    }
  }

  dispose () {
    for (const d of this.doors) {
      d.lock.removeFromParent()
      d.portal.removeFromParent()
      d.portal.material.dispose()
      d.leaf.position.x = d.restX
      d.leaf.rotation.z = d.restRot
    }
    this.lockGeo.dispose()
    this.portalGeo.dispose()
    this.lockMaterial.dispose()
  }

  /** @private */
  _door (id) {
    return this.doors.find((d) => d.id === id) ?? null
  }
}

function smooth (t) {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}
