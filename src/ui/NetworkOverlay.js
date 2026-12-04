import { Vector3 } from 'three'
import { keyLabel } from '../content/controls.js'
import { NETWORK_NOTE } from '../content/infrastructure.js'
import { PACKET_LOOK } from '../visuals/PacketRenderer.js'
import { packetColor, paletteMode } from '../visuals/statusColors.js'
import { el } from './panels/Panel.js'
import { keyCap } from './components.js'
import { layoutLabels } from './labelLayout.js'

const _v = new Vector3()
const nf = new Intl.NumberFormat('en-US')

/**
 * Legend groups (≤ 6 rows each, audit L3). Each row = shape + color + words; shapes match the world:
 * ◆ normal packet, ▲ attack (drawn larger), ✕ blocked burst.
 */
const LEGEND = [
  ['Web traffic', [
    ['request', '◆', 'Request from a user'],
    ['response', '◆', 'Successful response'],
    ['data', '◆', 'Server ↔ database / storage'],
    ['error', '◆', 'Error response'],
    ['probe', '◆', 'Your test request (F)'],
    ['dropped', '✕', 'Blocked or lost']
  ]],
  ['Firewall traffic', [
    ['https', '◆', 'Legitimate HTTPS'],
    ['ssh', '◆', 'Admin SSH'],
    ['scan', '▲', 'Attack: port scan'],
    ['brute', '▲', 'Attack: SSH brute force'],
    ['dbprobe', '▲', 'Attack: database probe']
  ]]
]
const MIN_SCALE = 0.85 // labels never shrink below ~12 px (audit R3)

/**
 * The network view (A): HTML labels pinned over every network node (name, live state, requests/s)
 * plus a color legend for the packets. Part of the HUD, so it hides with it.
 *
 * CG CONCEPT: Projecting 3D points to the screen.
 * `vector.project(camera)` applies the view and projection matrices and the perspective divide,
 * giving normalized device coordinates (NDC): x, y ∈ [−1, 1] across the viewport and z ∈ [−1, 1]
 * between the near and far planes. Screen pixels are then x_px = (x + 1)/2 · width and
 * y_px = (1 − y)/2 · height (screen y grows downward). Points with z > 1 are behind the camera and are
 * hidden. HTML labels stay crisp at any resolution, unlike text drawn into a texture.
 */
export class NetworkOverlay {
  /**
   * @param {object} opts
   * @param {HTMLElement} opts.parent the HUD element
   * @param {import('three').Camera} opts.camera
   * @param {HTMLElement} opts.viewport the canvas (for its size)
   * @param {{ id: string, label: string, position: Vector3 }[]} opts.nodes
   * @param {(id: string) => { look: string, text: string } | null} opts.describe live state per node
   * @param {Record<string, string[]>} opts.bindings
   * @param {{ maxDistance: number, refreshHz: number }} opts.config
   */
  constructor ({ parent, camera, viewport, nodes, describe, bindings, config }) {
    this.camera = camera
    this.viewport = viewport
    this.describe = describe
    this.config = config
    this.visible = false
    this._timer = 0

    this.el = el('div', 'net-overlay')
    this.el.hidden = true
    this.labels = nodes.map((n) => {
      const node = el('div', 'net-label')
      const name = el('strong', 'net-label__name', n.label)
      const state = el('span', 'net-label__state')
      node.append(name, state)
      this.el.append(node)
      return { ...n, node, state }
    })

    this.legend = el('aside', 'net-legend')
    this.legend.setAttribute('aria-label', 'Network view legend')
    this.legend.append(el('h2', 'net-legend__title', 'Network view'))
    const groups = el('div', 'net-legend__groups')
    for (const [title, rows] of LEGEND) {
      const group = el('section', 'net-legend__group')
      group.append(el('h3', 'net-legend__group-title', title))
      const ul = el('ul')
      for (const [key, shape, text] of rows) {
        const li = el('li')
        const mark = el('span', 'net-legend__mark', shape)
        mark.dataset.packet = key // colored on show: follows Settings → Colour vision (11G.6)
        mark.setAttribute('aria-hidden', 'true')
        li.append(mark, document.createTextNode(text))
        ul.append(li)
      }
      group.append(ul)
      groups.append(group)
    }
    this.legend.append(groups, el('p', 'net-legend__note', NETWORK_NOTE))
    const hint = el('p', 'net-legend__hint')
    for (const k of (bindings.toggleNetworkView ?? []).map(keyLabel)) hint.append(keyCap(k))
    hint.append(document.createTextNode(' hide'))
    this.legend.append(hint)
    this.el.append(this.legend)
    parent.append(this.el)
  }

