import { SOUND_TEXT } from '../content/audio.js'
import { Voices } from './voices.js'

/** The browser's AudioContext (created lazily, only after a user gesture). */
const defaultContext = () => new (globalThis.AudioContext ?? globalThis.webkitAudioContext)()
const GESTURES = ['pointerdown', 'keydown']
const BUSES = ['music', 'ambience', 'sfx']

/**
 * Audio system (Phase 12): one AudioContext, created on the first user gesture (browser autoplay policy), and a
 * small mixer:
 *
 *   music ──┐
 *   ambience┼─► master ─► makeup ─► limiter ─► speakers
 *   sfx ────┘
 *
 * Every sound is synthesized (sfx recipes, generative music, ambience beds): no audio files. Nothing else in the
 * game calls audio code: sounds react to EventBus events (`soundEvents.js`), and movement sounds read the
 * player's and the dog's gait (`movementSounds.js`).
 *
 * Volumes come from Settings (`masterVolume`, `musicVolume`, `ambienceVolume`, `sfxVolume`, `muted`), persisted
 * like every setting. A slider value v is heard as gain v² (closer to how loudness is perceived) times the bus's
 * mix level. Gain changes ramp (`config.audio.rampTime`), so moving a slider or muting never clicks.
 * The pause menu ducks music and ambience; the main menu plays music and a quiet ambience; a hidden tab
 * suspends the context (no sound, no CPU).
 *
 * Modules (`music`, `ambience`, `movement`, `eventMap`) are attached with `use()` and get
 * `{ ac, buses, voices, config }` when the context exists; each has optional `start()`, `update(dt)`, `setMode()`
 * and `dispose()`.
 */
export class AudioManager {
  /**
   * @param {object} opts
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {import('../core/InputManager.js').InputManager} opts.input the `mute` action (M)
   * @param {import('../core/Settings.js').Settings} opts.settings
   * @param {typeof import('../config.js').config.audio} opts.config
   * @param {(out: { x: number, y: number, z: number, fx: number, fz: number }) => void} [opts.getListener]
   * @param {() => AudioContext} [opts.createContext]
   * @param {Document} [opts.doc]
   * @param {boolean} [opts.enabled] false = never create a context (`?noaudio`, performance comparisons)
   * @param {{ isActive: boolean }|null} [opts.activation] `navigator.userActivation`: a key like Shift or Esc is not
   *   a user activation, and a context created then would start suspended (with a browser warning)
   */
  constructor ({ events, input, settings, config, getListener = null, createContext = defaultContext, doc = globalThis.document, enabled = true, activation = globalThis.navigator?.userActivation ?? null }) {
    this.events = events
    this.input = input
    this.settings = settings
    this.config = config
    this.getListener = getListener
    this.createContext = createContext
    this.doc = doc
    this.enabled = enabled
    /** @type {AudioContext|null} */
    this.ac = null
    this.buses = null
    this.voices = null
    this.mode = 'BOOT'
    this.modules = []
    this.contextsCreated = 0
    this.culled = 0 // positional sounds skipped because they were out of earshot
    this._listenerTimer = 0
    /** Latest listener pose (the player's ears), read by the ambience culling. */
    this.listener = { x: 0, y: 1.6, z: 0, fx: 0, fz: -1 }
    this.activation = activation
    this._gesture = () => { if (!this.activation || this.activation.isActive) this.unlock() }
    this._visibility = () => this._syncVisibility()
    if (enabled && doc) {
      for (const g of GESTURES) doc.addEventListener(g, this._gesture, true)
      doc.addEventListener('visibilitychange', this._visibility)
    }
    this._offs = [
      events.on('settings:changed', ({ key }) => { if (key === '*' || /Volume$|^muted$/.test(key)) this.applyVolumes() }),
      events.on('state:changed', ({ to }) => this.setMode(to))
    ]
  }

  /** Attaches a sound module (music, ambience, movement, event map). @returns {object} the module */
  use (module) {
    this.modules.push(module)
    if (this.ac) this._startModule(module)
    return module
  }

  /** True once the context exists and runs (sound can be heard). */
  get running () {
    return this.ac?.state === 'running'
  }

  get muted () {
    return this.settings.get('muted')
  }

  /**
   * Creates the context on the first user gesture (later calls only resume it). Safe to call any number of
   * times: there is never more than one AudioContext.
   */
  unlock () {
    if (!this.enabled) return
    if (!this.ac) {
      try {
        this.ac = this.createContext()
      } catch {
        this.enabled = false // no Web Audio: the game stays fully playable (every sound has a visual twin)
        this._removeGestures()
        return
      }
      this.contextsCreated++
      this._build()
    }
    if (this.ac.state === 'suspended' && !this.doc?.hidden) {
      this.ac.resume().then(() => { if (this.running) this._removeGestures() }).catch(() => {})
    } else if (this.running) {
      this._removeGestures()
    }
  }

  /** M: mute / unmute (saved like every setting) with a short confirmation. */
  toggleMute () {
    const muted = this.settings.set('muted', !this.muted)
    this.events.emit('hud:toast', { ...(muted ? SOUND_TEXT.muted : SOUND_TEXT.unmuted), kind: 'info', duration: 3, tag: 'sound' })
    return muted
  }

  /** Game state → mix (main menu: music + quiet ambience; pause: ducked). */
  setMode (mode) {
    this.mode = mode
    this.applyVolumes()
    for (const m of this.modules) m.setMode?.(mode)
  }

