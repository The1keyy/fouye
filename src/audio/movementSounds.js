/**
 * Character and companion sounds (Phase 12.6), driven by the same gait clocks that animate the bodies.
 *
 * CG CONCEPT: Animation-synchronised sound (gait phase as an event marker).
 * CharacterAnimator and DogAnimator advance a gait `phase` in [0, 1) by distance travelled ÷ stride length, and
 * the feet plant at phase 0 and 0.5. Playing a step whenever the phase crosses one of those two marks keeps every
 * footstep on the frame its foot lands, at any speed: faster movement → faster phase → faster cadence, with no
 * separate timer that could drift. The same rule gives Byte's paw pairs. No steps while airborne (the phase is
 * frozen and `grounded` is false), standing still (speed below `minSpeed`) or outside gameplay.
 *
 * Also: jump (whoosh) and landing (a thud whose weight follows the touchdown speed; small step-downs are silent),
 * Byte's rare bark when you arrive somewhere (cooldown + chance, so it stays a charming surprise), a few pants
 * after a long run, and a happy double bark when a mission succeeds (with his celebration animation).
 */
export class MovementSounds {
  /**
   * @param {object} opts
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {{ controller: { speed: number, grounded: boolean }, animator: { phase: number } }} opts.player
   * @param {{ controller: { speed: number, sitting: boolean, position: { x: number, z: number } }, animator: { phase: number, party?: number } }|null} [opts.dog]
   * @param {() => boolean} opts.isActive true while the character can move (Free Roam / missions, not menus or pause)
   * @param {() => number} [opts.random]
   */
  constructor ({ events, player, dog = null, isActive, random = Math.random }) {
    this.name = 'movement'
    this.events = events
    this.player = player
    this.dog = dog
    this.isActive = isActive
    this.random = random
    this.counts = { steps: 0, paws: 0, barks: 0, happy: 0, pants: 0, jumps: 0, lands: 0 } // barks = arrival barks only
    this._barkPlayed = null // time of the last arrival bark actually played (for stats().minBarkGap)
    this._minBarkGap = Infinity
    this._offs = []
    this._prevPhase = null
    this._prevDogPhase = null
    this._time = 0
    this._lastBark = -Infinity
    this._lastHappy = -Infinity
    this._lastPant = -Infinity
    this._dogRun = 0
  }

  /** @param {{ audio: import('./AudioManager.js').AudioManager, config: object }} env */
  start ({ audio, config }) {
    if (this._offs.length) return
    this.audio = audio
    this.steps = config.steps
    this.dogCfg = config.dog
    const on = (name, fn) => this._offs.push(this.events.on(name, fn))
    on('player:jumped', () => { if (this.isActive() && this._play('jump')) this.counts.jumps++ })
    on('player:landed', ({ speed = 0 } = {}) => {
      if (!this.isActive() || speed < this.steps.minLanding) return
      const weight = Math.min(1, Math.max(0.3, speed / this.steps.hardLanding))
      if (this._play('land', { weight, gain: 0.6 + 0.4 * weight })) this.counts.lands++
    })
    if (this.dog) {
      on('nav:arrived', () => this._bark())
      on('challenge:finished', ({ success }) => {
        if (!success || this._time - this._lastHappy < this.dogCfg.happyCooldown) return
        this._lastHappy = this._time
        if (this._play('barkHappy', { at: this._dogAt(), delay: 0.25 })) this.counts.happy++
      })
    }
  }

  update (dt) {
    this._time += dt
    if (!this.isActive()) { this._prevPhase = null; this._prevDogPhase = null; return }
    // Player footsteps on the gait markers.
    const c = this.player.controller
    const phase = this.player.animator.phase
    if (this._prevPhase !== null && crossed(this._prevPhase, phase) && c.grounded && c.speed > this.steps.minSpeed) {
      const run = c.speed > this.steps.runSpeed
      if (this._play(run ? 'stepRun' : 'step', { gain: run ? this.steps.runGain : this.steps.walkGain, pitch: 0.92 + this.random() * 0.16 })) this.counts.steps++
    }
    this._prevPhase = phase
    if (this.dog) this._updateDog(dt)
  }

  /** Event counts, the elapsed time and the shortest gap between two arrival barks (null before the second). */
  stats () {
    return { ...this.counts, time: this._time, minBarkGap: Number.isFinite(this._minBarkGap) ? this._minBarkGap : null }
  }

  dispose () {
    this._offs.forEach((off) => off())
    this._offs = []
  }

  /** @private */
  _updateDog (dt) {
    const d = this.dog
    const speed = d.controller.speed
    const phase = d.animator.phase
    const moving = speed > this.steps.minSpeed && !d.controller.sitting && !(d.animator.party > 0)
    if (this._prevDogPhase !== null && moving && crossed(this._prevDogPhase, phase)) {
      if (this._play('paw', { at: this._dogAt(0.3), gain: this.steps.pawGain, pitch: 0.9 + this.random() * 0.2 })) this.counts.paws++
    }
    this._prevDogPhase = phase
    // Panting: after running for a while, a few breaths once he slows down.
    const cfg = this.dogCfg
    if (speed > cfg.runSpeed) this._dogRun += dt
    else if (speed < 1 && this._dogRun >= cfg.pantAfterRun && this._time - this._lastPant > cfg.pantCooldown) {
      this._lastPant = this._time
      this._dogRun = 0
      for (let i = 0; i < cfg.pantCount; i++) if (this._play('pant', { at: this._dogAt(0.5), delay: i * cfg.pantGap, pitch: 0.95 + this.random() * 0.1 })) this.counts.pants++
    } else if (speed < 1) this._dogRun = Math.max(0, this._dogRun - dt)
  }

  /** On some arrivals, never more often than barkCooldown. @private */
  _bark () {
    if (!this.isActive() || this._time - this._lastBark < this.dogCfg.barkCooldown) return
    this._lastBark = this._time // a skipped chance still counts: arrivals in a row never bark twice
    if (this.random() >= this.dogCfg.barkChance) return
    if (!this._play('bark', { at: this._dogAt(), delay: 0.2, pitch: 0.95 + this.random() * 0.1 })) return
    this.counts.barks++
    if (this._barkPlayed !== null) this._minBarkGap = Math.min(this._minBarkGap, this._time - this._barkPlayed)
    this._barkPlayed = this._time
  }

  /** @private */
  _dogAt (y = 0.6) {
    const p = this.dog.controller.position
    return { x: p.x, y, z: p.z }
  }

  /** @private */
  _play (name, opts) {
    return this.audio.play(name, opts)
  }
}

/** True if the gait phase passed a foot plant (0 or 0.5) between two frames (wrapping at 1). */
export function crossed (prev, now) {
  return Math.floor(prev * 2) !== Math.floor(now * 2)
}
