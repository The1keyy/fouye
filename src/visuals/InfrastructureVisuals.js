import { Color, DynamicDrawUsage, IcosahedronGeometry, InstancedMesh, MeshBasicMaterial, Object3D } from 'three'
import { WEB_SERVERS } from '../simulation/infrastructure/CloudInfrastructure.js'

/** Beacon colors per display state (sRGB) and HDR multipliers (> 1 blooms). */
const LOOK = {
  serving: { color: 0x39f5b0, gain: 1.6 }, // green: online and handling traffic
  idle: { color: 0xffb340, gain: 0.85 }, // amber, no glow: online but starved by something upstream
  offline: { color: 0x2c3444, gain: 1 }, // dark: powered off
  failed: { color: 0xff3b30, gain: 1.9 } // red, blinking: broken
}
/** Where each beacon floats (above the component), per component id. */
const BEACONS = [
  { id: 'gateway', node: 'gateway', y: 9.9 },
  { id: 'loadBalancer', node: 'loadBalancer', y: 8.7 },
  { id: 'database', node: 'databasePrimary', y: 4.9 },
  { id: 'database', node: 'databaseReplica', y: 4.9 },
  { id: 'storage', node: 'storage', y: 2.6 }
]
const BLINK_HZ = 2.5

const _dummy = new Object3D()
const _color = new Color()

/**
 * Makes the infrastructure's state visible in the world:
 *  - a floating status beacon above every component (green serving, amber idle, dark off, red blinking failed);
 *  - each rack row's 24 light strips show its web server's state (cyan → dim → off → red blinking);
 *  - each component's landmark point light dims, goes dark, or flickers red.
 *
 * CG CONCEPT: Per-instance attributes (instancing).
 * All six beacons are ONE InstancedMesh: one geometry, one material, one draw call. Each instance
 * has its own 4×4 matrix (position + bob animation) and its own color (`instanceColor`), uploaded as
 * per-instance vertex attributes. The rack strips work the same way: changing 96 colors means
 * rewriting a 96×3 float buffer, not touching 96 materials.
 *
 * CG CONCEPT: Changing light intensity, not light count.
 * Three.js compiles shaders for a specific NUMBER of lights. Hiding a light (visible = false) would
 * change that count and force every lit material to recompile (a visible hitch), so switched-off
 * components set intensity 0 instead.
 */
export class InfrastructureVisuals {
  /**
   * @param {object} opts
   * @param {import('three').Scene} opts.scene
   * @param {{ nodes: Record<string, any>, lights: Record<string, import('three').PointLight>, rackLights: InstancedMesh|null }} opts.anchors
   * @param {import('../simulation/infrastructure/CloudInfrastructure.js').CloudInfrastructure} opts.model
   * @param {number} opts.rackColor sRGB hex of the rack strips when serving
   */
  constructor ({ scene, anchors, model, rackColor }) {
    this.model = model
    this.beacons = BEACONS.map((b) => {
      const n = anchors.nodes[b.node]
      const p = Array.isArray(n) ? { x: n.reduce((s, q) => s + q.x, 0) / n.length, z: n.reduce((s, q) => s + q.z, 0) / n.length } : n
      return { ...b, x: p.x, z: p.z }
    })
    this.mesh = new InstancedMesh(new IcosahedronGeometry(0.22, 0), new MeshBasicMaterial({ color: 0xffffff }), this.beacons.length)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage) // rewritten every frame (bobbing)
    this.mesh.name = 'infrastructure-beacons'
    this.mesh.frustumCulled = false // instances span the whole compute zone + gateway
    this.beacons.forEach((_, i) => this.mesh.setColorAt(i, _color.setRGB(1, 1, 1)))
    scene.add(this.mesh)

    this.rackLights = anchors.rackLights
    this.rackGroups = anchors.rackLightGroups ?? []
    this.rackColor = new Color(rackColor)
    this._rackKeys = {}
    this.lights = Object.entries(anchors.lights).map(([id, light]) => ({ id, light, color: light.color.clone(), intensity: light.intensity }))
  }

  /** Display state of a component: serving / idle / offline / failed. 'webServers' = the group. */
  look (id) {
    if (id === 'webServers') {
      const looks = WEB_SERVERS.map((w) => this.look(w))
      return looks.includes('serving') ? 'serving' : looks.includes('idle') ? 'idle' : looks.includes('failed') ? 'failed' : 'offline'
    }
    const status = this.model.status(id)
    if (status !== 'online') return status
    return this.model.isServing(id) ? 'serving' : 'idle'
  }

  /** @param {number} dt @param {number} elapsed */
  update (dt, elapsed) {
    const blinkOn = Math.sin(elapsed * Math.PI * 2 * BLINK_HZ) > -0.2
    this.beacons.forEach((b, i) => {
      const look = this.look(b.id)
      _dummy.position.set(b.x, b.y + 0.12 * Math.sin(elapsed * 2 + i), b.z)
      _dummy.rotation.set(0, elapsed * 0.8 + i, 0)
      _dummy.scale.setScalar(look === 'serving' ? 1 + 0.06 * Math.sin(elapsed * 3 + i) : 1)
      _dummy.updateMatrix()
      this.mesh.setMatrixAt(i, _dummy.matrix)
      const L = LOOK[look]
      const gain = look === 'failed' && !blinkOn ? 0.15 : L.gain
      this.mesh.setColorAt(i, _color.setHex(L.color).multiplyScalar(gain))
    })
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor.needsUpdate = true

    this._updateRacks(blinkOn)
    for (const l of this.lights) {
      const look = this.look(l.id)
      if (look === 'failed') {
        l.light.color.setHex(LOOK.failed.color)
        l.light.intensity = l.intensity * (blinkOn ? 0.9 : 0.15)
      } else {
        l.light.color.copy(l.color)
        // The server-room light dims with each server that stops serving.
        const share = l.id === 'webServers' ? WEB_SERVERS.filter((w) => this.look(w) === 'serving').length / WEB_SERVERS.length : 1
        l.light.intensity = l.intensity * (look === 'serving' ? Math.max(0.35, share) : look === 'idle' ? 0.35 : 0)
      }
    }
  }

  dispose () {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.mesh.material.dispose()
    this.mesh.dispose()
  }

  /** Each rack row follows its server; a row is rewritten only when its look changes (or blinks). @private */
  _updateRacks (blinkOn) {
    if (!this.rackLights) return
    let dirty = false
    for (const id of WEB_SERVERS) {
      const look = this.look(id)
      const key = look === 'failed' ? `failed-${blinkOn}` : look
      if (key === this._rackKeys[id]) continue
      this._rackKeys[id] = key
      dirty = true
      if (look === 'serving') _color.copy(this.rackColor)
      else if (look === 'idle') _color.copy(this.rackColor).multiplyScalar(0.25)
      else if (look === 'offline') _color.setRGB(0.02, 0.025, 0.03)
      else _color.setHex(LOOK.failed.color).multiplyScalar(blinkOn ? 1 : 0.1)
      for (let i = 0; i < this.rackGroups.length; i++) if (this.rackGroups[i] === id) this.rackLights.setColorAt(i, _color)
    }
    if (dirty) this.rackLights.instanceColor.needsUpdate = true
  }
}
