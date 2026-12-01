import { ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, RGBAFormat, SRGBColorSpace } from 'three'

/**
 * Procedural texture atlas for the player's painted surfaces: skin with tattoos, plus the
 * bandana's paisley fabric. Generated in code (no image files) into a pixel buffer, then uploaded
 * as a DataTexture, so it also works in Node tests.
 *
 * CG CONCEPT: Texture atlas + UV mapping.
 * Many parts share ONE texture: each part's (u, t) surface coordinates are squeezed into its own
 * rectangle ("region") of the atlas (utils/lowpoly.js → bake(..., uvRect)). One material and one
 * texture can then paint the whole skin, so draw calls stay low. Sculpted parts use the ring
 * convention u = 0.25 front, 0.75 back, so designs are placed by body direction.
 *
 * CG CONCEPT: Rasterization with anti-aliasing (software).
 * Strokes are drawn by stamping discs along a path. Each pixel's coverage is
 * clamp(radius + 0.5 − distance, 0, 1), a 1-pixel soft edge, and the ink is blended
 * `color = lerp(color, ink, coverage · opacity)`. This is the same coverage idea GPUs use for
 * anti-aliased lines, done by hand.
 */

/** Atlas regions [u0, v0, u1, v1]. v = 0 is the bottom of a part (sculpt t = 0). */
export const ATLAS_REGIONS = {
  torso: [0, 0, 1, 0.5], // wraps around the body: u 0.25 = chest, 0.75 = back
  upperArmL: [0, 0.5, 0.25, 0.75], // v: 0 = elbow, 1 = shoulder
  upperArmR: [0.25, 0.5, 0.5, 0.75],
  forearmL: [0.5, 0.5, 0.75, 0.75], // v: 0 = wrist, 1 = elbow
  forearmR: [0.75, 0.5, 1, 0.75],
  bandana: [0, 0.75, 0.5, 0.875],
  plain: [0.62, 0.82, 0.7, 0.9] // clean skin (face, neck, hands)
}

/**
 * @param {object} palette sRGB hex colors: skin, ink, inkAccent, bandana, bandanaPattern, bandanaDark
 * @param {number} [size=1024]
 * @returns {DataTexture}
 */
export function createTattooAtlas (palette, size = 1024) {
  const painter = new Painter(size, palette.skin)
  const ink = hexRgb(palette.ink)
  const red = hexRgb(palette.inkAccent)

  paintTorso(painter.region(ATLAS_REGIONS.torso, true), ink, red)
  paintUpperArm(painter.region(ATLAS_REGIONS.upperArmL, true), ink, red, -1)
  paintUpperArm(painter.region(ATLAS_REGIONS.upperArmR, true), ink, red, 1)
  paintForearm(painter.region(ATLAS_REGIONS.forearmL, true), ink, -1)
  paintForearm(painter.region(ATLAS_REGIONS.forearmR, true), ink, 1)
  paintBandana(painter.region(ATLAS_REGIONS.bandana, true), palette)

  const texture = new DataTexture(painter.data, size, size, RGBAFormat)
  texture.colorSpace = SRGBColorSpace // painted in sRGB like any image
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping
  texture.magFilter = LinearFilter
  texture.minFilter = LinearMipmapLinearFilter // mipmaps keep the ink crisp, not shimmering, at a distance
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}

/* ---------------- designs ---------------- */

