import { BODY_SFX } from './sfxBody.js'

/**
 * Synthesized sound recipes (Phase 12.2): `{ priority, gain?, build(voice, { pitch }) }`.
 * A voice offers `tone({ type, f, f2, a, d, peak, at, lp })` and `noise({ type, f, f2, q, a, d, peak, at })`;
 * every partial has its own envelope that starts and ends at zero.
 *
 * Sound identity: soft sine/triangle "glass" tones in one musical palette (A minor pentatonic around C major),
 * so the game sounds like one system. Good news rises (major intervals), problems fall (a soft minor
 * second or a low thud, never a harsh alarm). Allow vs deny and grant vs deny differ in timbre AND pitch,
 * so they are easy to tell apart even at low volume.
 *
 * Priority: 1 = background detail (ticks, steps), 2 = normal feedback, 3 = must be heard (results, failures).
 */

/** MIDI note → Hz. */
export const hz = (m) => 440 * 2 ** ((m - 69) / 12)
const C5 = 72; const E5 = 76; const G5 = 79; const A4 = 69; const D5 = 74; const A5 = 81; const C6 = 84; const E6 = 88

const chime = (v, notes, { step = 0.07, d = 0.35, peak = 0.16, type = 'sine', p = 1 } = {}) =>
  notes.forEach((m, i) => v.tone({ type, f: hz(m) * p, at: i * step, d, peak }))

