import { panner, lfo, noiseLoop, osc, filter, gain, teardown } from './synth.js'

/**
 * District ambience (Phase 12.3): one quiet, looping "bed" per district, placed in the world.
 *
 *   Hub         a soft two-note beacon tone that slowly beats (the Beacon monument)
 *   Compute     server-room hum: a low mains-like drone, fan hiss and occasional relay ticks
 *   Security    the firewall gate's field: a low fifth with a slow pulse
 *   Identity    the vaults: airy filtered shimmer and a faint high bell tone
 *   Harborwalk  water: two layers of filtered noise rising and falling like small waves
 *
 * Each bed feeds a PannerNode with a linear distance model, so it is loudest in its district and silent beyond
 * `reach`; the districts are far enough apart that at most two beds overlap, quietly (no competing loops).
 * Beds further than `reach + cullMargin` are faded out and disconnected (no audible work), then reconnected with a
 * fade when the player comes back. Built once in `start()`; mode changes never create new loops.
 */
export class Ambience {
  constructor () {
    this.name = 'ambience'
    /** @type {{ id: string, x: number, z: number, reach: number, level: number, out: GainNode, panner: PannerNode, nodes: AudioNode[], on: boolean, off: number }[]} */
    this.beds = []
    this.starts = 0
    this._tick = 0
  }

  /** @param {{ ac: AudioContext, buses: Record<string, GainNode>, voices: import('./voices.js').Voices, config: object, audio: import('./AudioManager.js').AudioManager }} env */
  start ({ ac, buses, voices, config, audio }) {
    if (this.beds.length) return // one set of beds per context, ever
    this.ac = ac
    this.bus = buses.ambience
    this.voices = voices
    this.config = config
    this.audio = audio
    this.starts++
    for (const [id, c] of Object.entries(config.beds)) {
      const nodes = []
      const out = gain(ac, 0)
      BUILD[id](ac, out, nodes)
      const p = panner(ac, { x: c.at[0], y: 1.5, z: c.at[1] }, { refDistance: config.positional.refDistance, maxDistance: c.reach, rolloff: 1 })
      out.connect(p)
      this.beds.push({ id, x: c.at[0], z: c.at[1], reach: c.reach, level: c.level, out, panner: p, nodes: [out, p, ...nodes], on: false, off: 0 })
    }
    this._tick = this._nextTick()
    this.update(0)
  }

  /** Culling (connect near beds, fade + disconnect far ones) and the occasional equipment tick. */
  update (dt) {
    if (!this.beds.length) return
    const l = this.audio.listener
    const now = this.ac.currentTime
    const margin = this.config.cullMargin
    for (const b of this.beds) {
      const d = Math.hypot(l.x - b.x, l.z - b.z)
      if (!b.on && d < b.reach + margin) {
        b.on = true
        b.off = 0
        b.panner.connect(this.bus)
        b.out.gain.cancelScheduledValues(now)
        b.out.gain.setValueAtTime(b.out.gain.value, now)
        b.out.gain.setTargetAtTime(b.level, now, 0.4)
      } else if (b.on && d > b.reach + margin + 2) {
        b.on = false
        b.off = 1 // seconds until the faded bed is disconnected
        b.out.gain.cancelScheduledValues(now)
        b.out.gain.setValueAtTime(b.out.gain.value, now)
        b.out.gain.setTargetAtTime(0, now, 0.15)
      } else if (!b.on && b.off > 0) {
        b.off -= dt
        if (b.off <= 0) b.panner.disconnect()
      }
    }
    // Gentle equipment sounds: a soft relay tick somewhere among the server racks now and then.
    this._tick -= dt
    if (this._tick <= 0) {
      this._tick = this._nextTick()
      const compute = this.beds.find((b) => b.id === 'compute')
      if (compute?.on) {
        const x = compute.x + (Math.random() - 0.5) * 8
        const z = compute.z + (Math.random() - 0.5) * 10
        this.voices.play('equipTick', { at: { x, y: 1 + Math.random(), z }, gain: this.config.equipTick.gain, pitch: 0.85 + Math.random() * 0.3 })
      }
    }
  }

