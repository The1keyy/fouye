import { SFX } from './sfx.js'
import { noiseBuffer, panner } from './synth.js'

const LOOKAHEAD = 0.01 // s: schedule slightly ahead so the first sample is never cut (no click)
const FLOOR = 0.0001 // exponential ramps cannot reach 0: ramp to this, then set 0

/**
 * Attack–decay envelope on a gain: 0 → peak (linear, `a` s) → silence (exponential, `d` s) → exactly 0.
 * Starting and ending at zero is what keeps synthesized sounds free of clicks.
 * @returns {number} end time
 */
export function envelope (param, t, a, d, peak) {
  param.setValueAtTime(0, t)
  param.linearRampToValueAtTime(peak, t + a)
  param.exponentialRampToValueAtTime(FLOOR, t + a + d)
  param.setValueAtTime(0, t + a + d + 0.002)
  return t + a + d + 0.004
}

/**
 * One playing sound: the recipe adds tones and noise through `tone()` / `noise()`; every node it makes is
 * tracked and disconnected when the last source ends, so finished sounds leave nothing behind.
 */
class Voice {
  constructor (ac, out, t, gain) {
    this.ac = ac
    this.t = t
    this.end = t
    this.nodes = []
    this.sources = []
    this.out = this._node(ac.createGain())
    this.out.gain.value = gain
    this.out.connect(out)
  }

  /**
   * A pitched tone with its own envelope.
   * @param {{ type?: OscillatorType, f: number, f2?: number, glide?: number, at?: number, a?: number, d: number, peak?: number, lp?: number, detune?: number }} o
   *   at = start offset (s), f2/glide = pitch slide, lp = low-pass cutoff (Hz)
   */
  tone ({ type = 'sine', f, f2 = null, glide = null, at = 0, a = 0.006, d, peak = 0.3, lp = null, detune = 0 }) {
    const t = this.t + at
    const osc = this._source(this.ac.createOscillator())
    osc.type = type
    osc.frequency.setValueAtTime(f, t)
    if (f2) osc.frequency.exponentialRampToValueAtTime(f2, t + (glide ?? a + d))
    if (detune) osc.detune.value = detune
    const g = this._node(this.ac.createGain())
    const end = envelope(g.gain, t, a, d, peak)
    let tail = osc.connect(g)
    if (lp) {
      const f = this._node(this.ac.createBiquadFilter())
      f.type = 'lowpass'
      f.frequency.value = lp
      tail = g.connect(f)
    }
    tail.connect(this.out)
    this._schedule(osc, t, end)
  }

  /**
   * Filtered noise with its own envelope (clicks, hisses, thuds, swooshes).
   * @param {{ type?: BiquadFilterType, f: number, f2?: number, q?: number, at?: number, a?: number, d: number, peak?: number }} o
   */
  noise ({ type = 'bandpass', f, f2 = null, q = 1, at = 0, a = 0.004, d, peak = 0.3 }) {
    const t = this.t + at
    const src = this._source(this.ac.createBufferSource())
    src.buffer = noiseBuffer(this.ac)
    src.loop = true
    const filter = this._node(this.ac.createBiquadFilter())
    filter.type = type
    filter.Q.value = q
    filter.frequency.setValueAtTime(f, t)
    if (f2) filter.frequency.exponentialRampToValueAtTime(f2, t + a + d)
    const g = this._node(this.ac.createGain())
    const end = envelope(g.gain, t, a, d, peak)
    src.connect(filter).connect(g).connect(this.out)
    this._schedule(src, t, end, Math.random() * 1.5)
  }

  /** @private */
  _node (n) { this.nodes.push(n); return n }
  /** @private */
  _source (s) { this.nodes.push(s); this.sources.push(s); return s }
  /** @private */
  _schedule (src, t, end, offset = 0) {
    if (offset) src.start(t, offset)
    else src.start(t)
    src.stop(end)
    this.end = Math.max(this.end, end)
  }
}

/**
 * The one-shot player (Phase 12.2/12.4): voice limit, priorities, positional output and cleanup.
 * Recipes (sfx.js) are `{ priority, build(voice, opts) }`.
 */
export class Voices {
  /**
   * @param {{ ac: AudioContext, out: AudioNode, config: typeof import('../config.js').config.audio, recipes?: Record<string, { priority?: number, build: Function }> }} opts
   */
  constructor ({ ac, out, config, recipes = SFX }) {
    this.ac = ac
    this.out = out
    this.config = config
    this.recipes = recipes
    /** @type {Set<Voice>} */
    this.active = new Set()
    this.played = {}
    this.skipped = 0
    this.peak = 0
    this.lastPlayed = -Infinity // ac time of the last sound (toasts skip their generic sound right after one)
  }

  /**
   * @param {string} name
   * @param {{ gain?: number, pitch?: number, at?: { x: number, y?: number, z: number }, delay?: number, priority?: number }} [opts]
   * @returns {boolean}
   */
  play (name, opts = {}) {
    const recipe = this.recipes[name]
    if (!recipe) return false
    const priority = opts.priority ?? recipe.priority ?? 1
    if (this.active.size >= this.config.maxVoices) {
      const victim = [...this.active].find((v) => v.priority < priority)
      if (!victim) { this.skipped++; return false }
      this._steal(victim) // a less important sound fades out quickly to make room
    }
    const t = this.ac.currentTime + LOOKAHEAD + (opts.delay ?? 0)
    let out = this.out
    let panner = null
    if (opts.at) {
      panner = this._panner(opts.at)
      out = panner
    }
    const v = new Voice(this.ac, out, t, (opts.gain ?? 1) * (recipe.gain ?? 1))
    v.priority = priority
    v.name = name
    if (panner) v.nodes.push(panner)
    recipe.build(v, { pitch: opts.pitch ?? 1, ...opts })
    if (!v.sources.length) { this._finish(v); return false }
    // The voice is over when all of its sources have ended: then every node is disconnected.
    for (const s of v.sources) s.onended = () => { s._done = true; if (v.sources.every((x) => x._done)) this._finish(v) }
    this.active.add(v)
    this.peak = Math.max(this.peak, this.active.size)
    this.played[name] = (this.played[name] ?? 0) + 1
    this.lastPlayed = this.ac.currentTime
    return true
  }

  stats () {
    return { voices: this.active.size, peakVoices: this.peak, played: { ...this.played }, skipped: this.skipped }
  }

  dispose () {
    for (const v of [...this.active]) this._finish(v)
  }

  /** @private */
  _panner (at) {
    const p = panner(this.ac, at, this.config.positional)
    p.connect(this.out)
    return p
  }

  /** Fades a playing voice out in ~20 ms (a hard stop would click), then it ends normally. @private */
  _steal (v) {
    this.active.delete(v)
    const now = this.ac.currentTime
    const g = v.out.gain
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(now)
    else g.cancelScheduledValues(now)
    g.setTargetAtTime(0, now, 0.006)
    for (const s of v.sources) if (!s._done) s.stop(now + 0.04)
  }

  /** A finished voice: disconnect every node it made. @private */
  _finish (v) {
    if (v._finished) return
    v._finished = true
    this.active.delete(v)
    for (const s of v.sources) s.onended = null
    for (const n of v.nodes) n.disconnect()
  }
}