  /** @param {boolean} visible */
  setVisible (visible) {
    this.visible = visible
    this.el.hidden = !visible
    this._timer = 0
    if (visible) this._colorLegend()
  }

  /** Legend marks in the current colour-vision palette (on show and when the setting changes). @private */
  _colorLegend () {
    this._palette = paletteMode()
    for (const m of this.legend.querySelectorAll('[data-packet]')) {
      m.style.color = `#${packetColor(m.dataset.packet, PACKET_LOOK[m.dataset.packet].color).toString(16).padStart(6, '0')}`
    }
  }

  toggle () {
    this.setVisible(!this.visible)
    return this.visible
  }

  /** Repositions labels every frame; refreshes their text a few times per second. @param {number} dt */
  update (dt) {
    if (!this.visible) return
    if (this._palette !== paletteMode()) this._colorLegend()
    const w = this.viewport.clientWidth
    const h = this.viewport.clientHeight
    this._timer -= dt
    const refresh = this._timer <= 0
    if (refresh) this._timer = 1 / this.config.refreshHz
    const cam = this.camera.position
    const items = []
    for (const l of this.labels) {
      const dist = cam.distanceTo(l.position)
      _v.copy(l.position).project(this.camera)
      const onScreen = _v.z < 1 && _v.x > -1.1 && _v.x < 1.1 && _v.y > -1.1 && _v.y < 1.1 && dist < this.config.maxDistance
      l.onScreen = onScreen
      if (!onScreen) { l.node.hidden = true; continue }
      if (refresh) {
        const d = this.describe(l.id)
        l.state.textContent = d ? d.text : ''
        l.node.dataset.look = d ? d.look : 'neutral'
      }
      // Nearer labels are a little larger and more opaque, so the closest component reads first.
      l.k = Math.max(MIN_SCALE, Math.min(1, 18 / dist))
      if (refresh || !l.w) { l.node.hidden = false; l.w = l.node.offsetWidth; l.h = l.node.offsetHeight }
      items.push({ id: l.id, x: ((_v.x + 1) / 2) * w, y: ((1 - _v.y) / 2) * h, w: l.w * l.k, h: l.h * l.k, priority: -dist })
    }
    // No overlaps (audit R3): nearer labels win; others stack upward or hide.
    if (refresh || !this._obstacles) this._obstacles = hudObstacles(this.el)
    const placed = layoutLabels(items, { obstacles: this._obstacles })
    for (const l of this.labels) {
      if (!l.onScreen) continue
      const p = placed.get(l.id)
      l.node.hidden = !p.visible
      if (!p.visible) continue
      l.node.style.transform = `translate(-50%, -100%) translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) scale(${l.k.toFixed(2)})`
      l.node.style.opacity = (0.7 + 0.3 * l.k).toFixed(2)
    }
  }

  dispose () {
    this.el.remove()
  }
}

/** Formats requests/s for labels. */
export function formatRps (rps) {
  return `${nf.format(Math.round(rps))} req/s`
}

/** Screen rects of the HUD panels that are showing (labels must not hide under them). */
export function hudObstacles (overlayEl) {
  const hud = overlayEl.closest('.hud')
  if (!hud) return []
  return [...hud.querySelectorAll('.hud-objectives, .hud-status__card, .hud-zone-banner, .camera-indicator, .resource-card, .net-legend, .hud-actionbar, .hud-toasts, .hud-strip, .minimap, .tutorial-card')]
    .filter((n) => !n.hidden && !n.closest('[hidden]') && n.offsetWidth)
    .map((n) => n.getBoundingClientRect())
}
