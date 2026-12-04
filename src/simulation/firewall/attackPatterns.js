/**
 * When security traffic arrives at the firewall gate, and what kind (pure logic; unit tested).
 *
 * Ambient (Free Roam sandbox): a steady trickle of legitimate HTTPS visitors and the occasional admin
 * SSH session, plus an attack burst every few seconds: a port scan (one source trying many ports in
 * quick succession), an SSH brute-force run (many password attempts on port 22), or direct database
 * probes (someone trying to reach port 3306 from the internet).
 *
 * A "test wave" (the console's Send test wave / F) queues one of everything, spaced over ~3 s, so the
 * player can see their rule set's effect immediately.
 *
 * Emits `{ type, port }` through the `spawn` callback; types are the keys of content/firewall.js
 * TRAFFIC_TYPES (https, ssh, scan, brute, dbprobe).
 */
const DEFAULTS = {
  httpsPerSecond: 0.9,
  sshPerSecond: 0.12,
  burstEvery: [5, 9], // s between attack bursts (random in range)
  burstSpacing: 0.18 // s between packets inside a burst
}
const SCAN_PORTS = [22, 80, 443, 3306]

/**
 * Challenge waves (Phase 10, Level 2 "Hold the Line"): each wave adds a new kind of traffic and gets busier, so
 * a rule set that held wave 1 can fail wave 2 (admins need SSH, brute force uses the same port) or wave 3 (direct
 * database probes from the internet).
 *   wave 1: HTTPS visitors + port scans · wave 2: + admin SSH + SSH brute force · wave 3: + database probes, busier
 * @param {number} n 1–3
 * @returns {{ at: number, type: string, port: number }[]} spawn times (s from the wave start), sorted
 */
export function waveSchedule (n) {
  const list = []
  const add = (at, type, port) => list.push({ at: +at.toFixed(2), type, port })
  const visitors = n === 3 ? 10 : 6
  for (let i = 0; i < visitors; i++) add(0.2 + i * 0.6, 'https', 443)
  const scans = n === 3 ? 2 : 1 + (n === 1 ? 1 : 0)
  for (let k = 0; k < scans; k++) SCAN_PORTS.forEach((port, i) => add(0.5 + k * 2.6 + i * 0.18, 'scan', port))
  if (n >= 2) {
    for (const at of [0.4, 1.9, 3.4]) add(at, 'ssh', 22)
    for (let i = 0; i < 6; i++) add(1.2 + i * 0.18, 'brute', 22)
  }
  if (n >= 3) for (let i = 0; i < 4; i++) add(2.3 + i * 0.36, 'dbprobe', 3306)
  return list.sort((a, b) => a.at - b.at)
}

export class AttackScheduler {
  /**
   * @param {object} opts
   * @param {(e: { type: string, port: number }) => void} opts.spawn
   * @param {() => number} opts.random 0..1 (seeded in tests)
   * @param {Partial<typeof DEFAULTS>} [opts.config]
   */
  constructor ({ spawn, random, config = {} }) {
    this.spawn = spawn
    this.random = random
    this.config = { ...DEFAULTS, ...config }
    this.ambient = true
    this.time = 0
    this._https = 0
    this._ssh = 0
    this._nextBurst = this._burstDelay()
    /** Queued spawns: { at, type, port } sorted by time. */
    this.queue = []
    this.wavesSent = 0
  }

  /** @param {number} dt */
  update (dt) {
    this.time += dt
    if (this.ambient) {
      this._https += this.config.httpsPerSecond * dt
      while (this._https >= 1) { this._https -= 1; this.spawn({ type: 'https', port: 443 }) }
      this._ssh += this.config.sshPerSecond * dt
      while (this._ssh >= 1) { this._ssh -= 1; this.spawn({ type: 'ssh', port: 22 }) }
      this._nextBurst -= dt
      if (this._nextBurst <= 0) {
        this._nextBurst = this._burstDelay()
        const kinds = ['scan', 'brute', 'dbprobe']
        this.burst(kinds[Math.floor(this.random() * kinds.length)])
      }
    }
    while (this.queue.length && this.queue[0].at <= this.time) {
      const { type, port } = this.queue.shift()
      this.spawn({ type, port })
    }
  }

  /** Queues one attack burst of a kind. */
  burst (kind, start = this.time) {
    const s = this.config.burstSpacing
    if (kind === 'scan') SCAN_PORTS.forEach((port, i) => this._queue(start + i * s, 'scan', port))
    else if (kind === 'brute') for (let i = 0; i < 6; i++) this._queue(start + i * s, 'brute', 22)
    else if (kind === 'dbprobe') for (let i = 0; i < 3; i++) this._queue(start + i * s * 2, 'dbprobe', 3306)
  }

  /** A test wave: legitimate traffic mixed with every attack type, over ~3 s. */
  wave () {
    const t = this.time
    for (let i = 0; i < 5; i++) this._queue(t + i * 0.55, 'https', 443)
    this._queue(t + 0.3, 'ssh', 22)
    this._queue(t + 1.9, 'ssh', 22)
    this.burst('scan', t + 0.4)
    this.burst('brute', t + 1.2)
    this.burst('dbprobe', t + 2.2)
    this.wavesSent++
  }

  /**
   * Queues a scheduled list (e.g. a challenge wave) starting now.
   * @param {{ at: number, type: string, port: number }[]} list
   */
  queueAll (list) {
    for (const { at, type, port } of list) this._queue(this.time + at, type, port)
  }

  /** @private */
  _queue (at, type, port) {
    this.queue.push({ at, type, port })
    this.queue.sort((a, b) => a.at - b.at)
  }

  /** @private */
  _burstDelay () {
    const [a, b] = this.config.burstEvery
    return a + (b - a) * this.random()
  }
}
