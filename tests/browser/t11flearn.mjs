// 11F.4 — beginner learning card: sections, More detail, Try it, failure explanations.
import { checker } from './cdp.mjs'
import { bootToPlay, place } from './common.mjs'

const c = checker('t11flearn')
const page = await bootToPlay()
try {
  // Walk up to the Load Balancer from the east, facing west (yaw π/2 → forward = −X).
  await place(page, -19, 0, Math.PI / 2)
  await page.hold('ArrowUp', 1700)
  await page.sleep(400)
  const target = await page.eval('FOUYE.interaction.target?.id ?? null')
  c.ok(target === 'loadBalancer', 'targets the Load Balancer after walking up to it', String(target))

  await page.press('KeyW')
  await page.waitFor('document.querySelector(".inspect-learn") && !document.querySelector(".inspect-learn").hidden', 4000).catch(() => {})
  const card = await page.eval(`(() => {
    const dl = document.querySelector('.inspect-learn')
    const terms = [...dl.querySelectorAll('dt')].map((d) => d.textContent)
    const detail = document.querySelector('.panel--inspect .panel-text')
    const btns = [...document.querySelectorAll('.inspect-actions .fy-btn')].filter((b) => !b.hidden).map((b) => b.textContent)
    return { terms, detailHidden: detail.hidden, btns, focus: document.activeElement?.textContent ?? '' }
  })()`)
  c.ok(card.terms.join('|') === 'What it is|What it does|Why it matters|How to use it|If it changes', 'five beginner sections in order', card.terms.join(' · '))
  c.ok(card.detailHidden, 'technical paragraph hidden until asked (progressive disclosure)')
  c.ok(card.btns.some((b) => /More detail/.test(b)) && card.btns.some((b) => /Try it/.test(b)), 'More detail + Try it buttons shown', card.btns.join(' | '))
  await page.screenshot('docs/screenshots/phase-11f/05-inspect-beginner-card.jpg')

  await page.eval(`[...document.querySelectorAll('.inspect-actions .fy-btn')].find((b) => /More detail/.test(b.textContent)).click(), true`)
  await page.sleep(200)
  const more = await page.eval(`({ hidden: document.querySelector('.panel--inspect .panel-text').hidden, label: document.querySelector('.inspect-actions .fy-btn').textContent, exp: document.querySelector('.inspect-actions .fy-btn').getAttribute('aria-expanded') })`)
  c.ok(!more.hidden && /Less detail/.test(more.label) && more.exp === 'true', 'More detail reveals the technical text (aria-expanded=true)')

  // Try it: closes the card and sends a test request.
  await page.eval(`window.__toasts.length = 0; [...document.querySelectorAll('.inspect-actions .fy-btn')].find((b) => /Try it/.test(b.textContent)).click(), true`)
  await page.sleep(300)
  const tried = await page.eval(`({ open: FOUYE.flow.ui.isOpen, toasts: window.__toasts.map((t) => t.title) })`)
  c.ok(!tried.open && tried.toasts.includes('Test request sent'), 'Try it closes the card and sends a test request', tried.toasts.join(' | '))
  await page.waitFor(`window.__toasts.some((t) => /^Answered in/.test(t.title))`, 30000).then(() => c.ok(true, 'the request is answered (success feedback)')).catch(() => c.ok(false, 'the request is answered'))

  // Switch the Load Balancer off (E), then F: blocked, with what/why/next.
  await page.press('KeyE')
  await page.sleep(300)
  await page.eval('window.__toasts.length = 0, true')
  await page.press('KeyF')
  await page.waitFor(`window.__toasts.some((t) => /^Blocked/.test(t.title))`, 30000).catch(() => {})
  const blocked = await page.eval(`window.__toasts.find((t) => /^Blocked/.test(t.title)) ?? null`)
  c.ok(blocked && /Load Balancer/.test(blocked.title) && /Fix: walk to it and press E/.test(blocked.text), 'blocked request explains what, why and what to do next', blocked ? `${blocked.title} — ${blocked.text}` : 'none')
  await page.sleep(400)
  await page.screenshot('docs/screenshots/phase-11f/06-blocked-request-help.jpg')
  // Recover: E back on, F → answered.
  await page.press('KeyE')
  await page.sleep(300)
  await page.eval('window.__toasts.length = 0, true')
  await page.press('KeyF')
  await page.waitFor(`window.__toasts.some((t) => /^Answered in/.test(t.title))`, 30000).then(() => c.ok(true, 'after the fix, the request is answered again (recovery)')).catch(() => c.ok(false, 'recovery'))
} catch (e) { c.ok(false, 'script error', e.message) }
c.done(page)
await page.close()
