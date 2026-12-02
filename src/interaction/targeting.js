/**
 * Chooses which interactable the player is "aiming at". Pure math, unit tested.
 *
 * CG CONCEPT: The dot product as a facing test.
 * For unit vectors a and b, a·b = cos(angle between them): 1 straight ahead, 0 at 90°, −1 behind.
 * So "is the object in front of me?" is just `dot(forward, directionToObject) > threshold`, with no
 * trigonometry: a threshold of 0.3 accepts anything within acos(0.3) ≈ 72° of straight ahead.
 * The same test, from the object's side, checks the player stands in front of a screen
 * (`dot(screenFacing, directionToPlayer)`).
 *
 * Why not ray casting (picking)? A ray from the camera through the screen center is how mouse-driven
 * games pick objects, but FOUYE is keyboard-first: the player character, not a cursor, is what gets
 * close to things. A proximity + facing test is cheaper (no ray–triangle work), forgiving (no need to
 * aim at a 0.5 m screen), and works the same with or without the mouse.
 *
 * Scoring: distance from the object's edge, minus a bonus for being well centered; the current target
 * gets a small "stickiness" bonus (hysteresis) so the highlight doesn't flicker between two objects
 * at almost the same distance.
 */

/**
 * @param {Iterable<import('./Interactable.js').Interactable>} candidates
 * @param {{ x: number, z: number }} player position on the floor
 * @param {{ x: number, z: number }} forward unit facing direction of the player (floor plane)
 * @param {import('./Interactable.js').Interactable|null} current the target from last frame
 * @param {{ range: number, minFacingDot: number, stickiness: number, centerWeight: number }} opts
 * @returns {import('./Interactable.js').Interactable|null}
 */
export function pickTarget (candidates, player, forward, current, opts) {
  let best = null
  let bestScore = Infinity
  for (const it of candidates) {
    const score = targetScore(it, player, forward, opts)
    if (score === null) continue
    const s = it === current ? score - opts.stickiness : score
    if (s < bestScore) {
      bestScore = s
      best = it
    }
  }
  return best
}

/**
 * Score of one candidate (lower is better), or null if it is out of reach / behind / wrong side.
 * @returns {number|null}
 */
export function targetScore (it, player, forward, { range, minFacingDot, centerWeight }) {
  const dx = it.x - player.x
  const dz = it.z - player.z
  const dist = Math.hypot(dx, dz)
  const edge = dist - it.footprint
  if (edge > (it.range ?? range)) return null
  if (dist < 1e-6) return edge // standing on it (shouldn't happen with colliders): accept
  const facing = (dx * forward.x + dz * forward.z) / dist // cos(angle) between forward and the object
  if (facing < minFacingDot) return null
  if (it.front) {
    // The player must be on the screen's side: direction object → player is −(dx, dz).
    const side = (-dx * it.front.x - dz * it.front.z) / dist
    if (side < (it.front.minDot ?? 0)) return null
  }
  return edge - facing * centerWeight
}

/**
 * Why nothing is targeted although something is close (DESIGN_SYSTEM ActionBar "near-miss" hint, audit X1).
 * Considers objects within `range + slack` of their edge and reports the most useful fix:
 *  - 'front'  : close enough and facing it, but standing behind/beside a screen
 *  - 'face'   : close enough, but it isn't in front of the player
 *  - 'closer' : facing it, but a little too far
 * @returns {{ target: object, reason: 'front'|'face'|'closer' } | null}
 */
export function nearMiss (candidates, player, forward, { range, minFacingDot }, slack = 1.5) {
  let best = null
  let bestEdge = Infinity
  for (const it of candidates) {
    const dx = it.x - player.x
    const dz = it.z - player.z
    const dist = Math.hypot(dx, dz)
    const edge = dist - it.footprint
    const reach = it.range ?? range
    if (edge > reach + slack || edge >= bestEdge || dist < 1e-6) continue
    const facing = (dx * forward.x + dz * forward.z) / dist
    const front = it.front ? (-dx * it.front.x - dz * it.front.z) / dist >= (it.front.minDot ?? 0) : true
    let reason = null
    if (edge <= reach) reason = facing < minFacingDot ? 'face' : !front ? 'front' : null
    else if (facing >= minFacingDot && front) reason = 'closer'
    if (!reason) continue
    best = { target: it, reason }
    bestEdge = edge
  }
  return best
}
