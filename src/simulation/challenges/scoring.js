/**
 * Star scoring for the three challenge levels (Phase 10.2; pure, unit tested). GAME_DESIGN §5.2.
 *
 * Every level scores 1–3 stars, and only when it was completed (a failed mission scores 0). The first star is
 * the completion itself; the other two reward the lesson done well. Stars never depend on time taken, hints
 * used or accessibility settings, so slower and assisted players are not penalized.
 *
 * Each function returns `{ stars, criteria }`, where criteria = [{ label, met }] in star order, so the results
 * screen can say exactly which star was earned and which was missed.
 */

/**
 * Level 1, Bring It Online.
 * @param {{ servicePct: number, databasePrivate: boolean }} m
 * @param {{ goodService: number }} t
 * @param {string[]} labels star labels (content)
 */
export function scoreBringItOnline (m, t, labels) {
  return build(labels, [true, m.servicePct >= t.goodService, m.databasePrivate])
}

/**
 * Level 2, Hold the Line.
 * @param {{ lastLegitPct: number, lastBlockedPct: number, rules: number }} m measured on the final wave
 * @param {{ leanRules: number }} t
 */
export function scoreHoldTheLine (m, t, labels) {
  const perfect = m.lastLegitPct >= 100 && m.lastBlockedPct >= 100
  return build(labels, [true, perfect, perfect && m.rules <= t.leanRules])
}

/**
 * Level 3, Least Privilege.
 * @param {{ fullAccess: number, overPrivileged: number }} m identities holding FullAccess / more than their jobs need
 */
export function scoreLeastPrivilege (m, t, labels) {
  return build(labels, [true, m.fullAccess === 0, m.overPrivileged === 0])
}

/**
 * Best result so far for the level select: keeps the higher star count; a completion is never undone.
 * @param {{ stars: number, completed: boolean } | null} prev
 * @param {{ stars: number, success: boolean }} result
 */
export function bestResult (prev, result) {
  return {
    stars: Math.max(prev?.stars ?? 0, result.success ? result.stars : 0),
    completed: Boolean(prev?.completed || result.success)
  }
}

/** Star counts are cumulative: a level's stars = how many criteria are met (the first is completion). */
function build (labels, met) {
  const criteria = met.map((ok, i) => ({ label: labels[i] ?? `Star ${i + 1}`, met: Boolean(ok) }))
  return { stars: criteria.filter((c) => c.met).length, criteria }
}
