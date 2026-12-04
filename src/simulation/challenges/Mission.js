/**
 * Base class of a Challenge Mode level (Phase 10). Pure logic: no three.js, no DOM. A level drives the existing
 * simulations (infrastructure, firewall, IAM) through injected services, follows game events, and reports:
 * which objective is current, a live progress line, failed tests ("strikes"), and finally an outcome.
 *
 * Objectives are sequential: only the current one can complete (so a level can't be finished out of order and
 * every objective's lesson is seen). Subclasses implement `setup()`, `onEvent(type, payload)`, `tick(dt)` and
 * `score()`, and call `complete(id)`, `strike(text)`, `finish(success, reasons)`.
 *
 * Output goes through `emit(type, payload)` (ChallengeMode forwards to the EventBus):
 *   'challenge:objective' { index, id }            the current objective changed
 *   'challenge:progress'  { text }                 the live progress line changed
 *   'hud:toast'           { title, text, kind }    feedback
 *   'challenge:finished'  { success, stars, ... }  the outcome (see `finish`)
 */
export class Mission {
  /**
   * @param {object} opts
   * @param {{ id: string, n: number, objectives: { id: string }[] }} opts.def level content (content/challenges.js)
   * @param {object} opts.services game systems the level uses (see each level)
   * @param {object} opts.config the level's thresholds (config.challenges[id])
   * @param {(type: string, payload: object) => void} opts.emit
   */
  constructor ({ def, services, config, emit }) {
    this.def = def
    this.services = services
    this.config = config
    this.emit = emit
    this.index = 0
    this.done = new Set()
    this.progressText = ''
    this.strikes = 0
    this.time = 0
    this.objectiveTime = 0
    /** Set once by `finish`. */
    this.outcome = null
  }

  /** The current objective's content (null once all are done). */
  get objective () {
    return this.def.objectives[this.index] ?? null
  }

  get finished () {
    return this.outcome !== null
  }

  /** Applies the level's starting configuration and announces the first objective. */
  start () {
    this.setup()
    this.emit('challenge:objective', { index: this.index, id: this.objective?.id ?? null })
  }

  /** @param {number} dt */
  update (dt) {
    if (this.finished) return
    this.time += dt
    this.objectiveTime += dt
    this.tick(dt)
  }

  /** Game event routed by ChallengeMode. */
  handle (type, payload) {
    if (!this.finished) this.onEvent(type, payload ?? {})
  }

  /** F pressed during play (outside panels). @returns {boolean} true if the level used it */
  execute () {
    return false
  }

  /**
   * Completes an objective, but only if it is the current one. Moves to the next.
   * @returns {boolean}
   */
  complete (id) {
    if (this.finished || this.objective?.id !== id) return false
    this.done.add(id)
    this.index++
    this.objectiveTime = 0
    this.emit('challenge:objective', { index: this.index, id: this.objective?.id ?? null, completed: id })
    this.onObjective?.(this.objective?.id ?? null)
    return true
  }

  isCurrent (id) {
    return this.objective?.id === id
  }

  setProgress (text) {
    if (text === this.progressText) return
    this.progressText = text
    this.emit('challenge:progress', { text })
  }

  /**
   * A failed test. Ends the level as failed after `config.maxStrikes`.
   * @returns {number} tests left before the mission fails (0 = it just failed)
   */
  strike (reason) {
    this.strikes++
    const left = (this.config.maxStrikes ?? Infinity) - this.strikes
    if (left <= 0) this.finish(false, [reason])
    return Math.max(0, left)
  }

  /**
   * Ends the level.
   * @param {boolean} success
   * @param {string[]} reasons plain-language explanations for the results screen
   */
  finish (success, reasons = []) {
    if (this.finished) return
    const { stars, criteria, metrics } = success ? this.score() : { stars: 0, criteria: [], metrics: {} }
    this.outcome = { success, stars, criteria, metrics, reasons, objectivesDone: [...this.done], time: this.time, strikes: this.strikes }
    this.emit('challenge:finished', { level: this.def.n, ...this.outcome })
  }

  /** Releases hooks into the shared systems (ChallengeMode restores their state afterwards). */
  dispose () {}

  // ---- for subclasses ----
  setup () {}
  tick () {}
  onEvent () {}
  /** @returns {{ stars: number, criteria: { label: string, met: boolean }[], metrics: object }} */
  score () { return { stars: 1, criteria: [], metrics: {} } }
}
