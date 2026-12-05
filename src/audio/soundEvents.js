/**
 * Event → sound wiring (Phase 12.4). The only place that decides which sound answers which game event: no system
 * imports audio code, they just emit what happened on the EventBus.
 *
 * Protection against noise:
 *  - cooldowns per sound group (`config.audio.events.cooldown`): the same kind of news is not repeated back to back;
 *  - one interface sound per frame: when a click also closes a panel, only the most meaningful one plays
 *    (close > open > activate > move);
 *  - packets: at most one tick per kind every `packetGap` seconds, heard at the firewall gate (positional) or,
 *    with the console open, quietly from anywhere;
 *  - IAM: the *latest* decision wins: decisions arriving during the cooldown replace the waiting one, so the last
 *    sound always matches the last door result (granted / denied), never an older one;
 *  - doors follow VaultDoorFX: open on a grant, close after `doorClose` s or at once when a denial arrives;
 *  - toasts get a generic sound by severity, but only if no specific sound played just before (`toastDedupe`).
 */

/** Components whose coming online is a "connection established" (the rest power on). */
const CONNECTORS = new Set(['gateway', 'loadBalancer', 'database', 'replica', 'storage'])
const UI_RANK = { uiMove: 1, toggle: 2, uiSelect: 2, uiOpen: 3, uiClose: 4 }
const TOAST = { success: 'confirm', info: 'notify', warning: 'warning', danger: 'error' }

export class SoundEvents {
  /**
   * @param {object} opts
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {{ infra?: (id: string) => ({ x: number, z: number }|null), door?: (id: string) => ({ x: number, z: number }|null), gate?: () => ({ x: number, z: number }|null) }} [opts.locate]
   */
  constructor ({ events, locate = {} }) {
    this.name = 'events'
    this.events = events
    this.locate = locate
    this.time = 0
    this.counts = {}
    this.dropped = 0
    this._offs = []
    this._last = new Map()
    this._ui = null
    this._iam = null
    this._toasts = []
    this._doors = new Map()
    this._consoles = new Set()
  }

  /** @param {{ voices: import('./voices.js').Voices, audio: import('./AudioManager.js').AudioManager, config: object }} env */
  start ({ voices, audio, config }) {
    if (this._offs.length) return
    this.voices = voices
    this.audio = audio
    this.c = config.events
    this.dedupe = config.toastDedupe
    const on = (name, fn) => this._offs.push(this.events.on(name, fn))

    // Interface
    on('panel:open', ({ id }) => { this._ui0('uiOpen'); if (/console|security|identity/i.test(id)) this._consoles.add(id) })
    on('panel:close', ({ id }) => { this._ui0('uiClose'); this._consoles.delete(id) })
    on('ui:navigate', () => this._ui0('uiMove'))
    on('ui:activate', ({ kind }) => this._ui0(kind === 'toggle' ? 'toggle' : 'uiSelect'))
    on('hud:toast', (t) => { if (!t.routine && t.tag !== 'sound' && TOAST[t.kind]) this._toasts.push(TOAST[t.kind]) })
    on('settings:changed', ({ key, value }) => {
      if (key === 'muted' && value === false) this.play('toggle', 'preview')
      else if (key === 'sfxVolume' || key === 'masterVolume') this.play('uiSelect', 'preview') // hear the new level
    })
    on('network:view', () => this.play('toggle', 'ui'))
    on('camera:mode', () => this.play('toggle', 'ui'))

    // Navigation and learning
    on('nav:arrived', () => this.play('arrive', 'arrive'))
    on('terminal:discovered', ({ id }) => { if (id) this.play('discover', 'objective') })
    on('tutorial:step', () => this.play('objective', 'objective'))
    on('freeRoam:step', () => this.play('objective', 'objective'))

    // Infrastructure
    on('interact:use', ({ kind }) => { if (kind !== 'resource') this.play('interact', 'ui') }) // power switches have their own sound
    on('interact:inspect', () => this.play('inspect', 'ui'))
    on('infra:stateChanged', ({ id, from, to, quiet }) => {
      if (quiet) return
      if (to === 'failed') return this.play('serverFail', 'infra', { priority: 3 }) // news: heard from anywhere
      const at = this.locate.infra?.(id) ?? undefined
      if (to === 'online') this.play(CONNECTORS.has(id) ? 'connect' : 'powerOn', 'infra', { at })
      else if (to === 'offline' && from === 'online') this.play('powerOff', 'infra', { at })
    })
    on('traffic:probe', () => this.play('requestSend', 'request'))
    on('traffic:answered', () => this.play('requestOk', 'request'))
    on('traffic:blocked', () => this.play('requestFail', 'request'))

    // Security
    on('firewall:rulesChanged', ({ byPlayer }) => { if (byPlayer) this.play('ruleApplied', 'rules') })
    on('firewall:verdict', ({ allowed }) => this._packet(allowed ? 'packetAllow' : 'packetBlock'))
    on('firewall:breach', ({ near }) => { if (near) this.play('breach', 'breach') })
    on('firewall:wave', () => this.play('waveStart', 'wave'))
    on('security:warning', () => this.play('securityWarn', 'warn'))
    on('security:indicator', ({ state }) => {
      if (state === 'secure') this.play('pendantSecure', 'pendant')
      else if (state === 'threat') this.play('pendantThreat', 'pendant')
    })
    on('iam:accessGranted', (e) => this._decision(true, e.doorId))
    on('iam:accessDenied', (e) => this._decision(false, e.doorId))

    // Challenge Mode
    on('challenge:started', () => { this._unlockPending = false; this.play('missionIntro', 'mission'); audio.music?.setMood('focus') })
    on('challenge:objective', ({ completed }) => { if (completed) this.play('objectiveDone', 'objective') })
    on('challenge:finished', ({ success }) => this.play(success ? 'missionSuccess' : 'missionFail', 'mission'))
    // Stars chime when they appear on the results screen (13.4: in step with the star pop), then the unlock.
    on('challenge:unlocked', () => { this._unlockPending = true })
    on('challenge:results', ({ success, stars }) => {
      const n = success ? stars : 0
      for (let i = 0; i < n; i++) this.play('star', null, { delay: this.c.starDelay + i * this.c.starStep, pitch: 1 + i * 0.12 })
      if (this._unlockPending) this.play('unlock', null, { delay: this.c.starDelay + n * this.c.starStep + 0.4 })
      this._unlockPending = false
    })
    on('challenge:ended', () => audio.music?.setMood('play'))
  }