export const UI_SFX = {
  // Interface (quiet, short: they happen often)
  uiMove: { priority: 1, build: (v, o) => v.tone({ f: hz(E6) * o.pitch, d: 0.035, peak: 0.05 }) },
  uiSelect: { priority: 2, build: (v, o) => { v.tone({ f: hz(A5) * o.pitch, d: 0.05, peak: 0.08 }); v.tone({ f: hz(E6) * o.pitch, at: 0.03, d: 0.06, peak: 0.06 }) } },
  uiOpen: { priority: 2, build: (v) => { v.tone({ type: 'triangle', f: hz(C5), f2: hz(G5), d: 0.12, peak: 0.07, lp: 2400 }); v.noise({ type: 'bandpass', f: 1800, f2: 4200, q: 0.8, d: 0.1, peak: 0.025 }) } },
  uiClose: { priority: 2, build: (v) => { v.tone({ type: 'triangle', f: hz(G5), f2: hz(C5), d: 0.1, peak: 0.06, lp: 2000 }); v.noise({ type: 'bandpass', f: 3600, f2: 1500, q: 0.8, d: 0.08, peak: 0.02 }) } },
  confirm: { priority: 2, build: (v) => chime(v, [C5, G5], { step: 0.06, d: 0.22, peak: 0.11 }) },
  notify: { priority: 1, build: (v) => chime(v, [E5, A5], { step: 0.08, d: 0.3, peak: 0.08 }) },
  warning: { priority: 2, build: (v) => { v.tone({ type: 'triangle', f: hz(A4), d: 0.16, peak: 0.12, lp: 1800 }); v.tone({ type: 'triangle', f: hz(A4), at: 0.2, d: 0.16, peak: 0.1, lp: 1800 }) } },
  error: { priority: 3, build: (v) => { v.tone({ type: 'triangle', f: hz(E5), d: 0.12, peak: 0.13, lp: 1600 }); v.tone({ type: 'triangle', f: hz(E5 - 1), f2: hz(E5 - 5), at: 0.13, d: 0.3, peak: 0.12, lp: 1400 }) } },
  objective: { priority: 2, build: (v) => chime(v, [G5, C6], { step: 0.09, d: 0.32, peak: 0.1 }) },
  discover: { priority: 2, build: (v) => chime(v, [C5, E5, G5, C6], { step: 0.06, d: 0.4, peak: 0.08 }) },
  arrive: { priority: 2, build: (v) => chime(v, [G5, D5 + 12], { step: 0.11, d: 0.45, peak: 0.09 }) },
  toggle: { priority: 1, build: (v) => v.tone({ type: 'triangle', f: hz(D5), f2: hz(A5), d: 0.08, peak: 0.06, lp: 2600 }) },

  // Challenge Mode
  missionIntro: { priority: 3, build: (v) => { chime(v, [A4, E5, A5], { step: 0.16, d: 0.9, peak: 0.1, type: 'triangle' }); v.noise({ type: 'lowpass', f: 300, f2: 1600, a: 0.4, d: 0.8, peak: 0.03 }) } },
  objectiveDone: { priority: 2, build: (v) => chime(v, [E5, G5, C6], { step: 0.07, d: 0.42, peak: 0.11 }) },
  waveStart: { priority: 2, build: (v) => { v.tone({ type: 'sawtooth', f: hz(A4 - 12), f2: hz(A4), a: 0.25, d: 0.5, peak: 0.07, lp: 900 }); v.tone({ f: hz(E5), at: 0.5, d: 0.3, peak: 0.07 }) } },
  missionSuccess: { priority: 3, build: (v) => { chime(v, [C5, E5, G5, C6, E6], { step: 0.09, d: 0.8, peak: 0.1 }); v.tone({ type: 'triangle', f: hz(C5 - 12), a: 0.02, d: 1.1, peak: 0.08, lp: 900 }) } },
  missionFail: { priority: 3, build: (v) => { v.tone({ type: 'triangle', f: hz(E5), d: 0.3, peak: 0.1, lp: 1500 }); v.tone({ type: 'triangle', f: hz(C5), at: 0.22, d: 0.35, peak: 0.1, lp: 1400 }); v.tone({ type: 'triangle', f: hz(A4), at: 0.44, d: 0.7, peak: 0.1, lp: 1200 }) } },
  star: { priority: 3, build: (v, o) => { v.tone({ f: hz(E6) * o.pitch, d: 0.5, peak: 0.1 }); v.tone({ f: hz(E6 + 7) * o.pitch, at: 0.02, d: 0.35, peak: 0.04 }) } },
  unlock: { priority: 3, build: (v) => { chime(v, [G5, C6, E6], { step: 0.05, d: 0.5, peak: 0.08 }); v.noise({ type: 'highpass', f: 5000, d: 0.25, peak: 0.02 }) } },

  // Infrastructure
  powerOn: { priority: 2, build: (v) => { v.tone({ type: 'triangle', f: hz(A4 - 12), f2: hz(A4), a: 0.02, d: 0.3, peak: 0.1, lp: 1400 }); v.tone({ f: hz(E5), at: 0.18, d: 0.22, peak: 0.07 }) } },
  powerOff: { priority: 2, build: (v) => v.tone({ type: 'triangle', f: hz(A4), f2: hz(A4 - 15), a: 0.01, d: 0.35, peak: 0.1, lp: 1200 }) },
  connect: { priority: 2, build: (v) => { v.tone({ type: 'triangle', f: hz(A4 - 12), f2: hz(A4), a: 0.02, d: 0.28, peak: 0.09, lp: 1400 }); chime(v, [E5, A5], { step: 0.07, d: 0.25, peak: 0.07 }); v.noise({ type: 'bandpass', f: 2500, q: 2, at: 0.1, d: 0.05, peak: 0.03 }) } },
  serverFail: { priority: 3, build: (v) => { v.noise({ type: 'bandpass', f: 1200, f2: 300, q: 1.2, d: 0.45, peak: 0.12 }); v.tone({ type: 'triangle', f: hz(D5), f2: hz(D5 - 12), a: 0.01, d: 0.5, peak: 0.11, lp: 1100 }) } },
  interact: { priority: 2, build: (v) => v.tone({ f: hz(A5), d: 0.06, peak: 0.08 }) },
  inspect: { priority: 2, build: (v) => { v.tone({ f: hz(E5), d: 0.08, peak: 0.06 }); v.tone({ f: hz(A5), at: 0.05, d: 0.12, peak: 0.06 }) } },
  requestSend: { priority: 2, build: (v) => { v.tone({ f: hz(A5), f2: hz(E6), d: 0.12, peak: 0.07 }); v.noise({ type: 'bandpass', f: 3000, f2: 6000, q: 1.5, d: 0.1, peak: 0.02 }) } },
  requestOk: { priority: 2, build: (v) => chime(v, [A5, E6], { step: 0.06, d: 0.28, peak: 0.09 }) },
  requestFail: { priority: 2, build: (v) => { v.tone({ type: 'triangle', f: hz(E5), f2: hz(C5), d: 0.25, peak: 0.1, lp: 1500 }); v.noise({ type: 'lowpass', f: 600, d: 0.12, peak: 0.05 }) } },

  equipTick: { priority: 1, build: (v, o) => { v.noise({ type: 'bandpass', f: 3200 * o.pitch, q: 6, a: 0.002, d: 0.02, peak: 0.12 }); v.tone({ f: 1760 * o.pitch, at: 0.004, d: 0.03, peak: 0.015 }) } }, // relay click near the racks

  // Security
  ruleApplied: { priority: 2, build: (v) => { v.noise({ type: 'bandpass', f: 2200, q: 3, d: 0.03, peak: 0.06 }); v.tone({ f: hz(D5 + 12), at: 0.02, d: 0.08, peak: 0.05 }) } },
  packetAllow: { priority: 1, build: (v) => v.tone({ f: hz(E6), d: 0.05, peak: 0.05 }) }, // a light, high "tick"
  packetBlock: { priority: 1, build: (v) => { v.noise({ type: 'bandpass', f: 900, f2: 220, q: 2, d: 0.16, peak: 0.08 }); v.tone({ type: 'triangle', f: hz(A4 - 12), d: 0.12, peak: 0.05, lp: 700 }) } }, // a low "zap"
  securityWarn: { priority: 2, build: (v) => { v.tone({ type: 'triangle', f: hz(D5), a: 0.03, d: 0.22, peak: 0.08, lp: 1600 }); v.tone({ type: 'triangle', f: hz(D5 - 1), at: 0.26, a: 0.03, d: 0.3, peak: 0.07, lp: 1500 }) } }, // soft falling pulse
  breach: { priority: 3, build: (v) => { v.tone({ type: 'triangle', f: hz(A5), d: 0.14, peak: 0.09, lp: 2200 }); v.tone({ type: 'triangle', f: hz(A5 - 1), at: 0.16, d: 0.14, peak: 0.09, lp: 2200 }); v.tone({ type: 'triangle', f: hz(A5), at: 0.32, d: 0.2, peak: 0.08, lp: 2200 }) } },
  accessGranted: { priority: 2, build: (v) => { chime(v, [C5 + 12, G5 + 12], { step: 0.07, d: 0.3, peak: 0.08 }) } }, // bright two-note "unlock"
  accessDenied: { priority: 2, build: (v) => { v.tone({ type: 'square', f: hz(A4 - 24), d: 0.09, peak: 0.05, lp: 500 }); v.tone({ type: 'square', f: hz(A4 - 24), at: 0.13, d: 0.11, peak: 0.05, lp: 500 }) } }, // low double "bonk"
  doorOpen: { priority: 1, build: (v) => { v.noise({ type: 'lowpass', f: 300, f2: 1200, a: 0.05, d: 0.45, peak: 0.12 }); v.tone({ type: 'triangle', f: hz(A4 - 24), d: 0.3, peak: 0.06, lp: 300 }) } },
  doorClose: { priority: 1, build: (v) => { v.noise({ type: 'lowpass', f: 1000, f2: 250, a: 0.03, d: 0.35, peak: 0.16 }); v.noise({ type: 'bandpass', f: 1600, q: 4, at: 0.36, d: 0.03, peak: 0.12 }) } },
  pendantSecure: { priority: 1, build: (v) => v.tone({ f: hz(C6), d: 0.4, peak: 0.05 }) },
  pendantThreat: { priority: 2, build: (v) => { v.tone({ type: 'triangle', f: hz(A5), d: 0.12, peak: 0.06, lp: 2000 }); v.tone({ type: 'triangle', f: hz(G5 + 1), at: 0.13, d: 0.2, peak: 0.06, lp: 2000 }) } },
  ...BODY_SFX
}

export const SFX = UI_SFX
