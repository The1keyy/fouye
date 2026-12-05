import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GLYPHS, textCells, textRuns } from '../src/world/props/pixelLetters.js'

test('every glyph is a 5 × 7 grid of 0/1 cells', () => {
  for (const [ch, rows] of Object.entries(GLYPHS)) {
    assert.equal(rows.length, 7, ch)
    for (const r of rows) assert.match(r, /^[01]{5}$/, ch)
  }
})

test('CLOUD CAMPUS: 69 cells wide, runs cover exactly the lit cells', () => {
  assert.equal(textCells('CLOUD CAMPUS'), 69)
  const runs = textRuns('CLOUD CAMPUS')
  const lit = [...'CLOUDCAMPUS'].reduce((n, ch) => n + GLYPHS[ch].join('').split('').filter((c) => c === '1').length, 0)
  assert.equal(runs.reduce((n, r) => n + r.len, 0), lit)
  for (const r of runs) assert.ok(r.x >= 0 && r.x + r.len <= 69 && r.row >= 0 && r.row < 7)
})

test('unknown characters are rejected loudly', () => {
  assert.throws(() => textRuns('CLOUD?'), /no glyph/)
})
