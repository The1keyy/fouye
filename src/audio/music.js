import { Voices } from './voices.js'
import { lfo, osc, filter, gain, teardown } from './synth.js'

/** MIDI note → Hz. */
const hz = (m) => 440 * 2 ** ((m - 69) / 12)

/**
 * A calm, original chord loop (Am7 → Fmaj7 → C → Em7) written for FOUYE. Four pad notes move by small steps
 * (smooth voice leading), and the bass gives the root. Plucks pick from the A minor pentatonic.
 */
const CHORDS = [
  { pad: [57, 60, 64, 67], bass: 45 },
  { pad: [57, 60, 64, 65], bass: 41 },
  { pad: [55, 60, 64, 67], bass: 48 },
  { pad: [55, 59, 64, 67], bass: 40 }
]
const PENTATONIC = [69, 72, 74, 76, 79, 81]

/** The pluck "instrument": a soft triangle note with a quiet octave, long gentle decay. */
const PLUCK = {
  pluck: {
    priority: 1,
    build: (v, o) => {
      v.tone({ type: 'triangle', f: o.f, a: 0.012, d: 1.8, peak: 0.05, lp: 2400 })
      v.tone({ type: 'sine', f: o.f * 2, a: 0.01, d: 0.9, peak: 0.012 })
    }
  }
}

/**
 * Background music (Phase 12.3): one generative, instrumental pad, synthesized live. Nothing is a recording and
 * nothing is borrowed from existing music.
 *
 * The pad is built once (`start`) from persistent oscillators: four chord notes (two slightly detuned saw waves
 * each, through one slowly moving low-pass filter) and a sine bass. Every `chordTime` seconds the notes glide to the
 * next chord (`setTargetAtTime`, no retriggering → no clicks). Sparse plucks add a little melody.
 *
 * Moods only move levels and the filter: `menu` (a little brighter, more plucks), `play` (quieter, darker, sparse
 * plucks: the music stays behind the game's sounds), `focus` (Challenge Mode: slightly brighter and busier). The
 * pause menu ducks the whole music bus in AudioManager. Changing state never starts a second pad.
 */
export class Music {
  constructor () {
    this.name = 'music'
    this.nodes = []
    this.notes = [] // [[osc, osc], …] per pad note
    this.mood = 'menu'
    this.chord = 0
    this.starts = 0
  }

  /** @param {{ ac: AudioContext, buses: Record<string, GainNode>, config: object }} env */
  start ({ ac, buses, config }) {
    if (this.nodes.length) return // exactly one pad per context
    this.ac = ac
    this.config = config.music
    this.starts++
    const n = this.nodes
    this.level = gain(ac, 0) // fades in, then follows the mood
    this.cutoff = filter(ac, 'lowpass', this.config.moods[this.mood].cutoff, 0.5)
    this.cutoff.connect(this.level).connect(buses.music)
    n.push(this.level, this.cutoff, ...lfo(ac, this.cutoff.frequency, 0.05, 220))
    const chord = CHORDS[0]
    for (const m of chord.pad) {
      const g = gain(ac, 0.045)
      const pair = [osc(ac, 'sawtooth', hz(m), -7), osc(ac, 'sawtooth', hz(m), 7)]
      for (const o of pair) o.connect(g)
      g.connect(this.cutoff)
      this.notes.push(pair)
      n.push(g, ...pair)
    }
    this.bass = osc(ac, 'sine', hz(chord.bass))
    const bg = gain(ac, 0.09)
    this.bass.connect(bg).connect(this.level)
    n.push(this.bass, bg)
    this.plucks = new Voices({ ac, out: this.level, config: { ...config, maxVoices: 3 }, recipes: PLUCK })
    this._chordTimer = this.config.chordTime
    this._pluckTimer = 2
    this._applyMood(this.config.fadeIn)
  }

  /** Game state → mood (the pause duck is done on the bus by AudioManager). */
  setMode (mode) {
    if (mode === 'MENU') this.setMood('menu')
    else if (mode === 'FREE_ROAM' && this.mood === 'menu') this.setMood('play')
  }

  /**
   * @param {'menu'|'play'|'focus'} mood
   */
  setMood (mood) {
    if (mood === this.mood || !this.config?.moods[mood]) { this.mood = mood; return }
    this.mood = mood
    if (this.nodes.length) this._applyMood(1.5)
  }

  update (dt) {
    if (!this.nodes.length) return
    this._chordTimer -= dt
    if (this._chordTimer <= 0) {
      this._chordTimer = this.config.chordTime
      this.chord = (this.chord + 1) % CHORDS.length
      const c = CHORDS[this.chord]
      const now = this.ac.currentTime
      const tau = this.config.glide / 3
      c.pad.forEach((m, i) => { for (const o of this.notes[i]) o.frequency.setTargetAtTime(hz(m), now, tau) })
      this.bass.frequency.setTargetAtTime(hz(c.bass), now, tau)
    }
    this._pluckTimer -= dt
    if (this._pluckTimer <= 0) {
      const [a, b] = this.config.moods[this.mood].pluck
      this._pluckTimer = a + Math.random() * (b - a)
      const m = PENTATONIC[Math.floor(Math.random() * PENTATONIC.length)]
      this.plucks.play('pluck', { f: hz(m) })
    }
  }

  /** Persistent loops (oscillators) and plucks: the "no duplicated loops" check reads this. */
  stats () {
    return { starts: this.starts, oscillators: this.nodes.filter((x) => x.frequency && x.start).length, mood: this.mood, chord: this.chord, plucks: this.plucks?.active.size ?? 0 }
  }

  dispose () {
    this.plucks?.dispose()
    teardown(this.nodes)
    this.notes = []
  }

  /** @private */
  _applyMood (time) {
    const m = this.config.moods[this.mood]
    const now = this.ac.currentTime
    for (const [param, value] of [[this.level.gain, m.level], [this.cutoff.frequency, m.cutoff]]) {
      if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now)
      else param.cancelScheduledValues(now)
      param.setTargetAtTime(value, now, time / 3)
    }
  }
}