function paintTorso (r, ink, red) {
  // --- Chest: spread wings from the sternum to the collarbones, with feather strokes ---
  for (const s of [-1, 1]) {
    const arc = bezier([0.25 + s * 0.012, 0.64], [0.25 + s * 0.06, 0.7], [0.25 + s * 0.11, 0.92], [0.25 + s * 0.175, 0.86], 40)
    r.stroke(arc, 4.5, ink)
    r.stroke(bezier([0.25 + s * 0.02, 0.62], [0.25 + s * 0.07, 0.66], [0.25 + s * 0.12, 0.8], [0.25 + s * 0.17, 0.79], 30), 3, ink)
    for (let i = 0; i < 7; i++) { // feathers hanging from the wing edge
      const [fu, fv] = arc[8 + i * 4]
      const len = 0.05 + 0.012 * i
      r.stroke(bezier([fu, fv], [fu + s * 0.01, fv - len * 0.5], [fu + s * 0.03, fv - len], [fu + s * 0.035, fv - len * 1.1], 12), 3, ink)
    }
  }
  // Arched banner under the collarbones with ornamental dashes.
  const top = bezier([0.17, 0.93], [0.21, 0.97], [0.29, 0.97], [0.33, 0.93], 30)
  const bottom = bezier([0.175, 0.9], [0.21, 0.94], [0.29, 0.94], [0.325, 0.9], 30)
  r.stroke(top, 2.5, ink)
  r.stroke(bottom, 2.5, ink)
  for (let i = 3; i < 28; i += 2) {
    const [u1, v1] = top[i]
    const [u2, v2] = bottom[i]
    r.stroke([[u1 + (u2 - u1) * 0.3, v1 + (v2 - v1) * 0.3], [u1 + (u2 - u1) * 0.7, v1 + (v2 - v1) * 0.7]], 2.2, ink)
  }

  // --- Ribs / obliques: circuit traces with nodes ---
  for (const [u, dir] of [[0.11, -1], [0.39, 1]]) {
    for (let k = 0; k < 3; k++) {
      const x = u + dir * k * 0.012
      const y0 = 0.08 + k * 0.05
      const path = [[x, y0], [x, 0.3 + k * 0.04], [x + dir * 0.025, 0.36 + k * 0.04], [x + dir * 0.025, 0.5 + k * 0.03]]
      r.stroke(path, 2.6, ink)
      r.ring(path[3][0], path[3][1], 6, 2.2, ink)
      r.dot(path[0][0], path[0][1], 3.5, ink)
    }
  }

  // --- Back: a cloud between the shoulder blades with circuit "roots" down the spine ---
  const cu = 0.75
  const cv = 0.76
  r.stroke(arcPoints(cu - 0.035, cv, 0.03, 0.08, Math.PI * 0.95, Math.PI * 2.05), 4, ink)
  r.stroke(arcPoints(cu, cv + 0.035, 0.042, 0.11, Math.PI * 0.05, Math.PI * 0.95), 4, ink)
  r.stroke(arcPoints(cu + 0.04, cv, 0.03, 0.08, Math.PI * -0.05, Math.PI * 1.05), 4, ink)
  r.stroke([[cu - 0.065, cv - 0.06], [cu + 0.07, cv - 0.06]], 4, ink)
  for (let i = 0; i < 26; i++) { // red halftone fill inside the cloud
    const a = i * 2.399963 // golden angle spiral
    const rad = Math.sqrt(i / 26)
    r.dot(cu + Math.cos(a) * rad * 0.045, cv - 0.01 + Math.sin(a) * rad * 0.07, 2.5 + 2 * (1 - rad), red)
  }
  const roots = [[-0.03, 0.4], [-0.012, 0.18], [0, 0.06], [0.014, 0.24], [0.032, 0.42]]
  for (const [du, end] of roots) {
    const x = cu + du
    const path = [[x, cv - 0.06], [x, (cv + end) / 2], [cu + du * 0.4, (cv + end) / 2 - 0.04], [cu + du * 0.4, end]]
    r.stroke(path, 3, ink)
    r.ring(path[3][0], path[3][1], 7, 2.5, ink)
  }
  // Mandala dot-work on the shoulder blades.
  for (const s of [-1, 1]) {
    const mu = cu + s * 0.11
    const mv = 0.74
    r.ring(mu, mv, 26, 2.4, ink)
    r.ring(mu, mv, 16, 2.2, ink)
    r.dot(mu, mv, 5, red)
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      r.dotPx(mu, mv, Math.cos(a) * 35, Math.sin(a) * 35, 3.2, ink)
    }
  }
  // Shoulder caps: chevron bands where the arms meet the torso.
  for (const u of [0.0, 0.5]) {
    for (let i = -4; i <= 4; i++) {
      const x = u + i * 0.012
      r.stroke([[x - 0.006, 0.95], [x, 0.98], [x + 0.006, 0.95]], 2.5, ink)
    }
    r.stroke([[u - 0.055, 0.93], [u + 0.055, 0.93]], 2.5, ink)
  }
}

