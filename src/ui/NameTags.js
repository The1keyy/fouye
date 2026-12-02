import { Vector3 } from 'three'
import { el } from './panels/Panel.js'
import { layoutLabels } from './labelLayout.js'
import { hudObstacles } from './NetworkOverlay.js'

const _v = new Vector3()

/**
 * Small HTML name tags pinned above moving 3D things (the team's avatars): who it is and, for a few
 * seconds after something happens, a status line ("✓ storage:Read" / "✗ db:Read"). Same screen
 * projection as the network view (NDC → pixels); hidden when behind the camera or far away.
 * Part of the HUD, so it hides with it.
 */
export class NameTags {
  /**
   * @param {object} opts
   * @param {HTMLElement} opts.parent
   * @param {import('three').Camera} opts.camera
   * @param {HTMLElement} opts.viewport
   * @param {{ id: string, label: string, color?: number }[]} opts.items
   * @param {{ maxDistance: number, statusTime: number }} opts.config
   */
  constructor ({ parent, camera, viewport, items, config }) {
    this.camera = camera
    this.viewport = viewport
    this.config = config
    this.el = el('div', 'name-tags')
    this.tags = new Map(items.map((it) => {
      const node = el('div', 'name-tag')
      if (it.color !== undefined) node.style.setProperty('--tag', `#${it.color.toString(16).padStart(6, '0')}`)
      const name = el('span', 'name-tag__name', it.label)
      const status = el('span', 'name-tag__status')
      status.hidden = true
      node.append(name, status)
      this.el.append(node)
      return [it.id, { node, status, timer: 0 }]
    }))
    parent.append(this.el)
  }

  /** Shows a status line under a tag for `config.statusTime` seconds. */
  setStatus (id, text, kind = 'info') {
    const t = this.tags.get(id)
    if (!t) return
    t.status.textContent = text
    t.status.dataset.kind = kind
    t.status.hidden = false
    t.timer = this.config.statusTime
    t.w = 0 // size changed: re-measure
  }

  /**
   * @param {number} dt
   * @param {(id: string, out: Vector3) => Vector3|null} positionOf world position of the tag anchor
   */
  update (dt, positionOf) {
    const w = this.viewport.clientWidth
    const h = this.viewport.clientHeight
    const items = []
    for (const [id, t] of this.tags) {
      if (t.timer > 0) {
        t.timer -= dt
        if (t.timer <= 0) { t.status.hidden = true; t.w = 0 }
      }
      const p = positionOf(id, _v)
      const dist = p ? this.camera.position.distanceTo(p) : Infinity
      if (p) p.project(this.camera)
      t.onScreen = !!p && _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1 && dist < this.config.maxDistance
      if (!t.onScreen) { t.node.hidden = true; continue }
      t.k = Math.max(0.85, Math.min(1, 12 / dist))
      if (!t.w) { t.node.hidden = false; t.w = t.node.offsetWidth; t.h = t.node.offsetHeight }
      items.push({ id, x: ((_v.x + 1) / 2) * w, y: ((1 - _v.y) / 2) * h, w: t.w * t.k, h: t.h * t.k, priority: -dist })
    }
    // Two avatars at the same door: the nearer tag stays, the other stacks above it (K63).
    this._obsTimer = (this._obsTimer ?? 0) - dt
    if (this._obsTimer <= 0 || !this._obstacles) { this._obsTimer = 0.25; this._obstacles = hudObstacles(this.el) }
    const placed = layoutLabels(items, { obstacles: this._obstacles })
    for (const [id, t] of this.tags) {
      if (!t.onScreen) continue
      const pos = placed.get(id)
      t.node.hidden = !pos.visible
      if (pos.visible) t.node.style.transform = `translate(-50%, -100%) translate(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px) scale(${t.k.toFixed(2)})`
    }
  }

  dispose () {
    this.el.remove()
  }
}
