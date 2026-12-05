import { CHALLENGE_TEXT, LEVELS } from '../content/challenges.js'
import { DESTINATIONS } from '../content/wayfinding.js'
import { COMPONENTS } from '../simulation/infrastructure/CloudInfrastructure.js'
import { BringItOnline } from '../simulation/challenges/BringItOnline.js'
import { HoldTheLine } from '../simulation/challenges/HoldTheLine.js'
import { LeastPrivilege } from '../simulation/challenges/LeastPrivilege.js'
import { bestResult } from '../simulation/challenges/scoring.js'
import { ChallengeCard } from '../ui/ChallengeCard.js'
import { createBriefing, createChallengeSelect, createDatabaseAccessPanel, createResults } from '../ui/panels/challengePanels.js'

const MISSIONS = { bringItOnline: BringItOnline, holdTheLine: HoldTheLine, leastPrivilege: LeastPrivilege }
/** Game events a level may need (forwarded while a mission runs). */
const ROUTED = ['interact:inspect', 'infra:stateChanged', 'traffic:answered', 'traffic:blocked', 'firewall:verdict', 'firewall:consoleOpened', 'iam:accessGranted', 'iam:accessDenied', 'iam:policiesChanged']
const RESULTS_DELAY = 1.6 // s between the last toast and the results screen

/**
 * Challenge Mode (Phase 10): runs one level at a time inside the same campus, on top of Free Roam (the game flow
 * stays in FREE_ROAM, so movement, camera, map, consoles and accessibility work exactly as in the sandbox).
 *
 * Responsibilities: level select → briefing → start; a snapshot of everything a level changes (machine states,
 * firewall rules, IAM attachments, scheduler/routine settings) taken before the first mission and restored on
 * exit, so Free Roam and the saved sandbox are never altered; mission hooks into the shared systems; objectives
 * drive the navigation arrows; the HUD mission card (Tab = hints); restart / exit; results with the best result
 * saved (core/Progress). The rules of each level live in simulation/challenges/ (pure, unit tested).
 *
 *   'challenge:started' { level }   'challenge:ended' { level }   (+ the mission's own challenge:* events)
 */
export class ChallengeMode {
  /** @param {{ ctx: import('../Game.js').GameContext }} opts */
  constructor ({ ctx }) {
    this.ctx = ctx
    const { events, flow, config } = ctx
    this.config = config.challenges
    this.active = false
    this.def = null
    this.mission = null
    this.snapshot = null
    this._resultsTimer = 0
    this._nudged = false
    this.card = new ChallengeCard({ hud: ctx.hud, bindings: config.input.bindings })
    const ui = flow.ui
    this.panels = {
      select: createChallengeSelect(ui, { progress: ctx.progress, onPick: (n) => this.brief(n) }),
      briefing: createBriefing(ui, { bindings: config.input.bindings, onStart: (n) => this.start(n) }),
      results: createResults(ui, {
        reveal: config.challenges.starReveal,
        onRetry: () => this.start(this.def.n),
        onNext: () => this.brief(this.def.n + 1),
        onFreeRoam: () => this.exit(),
        onMenu: () => { this.exit({ silent: true }); flow.quitToMenu() }
      }),
      db: createDatabaseAccessPanel(ui, (choice) => this.mission?.chooseDatabaseAccess?.(choice))
    }
    this._offs = [
      ...ROUTED.map((type) => events.on(type, (e) => this.mission?.handle(type, e))),
      events.on('state:changed', ({ to }) => { if (to === 'MENU' && this.active) this.exit({ silent: true }) })
    ]
  }

  /** Opens the level select (main menu → Challenges). */
  openSelect () {
    this.ctx.flow.ui.open(this.panels.select)
  }

  /** Shows a level's briefing (from the select, or Next mission). */
  brief (n) {
    const def = LEVELS.find((l) => l.n === n)
    if (!def || !this.ctx.progress.isLevelUnlocked(n)) return false
    this.panels.briefing.setLevel(def)
    this.ctx.flow.ui.open(this.panels.briefing)
    return true
  }