  /** Pushes the slider values, mute and the current ducking into the bus gains (ramped). */
  applyVolumes () {
    if (!this.buses) return
    const s = this.settings
    const curve = (v) => v * v
    const { duck, mix } = this.config
    const paused = this.mode === 'PAUSED'
    const targets = {
      master: s.get('muted') ? 0 : curve(s.get('masterVolume')),
      music: mix.music * curve(s.get('musicVolume')) * (paused ? duck.paused : 1),
      ambience: mix.ambience * curve(s.get('ambienceVolume')) * (paused ? duck.paused : this.mode === 'MENU' ? duck.menuAmbience : 1),
      sfx: mix.sfx * curve(s.get('sfxVolume'))
    }
    for (const [bus, value] of Object.entries(targets)) this.rampGain(this.buses[bus].gain, value)
    this.targets = targets
  }

  /**
   * Smoothly moves a gain to a value (no zipper noise or clicks).
   * @param {AudioParam} param
   * @param {number} value
   * @param {number} [time] seconds to (about) reach it
   */
  rampGain (param, value, time = this.config.rampTime) {
    const now = this.ac.currentTime
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now)
    else param.cancelScheduledValues(now)
    param.setTargetAtTime(value, now, time / 3)
  }

  /**
   * Plays a one-shot sound by name (see sfx.js). No-op until the context runs.
   * @param {string} name
   * @param {{ gain?: number, pitch?: number, at?: { x: number, z: number, y?: number }, delay?: number, priority?: number }} [opts]
   * @returns {boolean} true if it was scheduled
   */
  play (name, opts) {
    if (!this.voices || !this.running) return false
    // A positional sound beyond the silent distance would only cost CPU: skip it (e.g. packet ticks at a far gate).
    if (opts?.at && Math.hypot(opts.at.x - this.listener.x, opts.at.z - this.listener.z) > this.config.positional.maxDistance) {
      this.culled++
      return false
    }
    return this.voices.play(name, opts)
  }

  /** @param {number} dt */
  update (dt) {
    if (this.input.wasActionPressed('mute')) this.toggleMute()
    if (!this.running) return
    this._listenerTimer -= dt
    if (this._listenerTimer <= 0 && this.getListener) {
      this._listenerTimer = 1 / this.config.listenerHz
      this._moveListener()
    }
    for (const m of this.modules) m.update?.(dt)
  }

  /** Numbers for tests and the debug panel (no audio is analysed here). */
  stats () {
    return {
      enabled: this.enabled,
      state: this.ac?.state ?? 'none',
      contexts: this.contextsCreated,
      mode: this.mode,
      muted: this.muted,
      gains: this.buses ? Object.fromEntries(Object.entries(this.buses).filter(([k]) => k !== 'limiter' && k !== 'makeup').map(([k, b]) => [k, b.gain.value])) : null,
      targets: this.targets ?? null,
      culled: this.culled,
      ...(this.voices?.stats() ?? {}),
      modules: Object.fromEntries(this.modules.map((m) => [m.name, m.stats?.() ?? true]))
    }
  }

  dispose () {
    this._removeGestures()
    this.doc?.removeEventListener('visibilitychange', this._visibility)
    this._offs.forEach((off) => off())
    for (const m of this.modules) m.dispose?.()
    this.modules = []
    this.voices?.dispose()
    this.ac?.close().catch(() => {})
    this.ac = null
    this.buses = null
  }

  // ---------------- internals ----------------

  /** @private */
  _build () {
    const ac = this.ac
    const limiter = ac.createDynamicsCompressor() // a gentle safety limiter on the whole mix
    limiter.threshold.value = -8
    limiter.knee.value = 6
    limiter.ratio.value = 6
    limiter.attack.value = 0.004
    limiter.release.value = 0.25
    limiter.connect(ac.destination)
    const makeup = ac.createGain() // fixed level lift (recipes are written with lots of headroom)
    makeup.gain.value = this.config.makeup
    makeup.connect(limiter)
    const master = ac.createGain()
    master.gain.value = 0 // fades in (applyVolumes): the first sound never pops
    master.connect(makeup)
    this.buses = { master, limiter, makeup }
    for (const name of BUSES) {
      const g = ac.createGain()
      g.gain.value = 0
      g.connect(master)
      this.buses[name] = g
    }
    this.voices = new Voices({ ac, out: this.buses.sfx, config: this.config })
    this.applyVolumes()
    for (const m of this.modules) this._startModule(m)
  }

  /** @private */
  _startModule (m) {
    m.start?.({ ac: this.ac, buses: this.buses, voices: this.voices, config: this.config, audio: this })
    m.setMode?.(this.mode)
  }

  /** @private */
  _moveListener () {
    const l = this.listener
    this.getListener(l)
    const L = this.ac.listener
    const t = this.ac.currentTime
    const tau = 1 / this.config.listenerHz / 2 // glide between updates (no zipper noise)
    if (L.positionX) {
      L.positionX.setTargetAtTime(l.x, t, tau)
      L.positionY.setTargetAtTime(l.y, t, tau)
      L.positionZ.setTargetAtTime(l.z, t, tau)
      L.forwardX.setTargetAtTime(l.fx, t, tau)
      L.forwardY.setTargetAtTime(0, t, tau)
      L.forwardZ.setTargetAtTime(l.fz, t, tau)
    } else {
      L.setPosition?.(l.x, l.y, l.z) // older Safari
      L.setOrientation?.(l.fx, 0, l.fz, 0, 1, 0)
    }
  }

  /** @private */
  _syncVisibility () {
    if (!this.ac) return
    if (this.doc.hidden) this.ac.suspend().catch(() => {})
    else this.ac.resume().catch(() => {})
  }

  /** @private */
  _removeGestures () {
    if (!this.doc) return
    for (const g of GESTURES) this.doc.removeEventListener(g, this._gesture, true)
  }
}
