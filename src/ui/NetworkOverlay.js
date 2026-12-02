import { Vector3 } from 'three'
import { keyLabel } from '../content/controls.js'
import { PACKET_LOOK } from '../visuals/PacketRenderer.js'
import { el } from './panels/Panel.js'

const _v = new Vector3()
const nf = new Intl.NumberFormat('en-US')

/** Legend rows: packet look key → meaning. */
const LEGEND = [
  ['request', 'Request from a user'],
  ['response', 'Successful response'],
  ['data', 'Server ↔ database / storage'],
  ['error', 'Error response (a backend is down)'],
  ['dropped', 'Blocked / lost (red burst)'],
  ['probe', 'Your test request (F)'],
  ['https', 'Firewall: legitimate HTTPS'],
  ['ssh', 'Firewall: admin SSH'],
  ['scan', 'Attack: port scan'],
  ['brute', 'Attack: SSH brute force'],
  ['dbprobe', 'Attack: database probe']
]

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
    const ul = el('ul')
    for (const [key, text] of LEGEND) {
      const li = el('li')
      const dot = el('span', 'net-legend__dot')
      dot.style.background = `#${PACKET_LOOK[key].color.toString(16).padStart(6, '0')}`
      li.append(dot, document.createTextNode(text))
      ul.append(li)
    }
    this.legend.append(ul, el('p', 'net-legend__note', 'Each dot stands for about 150 requests. Attacks are drawn slightly larger.'))
    const keys = (bindings.toggleNetworkView ?? []).map(keyLabel).join('/')
    this.legend.append(el('p', 'net-legend__hint', `[${keys}] hide`))
    this.el.append(this.legend)
    parent.append(this.el)
  }

  /** @param {boolean} visible */
  setVisible (visible) {
    this.visible = visible
    this.el.hidden = !visible
    this._timer = 0
  }

  toggle () {
    this.setVisible(!this.visible)
    return this.visible
  }

  /** Repositions labels every frame; refreshes their text a few times per second. @param {number} dt */
  update (dt) {
    if (!this.visible) return
    const w = this.viewport.clientWidth
    const h = this.viewport.clientHeight
    this._timer -= dt
    const refresh = this._timer <= 0
    if (refresh) this._timer = 1 / this.config.refreshHz
    const cam = this.camera.position
    for (const l of this.labels) {
      const dist = cam.distanceTo(l.position)
      _v.copy(l.position).project(this.camera)
      const onScreen = _v.z < 1 && _v.x > -1.1 && _v.x < 1.1 && _v.y > -1.1 && _v.y < 1.1 && dist < this.config.maxDistance
      l.node.hidden = !onScreen
      if (!onScreen) continue
      const x = ((_v.x + 1) / 2) * w
      const y = ((1 - _v.y) / 2) * h
      // Nearer labels are larger and more opaque, so the closest component reads first.
      const k = Math.max(0.55, Math.min(1, 18 / dist))
      l.node.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${k.toFixed(2)})`
      l.node.style.opacity = (0.45 + 0.55 * k).toFixed(2)
      if (refresh) {
        const d = this.describe(l.id)
        l.state.textContent = d ? d.text : ''
        l.node.dataset.look = d ? d.look : 'neutral'
      }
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