  /** Beds connected right now (for tests and the debug stats). */
  stats () {
    return { beds: this.beds.length, audible: this.beds.filter((b) => b.on).map((b) => b.id), starts: this.starts }
  }

  dispose () {
    for (const b of this.beds) teardown(b.nodes)
    this.beds = []
  }

  /** @private */
  _nextTick () {
    const [a, b] = this.config.equipTick.every
    return a + Math.random() * (b - a)
  }
}

/** Bed recipes: each connects its sources into `out` and records every node in `nodes`. */
const BUILD = {
  hub (ac, out, nodes) {
    const lp = filter(ac, 'lowpass', 900)
    const g = gain(ac, 0.08)
    const a = osc(ac, 'sine', 220)
    const b = osc(ac, 'sine', 330.6) // a fifth, slightly sharp: a slow, calm beating
    const c = osc(ac, 'triangle', 440, 4)
    const cg = gain(ac, 0.25)
    a.connect(g); b.connect(g); c.connect(cg).connect(g)
    g.connect(lp).connect(out)
    nodes.push(lp, g, a, b, c, cg, ...lfo(ac, g.gain, 0.08, 0.03))
  },
  compute (ac, out, nodes) {
    const hum = gain(ac, 0.16)
    const lp = filter(ac, 'lowpass', 320)
    const a = osc(ac, 'triangle', 55)
    const b = osc(ac, 'sawtooth', 110, -6)
    const bg = gain(ac, 0.35)
    a.connect(hum); b.connect(bg).connect(hum)
    hum.connect(lp).connect(out)
    const fan = noiseLoop(ac)
    const bp = filter(ac, 'bandpass', 3800, 0.8)
    const fg = gain(ac, 0.035)
    fan.connect(bp).connect(fg).connect(out)
    nodes.push(hum, lp, a, b, bg, fan, bp, fg, ...lfo(ac, hum.gain, 0.13, 0.04))
  },
  security (ac, out, nodes) {
    const g = gain(ac, 0.1)
    const lp = filter(ac, 'lowpass', 700)
    const a = osc(ac, 'sine', 98)
    const b = osc(ac, 'sine', 147)
    const c = osc(ac, 'triangle', 196, 3)
    const cg = gain(ac, 0.3)
    a.connect(g); b.connect(g); c.connect(cg).connect(g)
    g.connect(lp).connect(out)
    nodes.push(g, lp, a, b, c, cg, ...lfo(ac, g.gain, 0.7, 0.03), ...lfo(ac, lp.frequency, 0.05, 200))
  },
  identity (ac, out, nodes) {
    const air = noiseLoop(ac)
    const bp = filter(ac, 'bandpass', 5200, 4)
    const ag = gain(ac, 0.08)
    air.connect(bp).connect(ag).connect(out)
    const bell = osc(ac, 'sine', 1318.5)
    const bell2 = osc(ac, 'sine', 659.3, 3)
    const bg = gain(ac, 0.012)
    bell.connect(bg); bell2.connect(bg)
    bg.connect(out)
    nodes.push(air, bp, ag, bell, bell2, bg, ...lfo(ac, bp.frequency, 0.07, 1500), ...lfo(ac, bg.gain, 0.11, 0.008))
  },
  harborwalk (ac, out, nodes) {
    const low = noiseLoop(ac)
    const lp = filter(ac, 'lowpass', 420)
    const lg = gain(ac, 0.22)
    low.connect(lp).connect(lg).connect(out)
    const lap = noiseLoop(ac)
    const bp = filter(ac, 'bandpass', 1200, 0.6)
    const pg = gain(ac, 0.05)
    lap.connect(bp).connect(pg).connect(out)
    nodes.push(low, lp, lg, lap, bp, pg, ...lfo(ac, lg.gain, 0.12, 0.12), ...lfo(ac, pg.gain, 0.19, 0.035))
  }
}
