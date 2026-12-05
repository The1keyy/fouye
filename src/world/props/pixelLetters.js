import { BoxGeometry } from 'three'

/**
 * Standing "LED-pixel" letters (Phase 11E): each glyph is a 5 × 7 grid; every horizontal run of lit cells
 * becomes one box (solid body) with a thin glowing face in front, all merged into the static batch (0 extra
 * draw calls, no font to download). Chunky, readable from far away, and on-theme for a cloud campus.
 * Only the glyphs the campus needs are defined.
 */
export const GLYPHS = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110']
}
const ADVANCE = 6 // cells per glyph (5 + 1 gap)
const SPACE = 4 // cells for a space

/** Width of a text line in cells. */
export function textCells (text) {
  let w = 0
  for (const ch of text) w += ch === ' ' ? SPACE : ADVANCE
  return w - 1 // no gap after the last glyph
}

/**
 * Horizontal runs of lit cells for a text line, in cell units: x from the line's left edge, row 0 = top.
 * Pure (unit tested).
 * @returns {{ x: number, row: number, len: number }[]}
 */
export function textRuns (text) {
  const runs = []
  let cx = 0
  for (const ch of text.toUpperCase()) {
    if (ch === ' ') { cx += SPACE; continue }
    const g = GLYPHS[ch]
    if (!g) throw new Error(`pixelLetters: no glyph for '${ch}'`)
    g.forEach((line, row) => {
      let start = -1
      for (let i = 0; i <= line.length; i++) {
        if (line[i] === '1' && start < 0) start = i
        if (line[i] !== '1' && start >= 0) { runs.push({ x: cx + start, row, len: i - start }); start = -1 }
      }
    })
    cx += ADVANCE
  }
  return runs
}

/**
 * Builds a line of standing letters facing +Z (yaw 0) or -Z (yaw π), centered on (x, z), bottom at y.
 * @param {import('./WorldKit.js').WorldKit} kit
 * @param {string} text
 * @param {{ x: number, z: number, y?: number, cell?: number, depth?: number, faceKey?: string, bodyColor?: number, facing?: 1|-1 }} opts
 * @returns {{ width: number, height: number }}
 */
export function pixelLetters (kit, text, { x, z, y = 0, cell = 0.22, depth = 0.3, faceKey = 'glowNeutral', bodyColor = 0x1d4fa8, facing = 1 }) {
  const width = textCells(text) * cell
  const height = 7 * cell
  const left = x - (width / 2) * facing
  const gap = cell * 0.08 // a hairline between pixels so the letters read as LED cells
  for (const r of textRuns(text)) {
    const w = r.len * cell - gap
    const cx = left + (r.x * cell + (r.len * cell) / 2) * facing
    const cy = y + height - (r.row + 0.5) * cell
    kit.batch.add('structure', new BoxGeometry(w, cell - gap, depth), bodyColor, [cx, cy, z])
    kit.batch.add(faceKey, new BoxGeometry(w - gap, cell - gap * 2, 0.04), null, [cx, cy, z + facing * (depth / 2 + 0.02)])
  }
  return { width, height }
}
