import { CanvasTexture, Color, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, SRGBColorSpace } from 'three'
import { drawIcon } from '../ui/icons.js'
import { ATLAS_W, buildSignGeometry, packAtlas, signFaces } from './signLayout.js'

const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif' // --fy-font-sans: system fonts, nothing to download
const TEXT = '#f2f6fc'
const MUTED = '#b9c6d9'
const BG = '#0b1322'

/**
 * Renders every sign face (content/signage.js) as text on ONE canvas texture atlas, mapped onto ONE
 * merged mesh: all campus signage costs a single draw call.
 *
 * CG CONCEPT: Texture atlas + text as a texture.
 * WebGL can't draw text, so each sign is painted with the 2D canvas API (system fonts, vector pictograms)
 * into its own rectangle of one large texture. Every sign quad's UV coordinates point at its rectangle,
 * so one material and one draw call cover ~40 signs. Mipmaps + anisotropic filtering keep the letters
 * clean at a distance and at grazing angles. The material is unlit (MeshBasicMaterial) and kept a little
 * under the bloom threshold so text stays crisp instead of glowing into mush.
 */
export class SignRenderer {
  /**
   * @param {object} opts
   * @param {import('three').Scene} opts.scene
   * @param {typeof import('../content/signage.js').SIGNS} opts.signs
   * @param {Record<string, number>} opts.colors zone → color (hex)
   * @param {number} [opts.anisotropy]
   * @param {number} [opts.brightness] linear multiplier (stays below the bloom knee)
   */
  constructor ({ scene, signs, colors, anisotropy = 8, brightness = 0.82 }) {
    this.colors = Object.fromEntries(Object.entries(colors).map(([k, v]) => [k, '#' + new Color(v).getHexString()]))
    this.faces = signFaces(signs)
    const { canvas, rects } = this._paint()
    this.canvas = canvas
    this.texture = new CanvasTexture(canvas)
    this.texture.colorSpace = SRGBColorSpace
    this.texture.anisotropy = anisotropy
    this.texture.minFilter = LinearMipmapLinearFilter
    this.material = new MeshBasicMaterial({ map: this.texture, color: new Color(brightness, brightness, brightness) })
    this.mesh = new Mesh(buildSignGeometry(this.faces, rects, canvas.width, canvas.height), this.material)
    this.mesh.name = 'signs'
    this.mesh.matrixAutoUpdate = false
    this.mesh.updateMatrix()
    scene.add(this.mesh)
  }

  /** Number of sign faces (front + back). */
  get count () {
    return this.faces.length
  }

  dispose () {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.material.dispose()
    this.texture.dispose()
  }

  /** Packs every face into the atlas (shrinking the scale until it fits) and paints it. @private */
  _paint () {
    let scale = 1
    let packed = null
    while (!(packed = packAtlas(this.faces, scale)) && scale > 0.4) scale *= 0.97
    const canvas = document.createElement('canvas')
    canvas.width = ATLAS_W
    canvas.height = packed.height
    const ctx = canvas.getContext('2d')
    this.faces.forEach((f, i) => {
      if (f.sameAs !== null) return // painted once, shared with an identical face
      const r = packed.rects[i]
      ctx.save()
      ctx.translate(r.x, r.y)
      ctx.beginPath()
      ctx.rect(0, 0, r.w, r.h)
      ctx.clip()
      this._drawFace(ctx, f, r.w, r.h)
      ctx.restore()
    })
    for (const f of this.faces) if (f.sameAs !== null) f.renderedTitleEm = this.faces[f.sameAs].renderedTitleEm
    return { canvas, rects: packed.rects }
  }

