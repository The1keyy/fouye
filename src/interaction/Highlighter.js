import { AdditiveBlending, Color, Group, Mesh, MeshBasicMaterial, OctahedronGeometry, RingGeometry } from 'three'
import { damp } from '../utils/math.js'

/**
 * The focus highlight: a glowing ring on the floor around the targeted object and a small diamond
 * floating above it. ONE shared rig is moved to whichever object is targeted.
 *
 * CG CONCEPT: Emissive highlight with HDR color + additive blending.
 * The world's props are merged into a few static meshes (one per material), so a single prop's
 * material can't be brightened on its own without un-merging it (≈16 extra draw calls for the
 * terminals alone). Instead the highlight is a separate unlit mesh whose color is pushed above 1.0
 * (HDR): the bloom pass turns it into a soft glow. Additive blending (`dst + src`) makes it add light
 * to whatever is behind it, never darken it, and `depthWrite: false` keeps it from hiding things.
 * Cost: 2 draw calls while visible, 0 when hidden. Fading uses the material opacity, damped per frame.
 */
export class Highlighter {
  /**
   * @param {object} opts
   * @param {import('three').Scene} opts.scene
   * @param {Record<string, number>} opts.colors zone → sRGB hex
   * @param {{ intensity: number, ringPadding: number, fadeSharpness: number }} opts.config
   */
  constructor ({ scene, colors, config }) {
    this.colors = colors
    this.config = config
    this.material = new MeshBasicMaterial({ transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, fog: false })
    this.ring = new Mesh(new RingGeometry(0.86, 1, 48, 1), this.material)
    this.ring.rotation.x = -Math.PI / 2
    this.ring.position.y = 0.03
    this.marker = new Mesh(new OctahedronGeometry(0.13, 0), this.material)
    this.marker.scale.set(1, 1.7, 1)
    this.group = new Group()
    this.group.name = 'interaction-highlight'
    this.group.add(this.ring, this.marker)
    this.group.visible = false
    this.ring.renderOrder = this.marker.renderOrder = 2 // after the opaque world (transparent pass)
    scene.add(this.group)
    this.scene = scene
    this.target = null
    this._baseMarkerY = 2
    this._ringRadius = 1
    this._color = new Color()
  }

  /** @param {import('./Interactable.js').Interactable|null} target */
  setTarget (target) {
    if (target === this.target) return
    this.target = target
    if (!target) return // fades out at the last position
    this.group.position.set(target.x, 0, target.z)
    this._ringRadius = target.footprint + this.config.ringPadding
    this._baseMarkerY = target.markerHeight
    this._color.setHex(this.colors[target.zone] ?? this.colors.neutral).multiplyScalar(this.config.intensity)
    this.material.color.copy(this._color)
  }

  /** @param {number} dt @param {number} elapsed */
  update (dt, elapsed) {
    const goal = this.target ? 1 : 0
    this.material.opacity = damp(this.material.opacity, goal, this.config.fadeSharpness, dt)
    if (!this.target && this.material.opacity < 0.01) this.material.opacity = 0
    this.group.visible = this.material.opacity > 0
    if (!this.group.visible) return
    const pulse = 1 + 0.05 * Math.sin(elapsed * 4)
    const r = this._ringRadius * (this.target ? pulse : 1)
    this.ring.scale.set(r, r, 1)
    this.marker.position.y = this._baseMarkerY + 0.08 * Math.sin(elapsed * 2.5)
    this.marker.rotation.y = elapsed * 1.6
  }

  dispose () {
    this.group.removeFromParent()
    this.ring.geometry.dispose()
    this.marker.geometry.dispose()
    this.material.dispose()
  }
}