  /**
   * Starts (or restarts) level n from the menu or from play. The first start takes the Free Roam snapshot.
   * @returns {boolean}
   */
  start (n) {
    const def = LEVELS.find((l) => l.n === n)
    if (!def || !this.ctx.progress.isLevelUnlocked(n)) return false
    const { ctx } = this
    const { flow, events } = ctx
    if (this.active) this._teardown(true)
    else this.snapshot = this._takeSnapshot()
    this.active = true
    this.def = def
    flow.ui.closeAll()
    if (flow.state === 'MENU') flow.startFreeRoam()
    else if (flow.state === 'PAUSED') flow.resume()
    flow.resetPlayer()
    flow.resetCamera()
    this._hook(true)
    this.mission = new MISSIONS[def.id]({ def, config: this.config[def.id], services: this._services(def.id), emit: (type, payload) => this._fromMission(type, payload) })
    this._resultsTimer = 0
    ctx.infrastructure.quiet = true // the starting setup is not news
    this.mission.start()
    ctx.infrastructure.quiet = false
    events.emit('challenge:started', { level: n })
    events.emit('hud:toast', { ...CHALLENGE_TEXT.started(def.title), kind: 'info', duration: 4 })
    return true
  }

  restart () {
    if (this.def) this.start(this.def.n)
  }

  /**
   * Leaves the mission: Free Roam exactly as it was before (machines, rules, attachments), the player stays in play.
   * @param {{ silent?: boolean }} [opts] silent: no toast (going to the main menu)
   */
  exit ({ silent = false } = {}) {
    if (!this.active) return
    const level = this.def.n
    this._teardown(false)
    this.active = false
    this.def = null
    this.ctx.flow.ui.closeAll()
    if (this.ctx.flow.state === 'PAUSED') this.ctx.flow.resume()
    this.ctx.events.emit('challenge:ended', { level })
    if (!silent) this.ctx.events.emit('hud:toast', { ...CHALLENGE_TEXT.exited, kind: 'success', duration: 4 })
  }

  /** @param {number} dt */
  update (dt) {
    if (!this.active) return
    const m = this.mission
    if (this._resultsTimer > 0) {
      this._resultsTimer -= dt
      if (this._resultsTimer <= 0) this._showResults()
      return
    }
    if (!m || m.finished) return
    const tab = this.ctx.input.isActionDown('objectives')
    this.card.setExpanded(tab)
    if (tab) this._nudged = true
    const showHelp = m.objectiveTime > this.config.helpAfter || m.strikes > 0
    if (showHelp !== this._showHelp) { this._showHelp = showHelp; this._render() }
    if (!this._nudged && m.objectiveTime > this.config.nudgeAfter) {
      this._nudged = true
      this.ctx.events.emit('hud:toast', { ...CHALLENGE_TEXT.nudge, kind: 'info', duration: 5 })
    }
    m.update(dt)
  }

  dispose () {
    if (this.active) this.exit({ silent: true })
    this._offs.forEach((off) => off())
    this.card.dispose()
    for (const p of Object.values(this.panels)) p.dispose()
  }

  // ---------------- internals ----------------

  /** What each level may touch (see the levels' docs). @private */
  _services (id) {
    const { ctx } = this
    const security = (state) => ctx.events.emit('security:indicator', { state, duration: 1.8 })
    const infra = ctx.infrastructure.model
    const consoleOpen = () => ctx.flow.ui.isShowing(ctx.firewall.console.id)
    if (id === 'bringItOnline') {
      return {
        infra, security,
        setUseHandler: (f) => { ctx.infrastructure.useHandler = f },
        setInteractLabel: (rid, label) => ctx.infrastructure.setInteractLabel(rid, label),
        askDatabaseAccess: () => { this.panels.db.setRunning(infra.status('database') === 'online'); ctx.flow.ui.open(this.panels.db) }
      }
    }
    if (id === 'holdTheLine') {
      return { infra, firewall: ctx.firewall, gate: { x: ctx.firewall.gatePoint.x, z: ctx.firewall.gatePoint.z }, player: ctx.player.controller, isConsoleOpen: consoleOpen }
    }
    const iam = DESTINATIONS.find((d) => d.id === 'iam').target
    return { iam: ctx.iam, security, terminal: { x: iam[0], z: iam[1] }, player: ctx.player.controller, isIdentityTabOpen: () => consoleOpen() && ctx.firewall.console.activeTab === 'iam' }
  }

