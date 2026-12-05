// Phase 12.6 checks, run inside t12audio.mjs: footsteps follow real arrow-key movement (walk, Shift sprint), none when
// standing or in the air, jump + landing, Byte's paws while he follows, barking stays rare.
import { place } from './common.mjs'

/** @param {{ page: object, c: { ok: Function }, report: object }} t */
export async function movementChecks ({ page, c, report }) {
  const P = (e) => page.eval(e)
  const mv = () => P('FOUYE.audio.stats().modules.movement')
  await place(page, 0, 8, 0) // open plaza, facing −Z (the hub)
  await page.sleep(1200)
  const m0 = await mv()
  await page.sleep(1500)
  const still = await mv()
  c.ok(still.steps === m0.steps, 'M1 standing still: no footsteps', `${m0.steps} → ${still.steps}`)
  // Count the animator's own foot plants (phase crossing 0 / 0.5 while grounded) next to the sounds played.
  await P(`(() => { const a = FOUYE.player.animator; if (a.__wrapped) return true; const u = a.update.bind(a); window.__plants = 0
    a.update = (dt, m) => { const p = a.phase; u(dt, m); if (m.grounded && Math.floor(p * 2) !== Math.floor(a.phase * 2)) window.__plants++ }; a.__wrapped = true; return true })()`)
  const p0 = await P('[FOUYE.player.controller.position.x, FOUYE.player.controller.position.z, window.__plants = 0]')
  await page.hold('ArrowDown', 3000)
  await page.sleep(500)
  const m1 = await mv()
  const p1 = await P('[FOUYE.player.controller.position.x, FOUYE.player.controller.position.z, window.__plants]')
  const walked = Math.hypot(p1[0] - p0[0], p1[1] - p0[1])
  const steps = m1.steps - still.steps
  c.ok(steps >= 8 && Math.abs(steps - p1[2]) <= 2 && (await P('FOUYE.audio.stats().played.stepRun ?? 0')) === 0, 'M2 walking 3 s with ↓: one footstep per animated foot plant (walk variant)', `${steps} steps, ${p1[2]} foot plants, ${walked.toFixed(1)} m`)
  await page.sleep(600)
  await place(page, 8, 2, -Math.PI / 2) // east path toward the Security Zone: clear for ~15 m
  await page.keyDown('ShiftLeft'); await page.hold('ArrowUp', 2000); await page.keyUp('ShiftLeft')
  const run = await P('FOUYE.audio.stats().played.stepRun ?? 0')
  c.ok(run >= 4, 'M3 Shift + ↑ sprint: run footsteps', `${run}`)
  await page.sleep(800)
  const j0 = await mv()
  await page.press('Space', 80)
  await page.sleep(220)
  const air = await P('[FOUYE.player.controller.grounded, FOUYE.audio.stats().modules.movement.steps]')
  await page.sleep(1200)
  const j1 = await mv()
  c.ok(j1.jumps === j0.jumps + 1 && !air[0] && air[1] === j0.steps, 'M4 Space: one jump sound; no footsteps while airborne', JSON.stringify({ jumps: j1.jumps - j0.jumps, airborne: !air[0], lands: j1.lands - j0.lands }))
  const dogPaws = (await mv()).paws
  c.ok(dogPaws > 0, 'M5 Byte: paw steps while he follows', `${dogPaws} paws`)
  // The arrival bark is random (chance), so the check is the rule itself (13.6: "≤ 2 barks" was luck-dependent):
  // never two arrival barks within the cooldown, so at most one per cooldown window; happy barks counted apart.
  const m = await mv()
  const cooldown = await P('FOUYE.config.audio.dog.barkCooldown')
  c.ok((m.minBarkGap === null || m.minBarkGap >= cooldown) && m.barks <= 1 + Math.floor(m.time / cooldown), 'M6 barking stays rare (cooldown + chance)', `${m.barks} arrival barks in ${Math.round(m.time)} s (shortest gap ${m.minBarkGap === null ? '–' : m.minBarkGap.toFixed(0) + ' s'}, cooldown ${cooldown} s), ${m.happy} happy`)
  report.movement = await mv()
}
