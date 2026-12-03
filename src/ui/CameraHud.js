import { Vector3 } from 'three'
import { ZONES } from '../content/wayfinding.js'
import { DISTRICT_RECTS } from '../navigation/campusNav.js'
import { keyCapsFor } from './components.js'
import { iconSvg } from './icons.js'
import { layoutLabels } from './labelLayout.js'
import { hudObstacles } from './NetworkOverlay.js'
import { el } from './panels/Panel.js'

const _v = new Vector3()
/**
 * District footprints [minX, minZ, maxX, maxZ] (m, inset from the real borders). A district's overview label
 * floats over the point of its footprint nearest to the player (its center once you are inside), so it reads
 * "Compute Zone is this way" even when the district's heart is beyond the edge of the view.
 */
const inset = ([x0, z0, x1, z1], m) => [x0 + m, z0 + m, x1 - m, z1 - m]
const DISTRICTS = { hub: [0, 0, 0, 0], ...Object.fromEntries(Object.entries(DISTRICT_RECTS).map(([k, r]) => [k, inset(r, k === 'gateway' ? 2 : 4)])) }
const LABEL_Y = 4
const YOU_HEIGHT = 2.6 // m above the player's feet
const LIMIT_TIME = 1.6 // s a limit message stays
const TIP_DELAY = 10 // s into the first play session before the one-time camera tip
/** What a camera limit means, in words (shape: the ▲ warning-free info chip; no color-only meaning). */
const LIMIT_TEXT = {
  normal: { zoomIn: 'Closest view', zoomOut: 'Farthest view · press V for the overview', tiltUp: 'Lowest camera angle', tiltDown: 'Highest camera angle' },
  overview: { zoomIn: 'Closest overview · V returns to your view', zoomOut: 'Highest overview', tiltUp: 'Flattest overview angle', tiltDown: 'Straight-down limit' }
}

/**
 * Camera feedback in the HUD (Phase 11D):
 *  - overview indicator (top center, only in the overview): "Overview · V return · Z X zoom · T G tilt", so the
 *    way back is always on screen (user control and freedom);
 *  - district labels over the five districts and a "You" marker over the player, only in the overview: the
 *    elevated view then answers "where am I, what is around me" without the full map (11F);
 *  - limit feedback ('camera:limit'): a short message when Z/X/T/G is held against a limit ("Farthest view ·
 *    press V for the overview"), so a key that "does nothing" explains itself;
 *  - a one-time camera tip ~10 s into the first session (persisted), naming Z/X, T/G, V and C.
 * Labels are laid out without overlaps (labelLayout) and avoid HUD panels; their DOM is written only when a
 * label moves by ≥ 0.5 px or its visibility changes.
 */
export class CameraHud {
  /**
   * @param {object} opts
   * @param {import('./HUD.js').HUD} opts.hud
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {import('three').Camera} opts.camera
   * @param {HTMLElement} opts.viewport
   * @param {{ position: { x: number, y: number, z: number } }} opts.player
   * @param {Record<string, string[]>} opts.bindings
   * @param {{ hasFlag: (f: string) => boolean, setFlag: (f: string) => boolean }} [opts.progress] one-time tip flag
   * @param {() => boolean} [opts.isTutorialActive] no separate camera tip while the tutorial teaches the keys
   */
  constructor ({ hud, events, camera, viewport, player, bindings, progress = null, isTutorialActive = () => false }) {
    this.isTutorialActive = isTutorialActive
    this.hud = hud
    this.events = events
    this.progress = progress
    this._tipTimer = TIP_DELAY
    this.limit = el('div', 'camera-limit')
    this.limit.setAttribute('role', 'status')
    this.limit.hidden = true
    this._limitLife = 0
    this.camera = camera
    this.viewport = viewport
    this.player = player
    this.overview = false

    this.indicator = el('div', 'camera-indicator')
    this.indicator.hidden = true
    this.indicator.setAttribute('role', 'status')
    const part = (action, text) => {
      const p = el('span', 'camera-indicator__part')
      p.append(...keyCapsFor(bindings, action), document.createTextNode(' ' + text))
      return p
    }
    const zoom = el('span', 'camera-indicator__part')
    zoom.append(...keyCapsFor(bindings, 'zoomIn'), ...keyCapsFor(bindings, 'zoomOut'), document.createTextNode(' zoom'))
    const tilt = el('span', 'camera-indicator__part')
    tilt.append(...keyCapsFor(bindings, 'tiltUp'), ...keyCapsFor(bindings, 'tiltDown'), document.createTextNode(' tilt'))
    const title = el('strong', 'camera-indicator__title')
    title.append(iconSvg('pin', 'fy-icon'), document.createTextNode(' Overview'))
    this.indicator.append(title, part('overview', 'return to your view'), zoom, tilt)

    this.labelLayer = el('div', 'overview-labels')
    this.labels = Object.keys(DISTRICTS).map((zone) => this._label(zone, ZONES[zone].name, ZONES[zone].icon, new Vector3(), 'district'))
    this.you = this._label('hub', 'You', 'pin', new Vector3(), 'you')
    this.labels.push(this.you)
    this.labelLayer.hidden = true
    hud.el.prepend(this.labelLayer) // under every HUD panel
    hud.el.append(this.indicator, this.limit)

    this._offs = [
      events.on('camera:mode', ({ mode }) => this.setOverview(mode === 'overview')),
      events.on('camera:limit', ({ kind }) => this.showLimit(kind)),
      events.on('nav:zone', ({ zone }) => { this.you.el.dataset.zone = zone })
    ]
  }

