import { Vector3 } from 'three'
import { ICONS, iconSvg } from './icons.js'
import { el } from './panels/Panel.js'
import { hudObstacles } from './NetworkOverlay.js'

const _v = new Vector3()
const MARK_Y = 2.2 // m above the destination where the marker floats
/** Screen inset (px) for the off-screen arrow: clear of the HUD's corners and the action bar. */
const INSET = { x: 56, top: 96, bottom: 190 }
const OBSTACLE_REFRESH = 6 // updates between two reads of the HUD panel rectangles (≈ 0.1–0.2 s; a newly opened card is avoided quickly)
const PANEL_GAP = 6 // px kept between the marker and a HUD panel

/**
 * Screen-space waypoint (Phase 11C): the destination's pictogram, name and distance floating over it; when
 * the destination is outside the view (or behind the camera) the marker sticks to the screen edge and an
 * arrow points the way to turn. Distance is shown at Full assistance only.
 *
 * DOM cost: the transform is written only when the marker moved ≥ 0.5 px, the text only when the whole-meter
 * distance (or the destination) changes.
 */
export class WaypointMarker {
  /**
   * @param {object} opts
   * @param {import('./HUD.js').HUD} opts.hud
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {import('three').Camera} opts.camera
   * @param {HTMLElement} opts.viewport the canvas (projection uses its size)
   * @param {() => 'full'|'minimal'|'off'} opts.getAssist
   */
  constructor ({ hud, events, camera, viewport, getAssist }) {
    this.camera = camera
    this.viewport = viewport
    this.getAssist = getAssist
    this.el = el('div', 'waypoint')
    this.el.hidden = true
    this.el.setAttribute('aria-hidden', 'true') // the status card's "Going to" row carries the text for assistive tech
    this.arrow = el('span', 'waypoint__arrow')
    this.arrow.append(iconSvg('arrow', 'fy-icon'))
    this.icon = el('span', 'waypoint__icon')
    this.name = el('span', 'waypoint__name')
    this.dist = el('span', 'waypoint__dist')
    const label = el('span', 'waypoint__label')
    label.append(this.name, this.dist)
    this.el.append(this.arrow, this.icon, label)
    hud.el.prepend(this.el) // first child: every HUD panel paints above it
    this.route = null
    this._key = ''
    this._x = -1
    this._y = -1
    this._angle = null
    this._obstacles = null
    this._obsTimer = 0
    this._size = null // marker size in px, measured when its text changes
    this._offs = [
      events.on('nav:route', (r) => this.setRoute(r)),
      events.on('state:changed', ({ to }) => { if (to === 'MENU') this.setRoute(null) })
    ]
  }

  /** @param {{ id: string, name: string, zone: string, icon: string, target: number[], distance: number } | null} r */
  setRoute (r) {
    if (r?.id !== this.route?.id) {
      this.icon.replaceChildren(iconSvg(ICONS[r?.icon] ? r.icon : 'flag', 'fy-icon'))
      this.name.textContent = r?.name ?? ''
      this.el.dataset.zone = r?.zone ?? ''
    }
    this.route = r
    if (!r) this.el.hidden = true
  }

  update () {
    const r = this.route
    const assist = this.getAssist()
    if (!r || assist === 'off') {
      if (!this.el.hidden) this.el.hidden = true
      return
    }
    const w = this.viewport.clientWidth
    const h = this.viewport.clientHeight
    _v.set(r.target[0], MARK_Y, r.target[1]).project(this.camera)
    const behind = _v.z > 1
    let x = ((behind ? -_v.x : _v.x) * 0.5 + 0.5) * w
    let y = (-(behind ? -_v.y : _v.y) * 0.5 + 0.5) * h
    const inside = !behind && x >= INSET.x && x <= w - INSET.x && y >= INSET.top && y <= h - INSET.bottom
    let angle = null
    if (!inside) {
      // Clamp to the inset rectangle along the line from the screen center; the arrow shows which way to turn.
      const cx = w / 2
      const cy = (INSET.top + h - INSET.bottom) / 2
      const dx = x - cx
      const dy = y - cy
      if (behind) {
        // Behind you: stick to the side you should turn toward (never bottom center, where the action bar is).
        const right = dx >= 0
        x = right ? w - INSET.x : INSET.x
        y = cy + (h - INSET.top - INSET.bottom) * 0.3
        angle = right ? 135 : -135
      } else {
        const sx = (w / 2 - INSET.x) / Math.max(1e-6, Math.abs(dx))
        const sy = ((h - INSET.top - INSET.bottom) / 2) / Math.max(1e-6, Math.abs(dy))
        const s = Math.min(sx, sy)
        x = cx + dx * s
        y = cy + dy * s
        angle = Math.round((Math.atan2(dx, -dy) * 180) / Math.PI)
      }
    }
    if (this.el.hidden) this.el.hidden = false
    y = this._avoidPanels(x, y, angle !== null, h)
    // No free spot between the panels: hide the pill for now ("Going to … m" stays in the status card).
    const blocked = y === null
    if (this.el.style.visibility !== (blocked ? 'hidden' : '')) this.el.style.visibility = blocked ? 'hidden' : ''
    if (blocked) return
    if (Math.abs(x - this._x) >= 0.5 || Math.abs(y - this._y) >= 0.5) {
      this._x = x
      this._y = y
      this.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
    }
    if (angle !== this._angle) {
      this._angle = angle
      this.el.classList.toggle('is-offscreen', angle !== null)
      if (angle !== null) this.arrow.style.transform = `rotate(${angle}deg)`
    }
    const meters = r.distance === null || r.distance === undefined ? null : Math.round(r.distance) // walking distance (route)
    const key = `${r.id}|${meters}`
    if (key !== this._key) {
      this._key = key
      this.dist.textContent = meters === null ? '' : `${meters} m`
      this._size = null
    }
  }

  /**
   * Keeps the marker off the HUD panels (status card, first steps, minimap…): a marker drawn on top of a panel
   * makes both unreadable (Phase 11G, finding G4). It slides vertically below the panel, or above it near the
   * bottom of the screen; x stays, so it still points at the destination's column.
   * @returns {number|null} the adjusted anchor y, or null when every nearby spot is covered by a panel
   * @private
   */
  _avoidPanels (x, y, offscreen, screenH) {
    if (--this._obsTimer <= 0 || !this._obstacles) { this._obstacles = hudObstacles(this.el); this._obsTimer = OBSTACLE_REFRESH; this._size = null }
    if (!this._size) this._size = { w: this.el.offsetWidth, h: this.el.offsetHeight }
    const { w, h } = this._size
    const above = offscreen ? h / 2 : h // anchor → top edge (translate −50% −100%, or −50% −50% at the edge)
    const hitAt = (yy) => this._obstacles.find((o) => x + w / 2 > o.left && x - w / 2 < o.right && yy - above + h > o.top && yy - above < o.bottom)
    for (let pass = 0; pass < 3; pass++) {
      const hit = hitAt(y)
      if (!hit) return y
      const below = hit.bottom + PANEL_GAP + above
      y = below + h - above <= screenH - INSET.bottom ? below : hit.top - PANEL_GAP - h + above
      if (y - above < 0) return null
    }
    return hitAt(y) ? null : y
  }

  dispose () {
    this._offs.forEach((off) => off())
    this.el.remove()
  }
}
