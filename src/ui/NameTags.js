import { Vector3 } from 'three'
import { el } from './panels/Panel.js'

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
  }

  /**
   * @param {number} dt
   * @param {(id: string, out: Vector3) => Vector3|null} positionOf world position of the tag anchor
   */
  update (dt, positionOf) {
    const w = this.viewport.clientWidth
    const h = this.viewport.clientHeight
    for (const [id, t] of this.tags) {
      if (t.timer > 0) {
        t.timer -= dt
        if (t.timer <= 0) t.status.hidden = true
      }
      const p = positionOf(id, _v)
      const dist = p ? this.camera.position.distanceTo(p) : Infinity
      if (p) p.project(this.camera)
      const visible = p && _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1 && dist < this.config.maxDistance
      t.node.hidden = !visible
      if (!visible) continue
      const k = Math.max(0.6, Math.min(1, 12 / dist))
      t.node.style.transform = `translate(-50%, -100%) translate(${(((_v.x + 1) / 2) * w).toFixed(1)}px, ${(((1 - _v.y) / 2) * h).toFixed(1)}px) scale(${k.toFixed(2)})`
    }
  }

  dispose () {
    this.el.remove()
  }
}
