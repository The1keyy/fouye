/**
 * Small, dependency-free math helpers for smooth, frame-rate-independent motion.
 * Pure functions (no three.js, no DOM), so they're unit tested in Node.
 */

export const TAU = Math.PI * 2

/** Restricts `value` to the range [min, max]. */
export function clamp (value, min, max) {
  return value < min ? min : value > max ? max : value
}

/** Linear interpolation: t = 0 → a, t = 1 → b. */
export function lerp (a, b, t) {
  return a + (b - a) * t
}

/** Cubic ease-in-out on [0, 1] (zero slope at both ends). */
export function smoothstep (t) {
  const x = clamp(t, 0, 1)
  return x * x * (3 - 2 * x)
}

/**
 * CG CONCEPT: Exponential damping (frame-rate-independent smoothing).
 * The common shortcut `x = lerp(x, target, 0.1)` every frame is frame-rate *dependent*: at 144 Hz
 * it runs 2.4× more often than at 60 Hz, so x catches up much faster. Exponential decay closes a
 * fixed fraction of the gap *per second* instead:
 *
 *     remainingGap(t) = gap · e^(−λ·t)   ⇒   fraction to close this frame = 1 − e^(−λ·dt)
 *
 * Two half-frames give (e^(−λ·dt/2))² = e^(−λ·dt), exactly one full frame, so the result is
 * identical at any frame rate. λ (lambda) is the "sharpness": ~5 is soft, ~15 is snappy.
 * After 1/λ seconds about 63% of the gap is closed.
 *
 * @param {number} lambda sharpness, 1/s
 * @param {number} dt seconds
 * @returns {number} interpolation factor in [0, 1)
 */
export function dampFactor (lambda, dt) {
  return 1 - Math.exp(-lambda * dt)
}

/** Moves `current` toward `target` with exponential damping (see dampFactor). */
export function damp (current, target, lambda, dt) {
  return lerp(current, target, dampFactor(lambda, dt))
}

/** Wraps an angle (radians) into [−π, π). */
export function wrapAngle (angle) {
  return ((((angle + Math.PI) % TAU) + TAU) % TAU) - Math.PI
}

/**
 * Signed shortest rotation from `from` to `to`, in [−π, π).
 * Example: from 350° to 10° is +20°, not −340°.
 */
export function angleDelta (from, to) {
  return wrapAngle(to - from)
}

/** Interpolates angles along the shortest arc (avoids spinning the long way around). */
export function lerpAngle (a, b, t) {
  return a + angleDelta(a, b) * t
}

/** Exponential damping for angles along the shortest arc. */
export function dampAngle (current, target, lambda, dt) {
  return lerpAngle(current, target, dampFactor(lambda, dt))
}

/** Degrees → radians. */
export function degToRad (degrees) {
  return (degrees * Math.PI) / 180
}