function paintUpperArm (r, ink, red, side) {
  // Top band: double line + triangles (u wraps around the arm).
  r.stroke([[0, 0.9], [1, 0.9]], 3, ink)
  r.stroke([[0, 0.84], [1, 0.84]], 2.4, ink)
  for (let i = 0; i < 10; i++) {
    const u = i / 10 + 0.05
    r.stroke([[u - 0.035, 0.84], [u, 0.89], [u + 0.035, 0.84]], 2.4, ink)
  }
  // Flowing "flame" curves wrapping diagonally around the arm.
  for (let k = 0; k < 3; k++) {
    const pts = []
    for (let i = 0; i <= 40; i++) {
      const t = i / 40
      pts.push([k / 3 + t * 0.55 * side, 0.18 + t * 0.6 + 0.04 * Math.sin(t * Math.PI * 3)])
    }
    r.stroke(pts, 3.2, ink)
    const [eu, ev] = pts[pts.length - 1]
    r.dot(eu, ev, 4, k === 1 ? red : ink)
  }
  // Dot band near the elbow.
  for (let i = 0; i < 18; i++) r.dot(i / 18, 0.1, 2.6, ink)
}

function paintForearm (r, ink, side) {
  // Wrist band.
  r.stroke([[0, 0.1], [1, 0.1]], 3, ink)
  r.stroke([[0, 0.16], [1, 0.16]], 2, ink)
  for (let i = 0; i < 14; i++) r.dot(i / 14 + 0.035, 0.13, 2.2, ink)
  // Outer forearm: a circuit spine with nodes and a small cloud glyph.
  const outer = side < 0 ? 0.0 : 0.5 // left arm's outer side faces −X (u 0), right arm's faces +X (u 0.5)
  const path = [[outer, 0.22], [outer, 0.45], [outer + 0.06, 0.52], [outer + 0.06, 0.72], [outer, 0.8], [outer, 0.92]]
  r.stroke(path, 3, ink)
  for (const [u, v] of [path[1], path[3], path[5]]) r.ring(u, v, 6, 2.2, ink)
  r.stroke(arcPoints(outer - 0.05, 0.6, 0.03, 0.05, Math.PI * 0.1, Math.PI * 0.9), 2.6, ink)
  r.stroke(arcPoints(outer - 0.1, 0.6, 0.025, 0.04, Math.PI * 0.1, Math.PI * 1.1), 2.6, ink)
  r.stroke([[outer - 0.13, 0.585], [outer - 0.02, 0.585]], 2.6, ink)
}

function paintBandana (r, palette) {
  r.fill(hexRgb(palette.bandana))
  const light = hexRgb(palette.bandanaPattern)
  const dark = hexRgb(palette.bandanaDark)
  r.stroke([[0, 0.08], [1, 0.08]], 3, dark)
  r.stroke([[0, 0.92], [1, 0.92]], 3, dark)
  // Paisley teardrops: a dot with a curling tail, in rows.
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 10; i++) {
      const u = (i + (row % 2) * 0.5) / 10
      const v = 0.25 + row * 0.25
      r.dot(u, v, 6, light)
      r.stroke(bezier([u, v], [u + 0.02, v + 0.05], [u + 0.035, v + 0.02], [u + 0.03, v - 0.03], 10), 2.2, light)
      r.dot(u, v, 2.2, dark)
    }
  }
}

/* ---------------- painter ---------------- */

class Painter {
  constructor (size, baseHex) {
    this.size = size
    this.data = new Uint8Array(size * size * 4)
    const [r, g, b] = hexRgb(baseHex)
    for (let i = 0; i < size * size; i++) {
      this.data[i * 4] = r
      this.data[i * 4 + 1] = g
      this.data[i * 4 + 2] = b
      this.data[i * 4 + 3] = 255
    }
  }

