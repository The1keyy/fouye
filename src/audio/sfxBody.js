/**
 * Movement and companion recipes (Phase 12.6): footsteps, jump, landing, Byte's paws, bark and panting.
 * Same voice API as sfx.js. These play often, so they are short, quiet and slightly varied in pitch (the caller
 * passes `pitch`) to avoid the "machine gun" effect of identical repeats.
 */
export const BODY_SFX = {
  // Sneaker on paving: a soft, low noise thump + a tiny scuff.
  step: { priority: 1, build: (v, o) => { v.noise({ type: 'lowpass', f: 420 * o.pitch, a: 0.003, d: 0.07, peak: 0.5 }); v.noise({ type: 'bandpass', f: 2400 * o.pitch, q: 1.5, at: 0.01, d: 0.035, peak: 0.08 }) } },
  stepRun: { priority: 1, build: (v, o) => { v.noise({ type: 'lowpass', f: 520 * o.pitch, a: 0.002, d: 0.06, peak: 0.6 }); v.noise({ type: 'bandpass', f: 2800 * o.pitch, q: 1.2, at: 0.008, d: 0.04, peak: 0.12 }) } },
  jump: { priority: 1, build: (v) => v.noise({ type: 'bandpass', f: 600, f2: 1800, q: 0.9, a: 0.02, d: 0.16, peak: 0.08 }) },
  land: { priority: 2, build: (v, o) => { v.noise({ type: 'lowpass', f: 260, a: 0.002, d: 0.14, peak: 0.45 * (o.weight ?? 1) }); v.tone({ type: 'sine', f: 70, d: 0.12, peak: 0.12 * (o.weight ?? 1) }) } },
  // Byte
  paw: { priority: 1, build: (v, o) => v.noise({ type: 'bandpass', f: 1500 * o.pitch, q: 2, a: 0.002, d: 0.03, peak: 0.25 }) },
  bark: {
    priority: 2,
    build: (v, o) => {
      const p = o.pitch
      v.tone({ type: 'sawtooth', f: 520 * p, f2: 300 * p, a: 0.008, d: 0.11, peak: 0.07, lp: 1900 })
      v.noise({ type: 'bandpass', f: 900 * p, q: 1.4, a: 0.005, d: 0.09, peak: 0.06 })
    }
  },
  barkHappy: {
    priority: 3,
    build: (v) => {
      for (const [at, p] of [[0, 1.08], [0.2, 1.18]]) {
        v.tone({ type: 'sawtooth', f: 560 * p, f2: 340 * p, at, a: 0.008, d: 0.1, peak: 0.07, lp: 2000 })
        v.noise({ type: 'bandpass', f: 950 * p, q: 1.4, at, a: 0.005, d: 0.08, peak: 0.05 })
      }
    }
  },
  pant: { priority: 1, build: (v, o) => v.noise({ type: 'bandpass', f: 1700 * o.pitch, q: 0.9, a: 0.03, d: 0.12, peak: 0.05 }) }
}
