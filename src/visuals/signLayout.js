import { BufferAttribute, BufferGeometry } from 'three'
import { arrowAngle } from '../content/signage.js'
import { HOUSING_DEPTH } from '../world/props/signMounts.js'

/*
 * Sign layout (Phase 11C), separate from the canvas painting so it runs in Node: where every face's quad goes,
 * its arrow angles, how big its title is, and how the faces pack into the atlas. Unit tested (tests/signage.test.js).
 */
export const ATLAS_W = 2048
const TITLE_PX = 58 // target title size in the atlas (px): sharp at close range, mipmapped far away
const PAD_PX = 6 // gap between atlas rects (no mip bleeding between signs)

/**
 * Every visible face of every sign: where its quad goes in the world and what it shows.
 * Pure (no DOM): exported for tests.
 * @param {typeof import('../content/signage.js').SIGNS} signs
 */
export function signFaces (signs) {
  const out = []
  for (const s of signs) {
    const depth = s.mount === 'kiosk' ? HOUSING_DEPTH.kiosk : HOUSING_DEPTH.default
    const n = [Math.sin(s.yaw), Math.cos(s.yaw)]
    const sides = [['front', s.front, s.yaw, depth / 2 + 0.006]]
    if (s.back) sides.push(['back', s.back, s.yaw + Math.PI, (s.depthOffset ?? 0) + depth / 2 + 0.006])
    for (const [side, content, yaw, off] of sides) {
      const sign = side === 'front' ? 1 : -1
      const center = [s.at[0] + n[0] * off * sign, s.at[1], s.at[2] + n[1] * off * sign]
      const [w, h] = s.size
      const step = content.rows ? Math.PI / 2 : Math.PI / 4
      out.push({
        id: `${s.id}:${side}`,
        center,
        yaw,
        w,
        h,
        content,
        arrow: content.to ? arrowAngle(s.at, yaw, content.to, step) : null,
        rowArrows: content.rows?.map((r) => arrowAngle(s.at, yaw, r.to, step)) ?? null,
        stacked: !content.rows && h / w > 0.45,
        titleEm: content.rows ? (h * 0.74 / content.rows.length) * 0.44 : h / w > 0.45 ? Math.min(0.42, h * 0.22) : Math.min(0.42, h * 0.4)
      })
    }
  }
  return out
}

/**
 * Shelf packing of face rectangles into a 2048-wide atlas (pixels per meter chosen so every title is ~58 px
 * tall); null if it needs more than 2048 rows. Sets `titlePx` / `ppm` / `sameAs` on each face.
 * @param {ReturnType<typeof signFaces>} faces
 * @param {number} scale global shrink factor (retry smaller when it doesn't fit)
 */
export function packAtlas (faces, scale = 1) {
  // Identical faces (a two-sided plate with the same words on both sides) share one rectangle: `sameAs`.
  const seen = new Map()
  const items = []
  faces.forEach((f, i) => {
    const ppm = Math.min(230, Math.max(90, TITLE_PX / f.titleEm)) * scale
    f.titlePx = f.titleEm * ppm
    f.ppm = ppm
    const key = JSON.stringify([f.content, f.arrow, f.rowArrows, f.w, f.h])
    f.sameAs = seen.get(key) ?? null
    if (f.sameAs !== null) return
    seen.set(key, i)
    items.push({ i, w: Math.min(ATLAS_W - PAD_PX * 2, Math.round(f.w * ppm)), h: Math.round(f.h * ppm) })
  })
  items.sort((a, b) => b.h - a.h)
  const rects = []
  let x = PAD_PX
  let y = PAD_PX
  let shelf = 0
  for (const it of items) {
    if (x + it.w + PAD_PX > ATLAS_W) {
      x = PAD_PX
      y += shelf + PAD_PX
      shelf = 0
    }
    rects[it.i] = { x, y, w: it.w, h: it.h }
    x += it.w + PAD_PX
    shelf = Math.max(shelf, it.h)
  }
  faces.forEach((f, i) => { if (f.sameAs !== null) rects[i] = rects[f.sameAs] })
  const used = y + shelf + PAD_PX
  if (used > 2048) return null
  return { rects, height: used <= 1024 ? 1024 : 2048 }
}

/** One merged quad per face, UVs into its atlas rect. */
export function buildSignGeometry (faces, rects, aw, ah) {
  const pos = new Float32Array(faces.length * 12)
  const uv = new Float32Array(faces.length * 8)
  const idx = []
  faces.forEach((f, i) => {
    const rx = Math.cos(f.yaw) // face's right-hand axis (as seen by its reader) on the floor
    const rz = -Math.sin(f.yaw)
    const [cx, cy, cz] = f.center
    const hw = f.w / 2
    const hh = f.h / 2
    const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]
    corners.forEach(([u, v], k) => pos.set([cx + rx * u, cy + v, cz + rz * u], i * 12 + k * 3))
    const r = rects[i]
    const u0 = r.x / aw
    const u1 = (r.x + r.w) / aw
    const v0 = 1 - (r.y + r.h) / ah
    const v1 = 1 - r.y / ah
    uv.set([u0, v0, u1, v0, u1, v1, u0, v1], i * 8)
    const b = i * 4
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}