  /** Returns drawing helpers in region-local coordinates (u, v ∈ 0…1). */
  region ([u0, v0, u1, v1], wrapU = false) {
    const p = this
    const x0 = Math.round(u0 * p.size)
    const y0 = Math.round(v0 * p.size)
    const w = Math.round((u1 - u0) * p.size)
    const h = Math.round((v1 - v0) * p.size)
    const toPx = (u, v) => [u * w, v * h]
    const stampDisc = (cx, cy, radius, rgb, opacity = 1) => {
      const reach = Math.ceil(radius + 1)
      for (let dy = -reach; dy <= reach; dy++) {
        const y = Math.round(cy) + dy
        if (y < 0 || y >= h) continue
        for (let dx = -reach; dx <= reach; dx++) {
          let x = Math.round(cx) + dx
          if (wrapU) x = ((x % w) + w) % w
          else if (x < 0 || x >= w) continue
          const d = Math.hypot(Math.round(cx) + dx - cx, y - cy)
          const coverage = Math.min(1, Math.max(0, radius + 0.5 - d)) * opacity
          if (coverage <= 0) continue
          const i = ((y0 + y) * p.size + (x0 + x)) * 4
          p.data[i] += (rgb[0] - p.data[i]) * coverage
          p.data[i + 1] += (rgb[1] - p.data[i + 1]) * coverage
          p.data[i + 2] += (rgb[2] - p.data[i + 2]) * coverage
        }
      }
    }
    return {
      width: w,
      height: h,
      fill (rgb) {
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = ((y0 + y) * p.size + (x0 + x)) * 4
            p.data[i] = rgb[0]; p.data[i + 1] = rgb[1]; p.data[i + 2] = rgb[2]
          }
        }
      },
      /** Polyline of [u, v] points, `width` in pixels. */
      stroke (points, width, rgb) {
        const radius = width / 2
        for (let k = 0; k < points.length - 1; k++) {
          const [ax, ay] = toPx(...points[k])
          const [bx, by] = toPx(...points[k + 1])
          const len = Math.hypot(bx - ax, by - ay)
          const steps = Math.max(1, Math.ceil(len / Math.max(0.6, radius * 0.5)))
          for (let s = 0; s <= steps; s++) stampDisc(ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps, radius, rgb)
        }
      },
      dot (u, v, radiusPx, rgb) {
        const [x, y] = toPx(u, v)
        stampDisc(x, y, radiusPx, rgb)
      },
      /** Dot offset from (u, v) by a pixel vector, for evenly spaced rings regardless of aspect. */
      dotPx (u, v, dxPx, dyPx, radiusPx, rgb) {
        const [x, y] = toPx(u, v)
        stampDisc(x + dxPx, y + dyPx, radiusPx, rgb)
      },
      /** Circle outline with a radius in pixels (round on the skin regardless of region aspect). */
      ring (u, v, radiusPx, width, rgb) {
        const [cx, cy] = toPx(u, v)
        const steps = Math.max(12, Math.ceil(radiusPx * 1.5))
        for (let s = 0; s <= steps; s++) {
          const a = (s / steps) * Math.PI * 2
          stampDisc(cx + Math.cos(a) * radiusPx, cy + Math.sin(a) * radiusPx, width / 2, rgb)
        }
      }
    }
  }
}

function hexRgb (hex) {
  return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255]
}

/** Cubic Bézier sampled into `n + 1` points. */
function bezier (p0, p1, p2, p3, n) {
  const out = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const a = (1 - t) ** 3
    const b = 3 * (1 - t) ** 2 * t
    const c = 3 * (1 - t) * t * t
    const d = t ** 3
    out.push([a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0], a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]])
  }
  return out
}

/** Elliptical arc points (radii ru, rv in region units) from angle a0 to a1. */
function arcPoints (cu, cv, ru, rv, a0, a1, n = 24) {
  const out = []
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n
    out.push([cu + Math.cos(a) * ru, cv + Math.sin(a) * rv])
  }
  return out
}