  setOverview (on) {
    this.overview = on
    this.indicator.hidden = !on
    this.labelLayer.hidden = !on
    this.hud.el.classList.toggle('is-overview', on)
    this._obstacles = null
  }

  /** A held camera key met its limit: say so briefly. */
  showLimit (kind) {
    const text = LIMIT_TEXT[this.overview ? 'overview' : 'normal'][kind]
    if (!text) return
    this.limit.replaceChildren(iconSvg('arrow', 'fy-icon camera-limit__icon'), el('span', '', text))
    this.limit.dataset.kind = kind
    this.limit.hidden = false
    this._limitLife = LIMIT_TIME
  }

  /** @param {number} dt */
  update (dt) {
    if (this._limitLife > 0 && (this._limitLife -= dt) <= 0) this.limit.hidden = true
    if (this.progress && this._tipTimer > 0 && !this.isTutorialActive() && (this._tipTimer -= dt) <= 0 && this.progress.setFlag('tip:camera')) {
      this.events.emit('hud:toast', { title: 'Camera', text: 'Z/X zoom · T/G tilt · V overview of the campus · C reset', kind: 'info', duration: 7 })
    }
    if (!this.overview) return
    const w = this.viewport.clientWidth
    const h = this.viewport.clientHeight
    const px = this.player.position.x
    const pz = this.player.position.z
    this.you.at.set(px, this.player.position.y + YOU_HEIGHT, pz)
    for (const l of this.labels) {
      if (l.kind !== 'district') continue
      const [x0, z0, x1, z1] = DISTRICTS[l.id]
      const inside = px >= x0 && px <= x1 && pz >= z0 && pz <= z1
      l.at.set(inside ? (x0 + x1) / 2 : Math.min(x1, Math.max(x0, px)), LABEL_Y, inside ? (z0 + z1) / 2 : Math.min(z1, Math.max(z0, pz)))
    }
    const items = []
    for (const l of this.labels) {
      _v.copy(l.at).project(this.camera)
      if (_v.z > 1 || Math.abs(_v.x) > 1.05 || Math.abs(_v.y) > 1.05) { l.onScreen = false; continue }
      l.onScreen = true
      if (!l.w) { l.el.hidden = false; l.w = l.el.offsetWidth; l.h = l.el.offsetHeight }
      items.push({ id: l.id, x: (_v.x * 0.5 + 0.5) * w, y: (-_v.y * 0.5 + 0.5) * h, w: l.w, h: l.h, priority: l.kind === 'you' ? 2 : 1 })
    }
    if (!this._obstacles || (this._obsTimer = (this._obsTimer ?? 0) - 1) <= 0) { this._obstacles = hudObstacles(this.labelLayer); this._obsTimer = 15 }
    const placed = layoutLabels(items, { obstacles: this._obstacles })
    for (const l of this.labels) {
      const p = l.onScreen ? placed.get(l.id) : null
      // Stacked out of the view (pushed up past the top edge): hide rather than show a clipped label.
      const visible = !!p?.visible && p.y - l.h >= 0 && p.y <= h && p.x - l.w / 2 >= 0 && p.x + l.w / 2 <= w
      if (l.el.hidden === visible) l.el.hidden = !visible
      if (!visible) continue
      if (Math.abs(p.x - l.x) >= 0.5 || Math.abs(p.y - l.y) >= 0.5) {
        l.x = p.x
        l.y = p.y
        l.el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`
      }
    }
  }

  dispose () {
    this._offs.forEach((off) => off())
    this.indicator.remove()
    this.limit.remove()
    this.labelLayer.remove()
    this.hud.el.classList.remove('is-overview')
  }

  /** @private */
  _label (zone, text, icon, at, kind) {
    const node = el('div', `overview-label overview-label--${kind}`)
    node.dataset.zone = zone
    node.hidden = true
    node.append(iconSvg(icon, 'fy-icon'), el('span', '', text))
    this.labelLayer.append(node)
    return { id: kind === 'you' ? 'you' : zone, el: node, at, kind, w: 0, h: 0, x: -1, y: -1, onScreen: false }
  }
}