  /**
   * Plays a sound unless its group is cooling down.
   * @param {string} name recipe
   * @param {string|null} group cooldown group (null = none)
   * @param {object} [opts] voice options
   * @returns {boolean}
   */
  play (name, group, opts) {
    if (group) {
      const gap = this.c.cooldown[group] ?? 0
      if (this.time - (this._last.get(group) ?? -Infinity) < gap) { this.dropped++; return false }
      this._last.set(group, this.time)
    }
    const ok = this.audio.play(name, opts)
    if (ok) this.counts[name] = (this.counts[name] ?? 0) + 1
    return ok
  }

  update (dt) {
    this.time += dt
    this._flushIam()
    for (const [id, t] of this._doors) {
      const left = t - dt
      if (left > 0) { this._doors.set(id, left); continue }
      this._doors.delete(id)
      this.play('doorClose', null, { at: this.locate.door?.(id) ?? undefined })
    }
    if (this._ui) { this.play(this._ui, 'ui'); this._ui = null }
    // Toasts last: a specific sound from the same moment makes the generic one unnecessary.
    if (this._toasts.length) {
      const name = this._toasts.includes('error') ? 'error' : this._toasts.includes('warning') ? 'warning' : this._toasts[0]
      this._toasts.length = 0
      const ac = this.audio.ac
      if (!ac || ac.currentTime - this.voices.lastPlayed > this.dedupe) this.play(name, 'toast')
    }
  }

  stats () {
    return { played: { ...this.counts }, dropped: this.dropped, pendingIam: this._iam?.granted ?? null, lastIam: this.lastIam ?? null, doors: this._doors.size }
  }

  dispose () {
    this._offs.forEach((off) => off())
    this._offs = []
    this._doors.clear()
    this._iam = null
  }

  // ---------------- internals ----------------

  /** Keeps only the most meaningful interface sound of this frame. @private */
  _ui0 (name) {
    if (!this._ui || UI_RANK[name] > UI_RANK[this._ui]) this._ui = name
  }

  /** One tick per kind every `packetGap` s: at the gate, or quietly everywhere while a console is open. @private */
  _packet (name) {
    const last = this._last.get(name) ?? -Infinity
    if (this.time - last < this.c.packetGap) { this.dropped++; return }
    this._last.set(name, this.time)
    const consoleOpen = this._consoles.size > 0
    const at = consoleOpen ? undefined : this.locate.gate?.() ?? undefined
    if (!consoleOpen && !at) return
    this.play(name, null, { at, gain: this.c.packetGain * (consoleOpen ? 0.6 : 1), pitch: 0.94 + Math.random() * 0.12 })
  }

  /** IAM result: the door moves now (open / start closing); the decision sound is the latest one. @private */
  _decision (granted, doorId) {
    this._iam = { granted, doorId }
    const at = this.locate.door?.(doorId) ?? undefined
    if (granted) {
      if (!this._doors.has(doorId)) this.play('doorOpen', null, { at, delay: 0.12 })
      this._doors.set(doorId, this.c.doorClose)
    } else if (this._doors.has(doorId)) {
      this._doors.set(doorId, 0) // a denial closes an open door at once (VaultDoorFX does the same)
    }
    this._flushIam() // now, unless the previous decision is still sounding
  }

  /** The latest IAM decision, once the previous one has had its moment. @private */
  _flushIam () {
    if (!this._iam || this.time - (this._last.get('iam') ?? -Infinity) < this.c.cooldown.iam) return
    const { granted, doorId } = this._iam
    this._iam = null
    this.lastIam = granted ? 'accessGranted' : 'accessDenied'
    this.play(this.lastIam, 'iam', { at: this.locate.door?.(doorId) ?? undefined })
  }
}
