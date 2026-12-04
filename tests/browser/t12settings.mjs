// Phase 12.5 checks, run inside t12audio.mjs: Settings → Audio with the keyboard only, live + persisted values,
// Reset audio, the HUD mute row, layout at 1280×720 (100 % and 150 % text, high contrast), and Challenge Mode.
import { layoutAudit, place } from './common.mjs'

const row = (label) => `[...document.querySelectorAll('.panel--settings .setting')].find((r) => r.querySelector('.setting__label').textContent === '${label}')`

/** @param {{ page: object, c: { ok: Function }, report: object }} t */
export async function settingsChecks ({ page, c, report }) {
  const P = (e) => page.eval(e)
  const focusPress = async (sel, key) => { await P(`(() => { const e = ${sel}; e.focus(); return true })()`); await page.press(key); await page.sleep(150) }
  const openSettings = async () => {
    await page.press('Escape'); await page.waitFor('FOUYE.flow.state === "PAUSED"', 5000)
    await focusPress(`[...document.querySelectorAll('.panel button')].find((b) => b.offsetParent && /^Settings/.test(b.textContent))`, 'Enter')
    await page.waitFor('document.querySelector(".panel--settings")?.offsetParent', 5000)
  }
  const closeAll = async () => { await page.press('Escape'); await page.sleep(200); await page.press('Escape'); await page.waitFor('FOUYE.flow.state === "FREE_ROAM"', 5000); await page.sleep(200) }

  await P(`FOUYE.settings.resetKeys(['masterVolume', 'musicVolume', 'ambienceVolume', 'sfxVolume', 'muted']), FOUYE.settings.set('quality', 'medium'), true`)
  await openSettings()
  const labels = await P(`[...document.querySelectorAll('.panel--settings .settings-group')].find((g) => /audio/i.test(g.querySelector('h2').textContent))?.querySelectorAll('.setting__label').length ?? 0`)
  const values = await P(`['Master volume', 'Music', 'Ambience', 'Sound effects', 'Mute all sound'].map((l) => [...document.querySelectorAll('.panel--settings .setting')].find((r) => r.querySelector('.setting__label').textContent === l)?.querySelector('.setting__value').textContent)`)
  c.ok(labels === 5 && values.join('|') === '80 %|60 %|70 %|80 %|Sound on', 'G1 Settings → Audio: four volumes in % and mute', values.join(' | '))
  const note = await P(`document.querySelector('.panel--settings .settings-note')?.textContent ?? ''`)
  c.ok(/\[M\]/.test(note) && /only by sound/i.test(note), 'G2 the M key and "nothing is sound-only" are documented in the panel', note)
  // Keyboard only: ← on the Sound effects slider lowers it one step; the bus target follows at once.
  const sfx0 = (await P('FOUYE.audio.stats().targets.sfx'))
  await focusPress(`${row('Sound effects')}.querySelector('input')`, 'ArrowLeft')
  await page.press('ArrowLeft'); await page.sleep(200)
  const after = await P(`[FOUYE.settings.get('sfxVolume'), FOUYE.audio.stats().targets.sfx, ${row('Sound effects')}.querySelector('input').getAttribute('aria-valuetext')]`)
  c.ok(Math.abs(after[0] - 0.7) < 1e-9 && after[1] < sfx0 && after[2] === '70 %', 'G3 ← ← on Sound effects: 80 → 70 %, applied immediately, announced as "70 %"', JSON.stringify(after))
  await focusPress(`${row('Mute all sound')}.querySelector('input')`, 'Space')
  c.ok(await P(`FOUYE.settings.get('muted') && FOUYE.audio.stats().targets.master === 0 && ${row('Mute all sound')}.querySelector('.setting__value').textContent === 'Muted'`), 'G4 Space on "Mute all sound" mutes (value reads "Muted")')
  const fit = await P(`(() => { const p = document.querySelector('.panel--settings'); return [p.scrollHeight, p.clientHeight, Math.round(p.getBoundingClientRect().bottom), innerHeight] })()`)
  c.ok(fit[0] <= fit[1] + 2 && fit[2] <= fit[3], 'G5 the Settings card still fits 1280×720 without scrolling (100 % text)', fit.join(' / '))
  await page.screenshot('docs/screenshots/phase-12/01-settings-audio.jpg')
  await focusPress(`[...document.querySelectorAll('.panel--settings .panel__footer button')].find((b) => /Reset audio/.test(b.textContent))`, 'Enter')
  const reset = await P(`[FOUYE.settings.get('sfxVolume'), FOUYE.settings.get('muted'), FOUYE.settings.get('quality')]`)
  c.ok(reset[0] === 0.8 && reset[1] === false && reset[2] === 'medium', 'G6 Reset audio restores audio defaults only (quality kept)', JSON.stringify(reset))
  // Text 150 % + high contrast: nothing clipped or off-screen.
  await P(`FOUYE.settings.set('textSize', '150'), FOUYE.settings.set('highContrast', true), true`); await page.sleep(500)
  const audit = await layoutAudit(page)
  const reachable = await P(`(() => { const s = ${row('Master volume')}.querySelector('input'); s.focus(); s.scrollIntoView({ block: 'nearest' }); const r = s.getBoundingClientRect(); return r.bottom <= innerHeight && r.top >= 0 })()`)
  c.ok(audit.clipped.length === 0 && audit.offscreen.length === 0 && reachable, 'G7 150 % text + high contrast: no clipped text, panel on screen, audio controls reachable', JSON.stringify(audit))
  await page.screenshot('docs/screenshots/phase-12/02-settings-audio-150-contrast.jpg')
  await P(`FOUYE.settings.set('textSize', '100'), FOUYE.settings.set('highContrast', false), FOUYE.settings.set('quality', 'high'), true`)
  await closeAll()

  // HUD mute row, in Free Roam and in Challenge Mode (M works in both).
  await place(page, 0, 4, 0)
  await page.press('KeyM'); await page.sleep(300)
  const hud = await P(`(() => { const r = document.querySelector('.hud-sound'); return r && r.offsetParent ? r.textContent : null })()`)
  c.ok(hud && /Sound off/.test(hud) && /M/.test(hud), 'G8 muted: "Sound off · M" row visible in the HUD status card', hud)
  await page.screenshot('docs/screenshots/phase-12/03-hud-sound-off.jpg')
  const hudAudit = await layoutAudit(page)
  c.ok(hudAudit.overlaps.length === 0 && hudAudit.clipped.length === 0, 'G9 the mute row causes no HUD overlap or clipping', JSON.stringify(hudAudit))
  await page.press('KeyM'); await page.sleep(300)
  c.ok(await P(`document.querySelector('.hud-sound').hidden`), 'G10 unmuted: the row is hidden again')
  await P('FOUYE.challenge.start(1), true'); await page.sleep(600)
  await page.press('KeyM'); await page.sleep(300)
  const inMission = await P(`[FOUYE.challenge.active, FOUYE.settings.get('muted'), !!document.querySelector('.hud-sound').offsetParent]`)
  await page.press('KeyM'); await page.sleep(200)
  await openSettings()
  await focusPress(`${row('Music')}.querySelector('input')`, 'ArrowRight')
  const music = await P(`FOUYE.settings.get('musicVolume')`)
  await closeAll()
  c.ok(inMission.every(Boolean) && Math.abs(music - 0.65) < 1e-9, 'G11 Challenge Mode: M mutes with the HUD row; Settings sliders work from the mission pause menu', JSON.stringify([...inMission, music]))
  await P('FOUYE.challenge.exit({ silent: true }), FOUYE.settings.set("musicVolume", 0.6), true'); await page.sleep(300)
  report.settings = { values, after, reset, audit, hud }
}
