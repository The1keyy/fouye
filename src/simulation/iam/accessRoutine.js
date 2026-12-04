/**
 * What the campus team does all day (pure logic: positions on the floor plane, no three.js; unit tested).
 *
 * Each identity (Developer, Auditor, Intern, Backup Service) has an avatar that idles at its own spot in
 * the identity zone, then walks to the vault door its next job needs, TRIES it (the IAM decision happens
 * at that moment, through the `onAttempt` callback), waits there to show the result, and walks back.
 * An access test (F / the console's Run test) queues a specific attempt that jumps the line.
 *
 * Paths: idle spot → approach point (in front of the door, clear of the terminals) → door; back the same
 * way. Movement is a constant-speed walk toward the next waypoint (no physics needed on open floor).
 */

const DEFAULTS = {
  speed: 1.6, // m/s walking
  idleTime: [3, 7], // s idling between jobs (random in range)
  tryTime: 1.4, // s at the door while the result shows
  doorZ: -47.4, // where an avatar stands to try a door (just in front of it)
  approachZ: -43.6 // waypoint in front of the doors
}

/**
 * @typedef {{ id: string, x: number, z: number, heading: number, moving: boolean, walk: number,
 *   state: 'idle'|'toDoor'|'trying'|'back', job: [string, string]|null, path: {x:number,z:number}[], timer: number,
 *   lastResult: { allowed: boolean }|null, queue: [string, string][] , nextJob: number }} Avatar
 */

export class AccessRoutine {
  /**
   * @param {object} opts
   * @param {{ id: string, jobs: [string, string][] }[]} opts.principals jobs = [action, doorId]
   * @param {Record<string, { x: number }>} opts.doors door id → door x (z is shared)
   * @param {Record<string, { x: number, z: number }>} opts.homes principal id → idle spot
   * @param {(principalId: string, action: string, doorId: string) => { allowed: boolean }} opts.onAttempt
   * @param {() => number} opts.random 0..1
   * @param {Partial<typeof DEFAULTS>} [opts.config]
   */
  constructor ({ principals, doors, homes, onAttempt, random, config = {} }) {
    this.config = { ...DEFAULTS, ...config }
    this.doors = doors
    this.onAttempt = onAttempt
    this.random = random
    this.ambient = true
    /** @type {Avatar[]} */
    this.avatars = principals.map((p, i) => ({
      id: p.id, jobs: p.jobs, home: homes[p.id], x: homes[p.id].x, z: homes[p.id].z, heading: Math.PI,
      moving: false, walk: 0, state: 'idle', job: null, path: [], timer: 1 + i * 1.7, lastResult: null, queue: [], nextJob: 0
    }))
  }

  /** @param {string} id */
  avatar (id) {
    return this.avatars.find((a) => a.id === id) ?? null
  }

  /** Queues a specific attempt (access test); it goes before the avatar's routine jobs. */
  request (principalId, action, doorId) {
    const a = this.avatar(principalId)
    if (!a || !(doorId in this.doors)) return false
    a.queue.push([action, doorId])
    if (a.state === 'idle') a.timer = 0
    return true
  }

  /**
   * A tour (Phase 10): the avatar tries several doors in a row, walking straight from door to door instead of
   * going home between attempts (work shifts and the stolen-badge drill in Level 3).
   * @param {string} principalId
   * @param {[string, string][]} attempts [action, doorId]
   */
  tour (principalId, attempts) {
    const a = this.avatar(principalId)
    if (!a || !attempts.every(([, d]) => d in this.doors)) return false
    a.queue.push(...attempts)
    a.chain = true
    if (a.state === 'idle') a.timer = 0
    return true
  }

  /** Everyone back to their idle spot, nothing queued (missions start from a clean state). */
  resetAvatars () {
    for (const a of this.avatars) {
      Object.assign(a, { x: a.home.x, z: a.home.z, heading: Math.PI, moving: false, state: 'idle', job: null, path: [], timer: 1, queue: [], chain: false })
    }
  }

  /** True while any avatar has something left to do from a request or tour. */
  get busy () {
    return this.avatars.some((a) => a.queue.length > 0 || (a.state !== 'idle' && a.chain))
  }

  /** @param {number} dt */
  update (dt) {
    for (const a of this.avatars) {
      if (a.state === 'idle') {
        a.timer -= dt
        if (a.timer <= 0) this._start(a)
      } else if (a.state === 'trying') {
        a.timer -= dt
        if (a.timer <= 0) {
          if (a.chain && a.queue.length) this._start(a, true)
          else this._goHome(a)
        }
      } else {
        this._walk(a, dt)
      }
    }
  }

  /** @private */
  _start (a, fromDoor = false) {
    let job = a.queue.shift()
    if (!job) {
      if (!this.ambient || !a.jobs.length) { a.timer = 1; return }
      job = a.jobs[a.nextJob++ % a.jobs.length]
    }
    a.job = job
    const doorX = this.doors[job[1]].x
    // On a tour the avatar is already at a door: walk along the door line to the next one.
    a.path = fromDoor
      ? [{ x: doorX, z: this.config.doorZ }]
      : [{ x: doorX + (a.home.x < doorX ? -1.2 : 1.2), z: this.config.approachZ }, { x: doorX, z: this.config.doorZ }]
    a.state = 'toDoor'
  }

  /** @private */
  _goHome (a) {
    a.path = [{ x: a.x + (a.home.x < a.x ? -1.2 : 1.2), z: this.config.approachZ }, { x: a.home.x, z: a.home.z }]
    a.state = 'back'
  }

  /** @private */
  _walk (a, dt) {
    let step = this.config.speed * dt
    a.moving = true
    while (step > 0 && a.path.length) {
      const t = a.path[0]
      const dx = t.x - a.x
      const dz = t.z - a.z
      const d = Math.hypot(dx, dz)
      if (d > 1e-6) a.heading = Math.atan2(dx, dz)
      if (d <= step) {
        a.x = t.x
        a.z = t.z
        step -= d
        a.path.shift()
      } else {
        a.x += (dx / d) * step
        a.z += (dz / d) * step
        step = 0
      }
    }
    a.walk += this.config.speed * dt
    if (a.path.length) return
    a.moving = false
    if (a.state === 'toDoor') {
      a.heading = Math.PI // face the door (−Z)
      a.lastResult = this.onAttempt(a.id, a.job[0], a.job[1])
      a.state = 'trying'
      a.timer = this.config.tryTime
    } else {
      a.state = 'idle'
      a.chain = false
      a.heading = Math.PI
      const [lo, hi] = this.config.idleTime
      a.timer = a.queue.length ? 0.2 : lo + (hi - lo) * this.random()
    }
  }
}