  /** @private */
  _drawFace (ctx, f, W, H) {
    const c = f.content
    const zoneColor = this.colors[c.zone] ?? this.colors.neutral
    ctx.fillStyle = BG
    ctx.fillRect(0, 0, W, H)
    const bar = Math.max(4, H * 0.045)
    ctx.fillStyle = zoneColor
    ctx.fillRect(0, 0, bar, H) // accent bar (district color; the pictogram carries the same meaning)
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'
    ctx.lineWidth = Math.max(2, H * 0.012)
    ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, W - ctx.lineWidth, H - ctx.lineWidth)
    if (c.rows) return this._drawDirectory(ctx, f, W, H, bar, zoneColor)
    if (f.stacked) {
      // Tall panel (exit signs): arrow + pictogram centered on top, the words below — like street signage.
      const pad = H * 0.08
      const box = H * 0.3
      const n = f.arrow !== null ? 2 : 1
      let x = (W - (box * n + pad * (n - 1))) / 2
      if (f.arrow !== null) {
        drawArrow(ctx, x, pad, box, f.arrow)
        x += box + pad
      }
      drawIcon(ctx, c.icon, x + box * 0.06, pad + box * 0.06, box * 0.88, zoneColor)
      const tx = bar + pad * 1.4
      f.renderedTitleEm = textBlock(ctx, c.title, c.text, tx, pad + box, W - tx - pad, H - pad * 2 - box, f.titlePx) / f.ppm
      return
    }
    // Pictogram and arrow scale with the title (not the panel), so tall panels keep room for the words.
    const pad = Math.min(H * 0.14, f.titlePx * 0.45)
    let x = bar + pad * 0.9
    const box = Math.min(H - pad * 2, f.titlePx * 2)
    const top = (H - box) / 2
    if (f.arrow !== null) {
      drawArrow(ctx, x, top, box, f.arrow)
      x += box + pad * 0.7
    }
    drawIcon(ctx, c.icon, x, top + box * 0.08, box * 0.84, zoneColor)
    x += box * 0.84 + pad * 0.8
    f.renderedTitleEm = textBlock(ctx, c.title, c.text, x, 0, W - x - pad, H, f.titlePx) / f.ppm
  }

  /** "You are here" directory: header + one row per destination. @private */
  _drawDirectory (ctx, f, W, H, bar, zoneColor) {
    const c = f.content
    const headH = H * 0.26
    const pad = headH * 0.16
    drawIcon(ctx, c.icon, bar + pad, pad, headH - pad * 2, zoneColor)
    const hx = bar + headH + pad * 0.4
    textBlock(ctx, c.title, c.badge ?? '', hx, 0, W - hx - pad, headH, headH * 0.46, zoneColor)
    ctx.fillStyle = 'rgba(255,255,255,0.14)'
    ctx.fillRect(bar, headH, W - bar, Math.max(2, H * 0.006))
    const rowH = (H - headH) / c.rows.length
    c.rows.forEach((row, i) => {
      const y = headH + rowH * i
      const rp = rowH * 0.16
      const box = rowH - rp * 2
      let x = bar + pad
      drawArrow(ctx, x, y + rp, box, f.rowArrows[i])
      x += box + rp
      drawIcon(ctx, row.icon, x, y + rp + box * 0.1, box * 0.8, this.colors[row.zone])
      x += box * 0.8 + rp * 1.1
      const em = textBlock(ctx, row.title, row.text, x, y, W - x - pad, rowH, rowH * 0.44) / f.ppm
      f.renderedTitleEm = Math.min(f.renderedTitleEm ?? Infinity, em)
    })
  }
}

/**
 * Title (bold) above a muted description, fitted to the width: a long title or description wraps onto
 * two lines rather than shrinking below 85 % (an ellipsis is the last resort).
 * @returns {number} title size (px)
 */
function textBlock (ctx, title, text, x, y, maxW, H, titlePx, textColor = MUTED) {
  ctx.textBaseline = 'alphabetic'
  let lines = [title]
  let tPx = fitFont(ctx, title, 700, titlePx, maxW)
  if (tPx < titlePx * 0.85 && title.includes(' ')) {
    const words = title.split(' ')
    let best = null
    for (let i = 1; i < words.length; i++) {
      const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')]
      const px = Math.min(...pair.map((l) => fitFont(ctx, l, 700, titlePx * 0.82, maxW)))
      if (!best || px > best.px) best = { pair, px }
    }
    if (best.px > tPx) { lines = best.pair; tPx = best.px }
  }
  // Description: one line if it fits at ≥ 85 %, otherwise two lines (when the panel has the height).
  const dTarget = Math.min(titlePx * 0.6, tPx * 0.72)
  let dPx = text ? fitFont(ctx, text, 500, dTarget, maxW) : 0
  let dLines = text ? [text] : []
  if (text && dPx < dTarget * 0.85 && text.includes(' ')) {
    const words = text.split(' ')
    let best = null
    for (let i = 1; i < words.length; i++) {
      const pair = [words.slice(0, i).join(' '), words.slice(i).join(' ')]
      const px = Math.min(...pair.map((l) => fitFont(ctx, l, 500, dTarget * 0.9, maxW)))
      if (!best || px > best.px) best = { pair, px }
    }
    const room = H * 0.9 - (tPx * 1.02 * lines.length + tPx * 0.22)
    const px = Math.min(best.px, room / 2.1)
    if (px > dPx) { dLines = best.pair; dPx = px }
  }
  const gap = tPx * 0.22
  const lineH = tPx * 1.02
  const dLineH = dPx * 1.08
  const block = lineH * (lines.length - 1) + tPx * 0.95 + (text ? gap + dLineH * (dLines.length - 1) + dPx * 0.95 : 0)
  let base = y + (H - block) / 2 + tPx * 0.8
  ctx.font = `700 ${tPx}px ${FONT}`
  ctx.fillStyle = TEXT
  lines.forEach((l, i) => ctx.fillText(l, x, base + i * lineH))
  base += lineH * (lines.length - 1)
  if (!text) return tPx
  base += gap + dPx * 0.95
  ctx.font = `500 ${dPx}px ${FONT}`
  ctx.fillStyle = textColor
  dLines.forEach((l, i) => ctx.fillText(ellipsize(ctx, l, maxW), x, base + i * dLineH))
  return tPx
}

function fitFont (ctx, text, weight, px, maxW) {
  ctx.font = `${weight} ${px}px ${FONT}`
  const w = ctx.measureText(text).width
  return w <= maxW ? px : Math.max(px * 0.72, px * (maxW / w))
}

function ellipsize (ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text
  let t = text
  while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1)
  return t + '…'
}

/** Arrow in a ring (white): direction is shape, not color. */
function drawArrow (ctx, x, y, size, angle) {
  ctx.save()
  ctx.strokeStyle = TEXT
  ctx.lineWidth = size * 0.07
  ctx.beginPath()
  ctx.arc(x + size / 2, y + size / 2, size / 2 - ctx.lineWidth, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
  drawIcon(ctx, 'arrow', x + size * 0.17, y + size * 0.17, size * 0.66, TEXT, angle)
}
