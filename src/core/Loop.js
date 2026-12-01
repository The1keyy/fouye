/**
 * The game loop: once per display frame it computes a clamped delta time, updates every registered
 * system in a fixed order, then renders.
 *
 * CG CONCEPT: Delta time and frame-rate independence.
 * Monitors refresh at 30, 60, 120, 144 Hz… If an object moved a fixed amount *per frame*, it
 * would move 2.4× faster on a 144 Hz screen than on a 60 Hz one. Instead every system receives `dt`,
 * the seconds since the previous frame, and scales its changes by it
 * (`angle += speed * dt`). The result is the same motion per *second* at any frame rate.
 *
 * `dt` is clamped to `maxDelta`. When a tab is hidden, the browser pauses requestAnimationFrame;
 * on return, the raw delta could be minutes, which would teleport objects through walls.
 * Clamping briefly slows the simulation in that case instead of breaking it.
 *
 * The scheduler is injected (normally `renderer.webgl.setAnimationLoop`), which keeps this class
 * free of DOM and three.js, so it can be unit tested in Node with a fake clock.
 */
export class Loop {
  /**
   * @param {object} opts
   * @param {(callback: ((timeMs: number) => void) | null) => void} opts.setAnimationLoop
   *   schedules `callback` every frame, or stops when passed `null`
   * @param {() => void} [opts.render] called once per frame after all updates
   * @param {number} [opts.maxDelta=0.1] largest accepted frame delta, seconds
   * @param {(error: unknown) => void} [opts.onError] called if a frame throws (the loop stops)
   */
  constructor ({ setAnimationLoop, render = () => {}, maxDelta = 0.1, onError = defaultOnError }) {
    this._setAnimationLoop = setAnimationLoop
    this._render = render
    this.maxDelta = maxDelta
    this._onError = onError

    /** @type {{ system: Updatable, order: number, seq: number, removed: boolean }[]} */
    this._entries = []
    this._seq = 0
    this._lastTime = null

    /** Seconds of simulated time since start (sum of clamped deltas). */
    this.elapsed = 0
    /** Frames ticked since start. */
    this.frame = 0
    /** Delta used for the most recent frame, seconds. */
    this.delta = 0
    this.running = false

    this._tick = (timeMs) => this.tick(timeMs)
  }

  /**
   * Registers a system. Lower `order` updates first; equal orders keep insertion order.
   * Adding during a frame takes effect next frame.
   * @param {Updatable} system object with `update(dt, elapsed)`
   * @param {number} [order=0]
   * @returns {() => void} function that removes the system
   */
  add (system, order = 0) {
    if (typeof system?.update !== 'function') {
      throw new TypeError('Loop.add: system must have an update(dt, elapsed) method')
    }
    const entry = { system, order, seq: this._seq++, removed: false }
    // Build a new array rather than mutating, so a frame already iterating the old one is unaffected.
    this._entries = [...this._entries, entry].sort((a, b) => a.order - b.order || a.seq - b.seq)
    return () => this.remove(system)
  }

  /**
   * Unregisters a system. Safe to call during a frame: a removed system is not updated again,
   * even later in the same frame.
   * @param {Updatable} system
   */
  remove (system) {
    const entry = this._entries.find((e) => e.system === system)
    if (!entry) return
    entry.removed = true
    this._entries = this._entries.filter((e) => e !== entry)
  }

  /** Starts ticking on the injected scheduler. The first frame has dt = 0. */
  start () {
    if (this.running) return
    this.running = true
    this._lastTime = null
    this._setAnimationLoop(this._tick)
  }

  /** Stops ticking. `start()` resumes without a time jump. */
  stop () {
    if (!this.running) return
    this.running = false
    this._setAnimationLoop(null)
  }

  /**
   * Advances one frame. Called by the scheduler; public so tests can drive it with fake timestamps.
   * @param {number} timeMs monotonic timestamp in milliseconds (from requestAnimationFrame)
   */
  tick (timeMs) {
    const raw = this._lastTime === null ? 0 : (timeMs - this._lastTime) / 1000
    this._lastTime = timeMs
    const dt = Math.min(Math.max(raw, 0), this.maxDelta)

    this.delta = dt
    this.elapsed += dt
    this.frame++

    try {
      const entries = this._entries // snapshot: add/remove during the frame build new arrays
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i]
        if (!entry.removed) entry.system.update(dt, this.elapsed)
      }
      this._render()
    } catch (error) {
      // Stop instead of repeating the same exception 60 times per second.
      this.stop()
      this._onError(error)
    }
  }

  /** Stops the loop and forgets all systems. */
  dispose () {
    this.stop()
    this._entries.forEach((e) => { e.removed = true })
    this._entries = []
  }
}

function defaultOnError (error) {
  console.error('[Loop] Frame threw; loop stopped.', error)
}

/**
 * @typedef {object} Updatable
 * @property {(dt: number, elapsed: number) => void} update
 */
