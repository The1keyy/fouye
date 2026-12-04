/**
 * Small building blocks for the long-running sounds (ambience beds, music pad). One-shots use `voices.js`.
 * Every function returns the nodes it made so the caller can stop and disconnect them in `dispose()`.
 */

const noiseBuffers = new WeakMap()

/** One shared 2-second white-noise buffer per context (noise sounds play random slices of it). */
export function noiseBuffer (ac) {
  let b = noiseBuffers.get(ac)
  if (!b) {
    b = ac.createBuffer(1, Math.round(ac.sampleRate * 2), ac.sampleRate)
    const d = b.getChannelData(0)
    let seed = 1234567 // deterministic noise: the same sounds every session
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0
      d[i] = (seed / 4294967296) * 2 - 1
    }
    noiseBuffers.set(ac, b)
  }
  return b
}

// CG CONCEPT: Positional (3D) audio uses the same world-space transforms as rendering.
// The AudioListener is the "camera" of sound: AudioManager places it at the character's head and turns it to the
// camera's view direction (forward = −Z column of the camera's world matrix, flattened to the ground). Each
// PannerNode is a sound source with a world position. Per sample, Web Audio transforms the source into listener
// space: the angle sets the left/right balance (equal-power panning), the distance sets the gain. With the linear
// model, gain = 1 − rolloff · (d − refDistance) / (maxDistance − refDistance), clamped to [0, 1]: full volume close
// by, exactly 0 beyond maxDistance — like a far clipping plane for sound, so distant sources cost nothing audible.
/**
 * A positional source in the world: equal-power panning and a *linear* distance model, so the sound is
 * completely silent beyond `maxDistance` (distant districts never add up into noise).
 * @param {BaseAudioContext} ac
 * @param {{ x: number, y?: number, z: number }} at
 * @param {{ refDistance: number, maxDistance: number, rolloff: number }} c
 */
export function panner (ac, { x, y = 1.2, z }, c) {
  const p = ac.createPanner()
  p.panningModel = 'equalpower' // cheap, and clear enough for a game this size
  p.distanceModel = 'linear'
  p.refDistance = c.refDistance
  p.maxDistance = c.maxDistance
  p.rolloffFactor = c.rolloff
  if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z } else p.setPosition(x, y, z)
  return p
}

/**
 * A low-frequency oscillator that wobbles an AudioParam around its value (slow tremolo, filter sweeps, waves).
 * @param {BaseAudioContext} ac
 * @param {AudioParam} param
 * @param {number} rate Hz (≪ 20: heard as movement, not as a tone)
 * @param {number} depth how far the param moves either way
 * @returns {AudioNode[]} [oscillator, depth gain]
 */
export function lfo (ac, param, rate, depth) {
  const o = ac.createOscillator()
  o.frequency.value = rate
  const g = ac.createGain()
  g.gain.value = depth
  o.connect(g).connect(param)
  o.start()
  return [o, g]
}

/** A looping slice of the shared noise buffer (started; random offset so beds don't phase together). */
export function noiseLoop (ac) {
  const s = ac.createBufferSource()
  s.buffer = noiseBuffer(ac)
  s.loop = true
  s.start(ac.currentTime, Math.random() * 1.5)
  return s
}

/** A running oscillator. */
export function osc (ac, type, f, detune = 0) {
  const o = ac.createOscillator()
  o.type = type
  o.frequency.value = f
  o.detune.value = detune
  o.start()
  return o
}

/** A biquad filter. */
export function filter (ac, type, f, q = 0.7) {
  const n = ac.createBiquadFilter()
  n.type = type
  n.frequency.value = f
  n.Q.value = q
  return n
}

/** A gain node at a value. */
export function gain (ac, value) {
  const g = ac.createGain()
  g.gain.value = value
  return g
}

/** Stops sources and disconnects every node (safe to call twice). */
export function teardown (nodes) {
  for (const n of nodes) {
    try { n.stop?.() } catch {}
    n.disconnect()
  }
  nodes.length = 0
}