  /** Mission output: its own events update the card and the arrows, then everything goes to the bus. @private */
  _fromMission (type, payload) {
    const { events, nav } = this.ctx
    if (type === 'challenge:objective') {
      this._nudged = false
      this._showHelp = false
      const o = this.def.objectives[payload.index]
      if (o?.place) nav.setMissionDestination(o.place)
      else nav.clearMissionDestination()
      if (payload.completed) events.emit('hud:toast', { title: CHALLENGE_TEXT.objectiveDone, text: this.def.objectives.find((x) => x.id === payload.completed).text, kind: 'success', duration: 3, routine: true })
      if (o) this.card.announce(`New objective: ${o.text}`)
    }
    if (type === 'challenge:finished') {
      const prev = this.ctx.progress.levelResult(this.def.n)
      const next = this.def.n + 1
      const wasOpen = this.ctx.progress.isLevelUnlocked(next)
      this.ctx.progress.recordLevel(this.def.n, bestResult(prev, payload))
      if (!wasOpen && LEVELS.some((l) => l.n === next) && this.ctx.progress.isLevelUnlocked(next)) events.emit('challenge:unlocked', { level: next })
      nav.clearMissionDestination()
      this._resultsTimer = RESULTS_DELAY
      if (payload.success) this.ctx.companion?.celebrate(!this.ctx.reducedMotion) // 10.7: Byte celebrates
    }
    events.emit(type, payload)
    if (type.startsWith('challenge:') && type !== 'challenge:finished') this._render()
  }

  /** @private */
  _render () {
    const m = this.mission
    this.card.render(m && !m.finished ? { def: this.def, index: m.index, progress: m.progressText, showHelp: this._showHelp, done: m.done } : null)
  }

  /** @private */
  _showResults () {
    const m = this.mission
    this.card.render(null)
    const next = LEVELS.find((l) => l.n === this.def.n + 1)
    this.panels.results.setResult(this.def, m.outcome, Boolean(next) && this.ctx.progress.isLevelUnlocked(next.n))
    this.ctx.flow.ui.open(this.panels.results)
    this.ctx.events.emit('challenge:results', { level: this.def.n, success: m.outcome.success, stars: m.outcome.success ? m.outcome.stars : 0 }) // 13.4: star reveal + chimes
  }

  /** Mission-mode switches on the shared systems (sandbox hints, saving, ambient traffic, solution presets). @private */
  _hook (on) {
    const { ctx } = this
    ctx.firewall.saving = !on
    ctx.firewall.hintsEnabled = !on
    ctx.iam.saving = !on
    ctx.iam.hintsEnabled = !on
    ctx.firewall.console.setSolutionsHidden(on)
    ctx.traffic.executeHandler = on ? () => this.mission?.execute() ?? false : null
  }

  /** Everything a level can change. @private */
  _takeSnapshot () {
    const { infrastructure, firewall, iam } = this.ctx
    return {
      infra: Object.fromEntries(Object.keys(COMPONENTS).map((id) => [id, infrastructure.model.status(id)])),
      demandCurve: infrastructure.model.demandCurve,
      rules: firewall.engine.toJSON(),
      ambientAttacks: firewall.scheduler.ambient,
      attachments: iam.iam.attachments(),
      routineAmbient: iam.routine.ambient,
      walkSpeed: iam.routine.config.speed
    }
  }

  /**
   * Ends the running mission's hooks; on exit (not restart) restores the snapshot.
   * @param {boolean} restarting
   * @private
   */
  _teardown (restarting) {
    const { ctx } = this
    this.mission?.dispose()
    this.mission = null
    this._resultsTimer = 0
    ctx.nav.clearMissionDestination()
    this.card.render(null)
    this.card.setExpanded(false)
    const s = this.snapshot
    ctx.firewall.scheduler.queue.length = 0
    ctx.iam.routine.resetAvatars()
    ctx.infrastructure.useHandler = null
    ctx.infrastructure.quiet = true
    for (const [id, status] of Object.entries(s.infra)) ctx.infrastructure.model.setStatus(id, status)
    ctx.infrastructure.quiet = false
    ctx.infrastructure.model.demandCurve = s.demandCurve
    ctx.infrastructure.resyncLabels()
    ctx.firewall.engine.setRules(s.rules)
    ctx.firewall.scheduler.ambient = s.ambientAttacks
    ctx.firewall.clearStats()
    ctx.iam.iam.setAttachments(s.attachments)
    ctx.iam.routine.ambient = s.routineAmbient
    ctx.iam.routine.config.speed = s.walkSpeed
    if (!restarting) {
      this._hook(false)
      this.snapshot = null
    }
  }
}
