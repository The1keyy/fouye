import { Vector3 } from 'three'
import { buildMapModel, mapTransform } from './map/mapModel.js'
import { drawDynamic, drawStatic } from './map/mapPainter.js'
import { el } from './panels/Panel.js'

const SIZE = 176 // CSS px (square)
const VIEW = 64 // meters across
const LAYER_SCALE = 4 // static layer resolution (px per meter, before devicePixelRatio)
const UPDATE_HZ = 15
const _f = new Vector3()

/**
 * Minimap (Phase 11F, top of the HUD status column): north-up, centered on the player. The campus layers are
 * drawn ONCE into an offscreen canvas from the map model (world colliders, districts, walkable paths,
 * destinations); each update only blits the window around the player and draws the route, the destination
 * flag and the player arrow. No 3D render pass, ≤ 15 updates/s, and only when something moved.
 *
 * CG CONCEPT: 2D raster compositing (blitting) instead of a second 3D render.
 * The expensive part (hundreds of rectangles, paths, icons) is rasterized once into an offscreen bitmap; per
 * frame, `drawImage` copies a sub-rectangle of it (a single textured blit) and a few paths are drawn on top.
 */
export class Minimap {
  /**
   * @param {object} opts
   * @param {import('./HUD.js').HUD} opts.hud
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {{ position: Vector3, orientation: import('three').Quaternion }} opts.player the PlayerController
   * @param {{ colliders: object[] }} opts.collision
   * @param {object[]} opts.terminals world terminal anchors
   * @param {number} opts.platformSize
   * @param {() => boolean} [opts.isVisible] Settings → Show minimap
   */
  constructor ({ hud, events, player, collision, terminals, platformSize, isVisible = () => true }) {
    this.player = player
    this.isVisible = isVisible
    this.model = buildMapModel({ colliders: collision.colliders, terminals, platformSize })
    this.dpr = Math.min(2, globalThis.devicePixelRatio || 1)

    this.el = el('figure', 'minimap')
    this.el.setAttribute('aria-label', 'Minimap: you are the white arrow; north is up')
    this.canvas = document.createElement('canvas')
    this.canvas.width = this.canvas.height = SIZE * this.dpr
    this.canvas.className = 'minimap__canvas'
    this.canvas.setAttribute('aria-hidden', 'true')
    const north = el('span', 'minimap__north', 'N')
    north.setAttribute('aria-hidden', 'true')
    this.el.append(this.canvas, north) // the status card right below says "You are here: <zone>"
    hud.status.prepend(this.el)
    this.ctx = this.canvas.getContext('2d')

    // Static layer: the whole platform, once.
    const side = Math.ceil(platformSize * LAYER_SCALE * this.dpr)
    this.layer = document.createElement('canvas')
    this.layer.width = this.layer.height = side
    this.layerT = mapTransform({ cx: 0, cz: 0, scale: side / platformSize, w: side, h: side })
    drawStatic(this.layer.getContext('2d'), this.model, this.layerT, { destinations: true, terminals: true, iconScale: this.dpr * 1.1 })

    this.route = null
    this._timer = 0
    this._last = ''
    this._offs = [
      events.on('nav:route', (r) => { this.route = r }) // the redraw key below notices real changes only
    ]
  }

  /** @param {number} dt */
  update (dt) {
    const show = this.isVisible()
    if (this.el.hidden === show) this.el.hidden = !show
    if (!show) return
    this._timer -= dt
    if (this._timer > 0) return
    this._timer = 1 / UPDATE_HZ
    const p = this.player.position
    _f.set(0, 0, -1).applyQuaternion(this.player.orientation)
    const heading = Math.atan2(_f.x, -_f.z) // 0 = north, clockwise positive
    const r = this.route
    const key = `${p.x.toFixed(1)}|${p.z.toFixed(1)}|${heading.toFixed(2)}|${r?.id ?? ''}|${r ? r.points.length + ':' + r.points[1]?.join(',') : ''}`
    if (key === this._last) return
    this._last = key
    this.draw(p.x, p.z, heading)
  }

  /** Renders the window around (x, z). Public for tests and the replay of a frozen frame. */
  draw (x, z, heading) {
    const c = this.ctx
    const px = SIZE * this.dpr
    const lt = this.layerT
    const [sx, sy] = lt.toPx(x - VIEW / 2, z - VIEW / 2)
    const sw = VIEW * lt.scale
    c.fillStyle = '#05070d'
    c.fillRect(0, 0, px, px)
    c.drawImage(this.layer, sx, sy, sw, sw, 0, 0, px, px)
    const T = mapTransform({ cx: x, cz: z, scale: px / VIEW, w: px, h: px })
    const r = this.route
    drawDynamic(c, T, { player: { x, z, heading }, route: r?.points ?? null, target: r?.target ?? null, zone: r?.zone, scale: this.dpr })
  }

  dispose () {
    this._offs.forEach((off) => off())
    this.el.remove()
  }
}
