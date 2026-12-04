import { DESTINATIONS, FUNCTIONS, NAV_TEXT } from '../content/wayfinding.js'
import { Interactable } from '../interaction/Interactable.js'
import { NAV_EDGES, NAV_NODES, zoneAt } from './campusNav.js'
import { NavGraph, obstaclesFrom, snapToWalkable } from './pathfinding.js'

const ZONE_CHECK = 0.25 // s between district checks
const ROUTE_REFRESH = 0.4 // s between route recomputations (the player moves ~2.5 m at a sprint)
const TERMINAL_STAND = 1.3 // m in front of a terminal's screen
const GUIDE_SWITCH = 5 // m: a "nearest" checklist target is swapped for one this much closer (no flip-flopping)
/** First-steps checklist → where that step happens (null = anywhere). */
const STEP_PLACES = { read: 'terminal', inspect: 'resource', info: 'resource', reroute: 'webServers' }
const RESOURCE_DESTS = ['gateway', 'loadBalancer', 'webServers', 'database', 'storage']

/**
 * Player navigation (Phase 11C): where the player is, and where they are being guided.
 *
 *   'nav:zone'     { zone, from, initial }      district changed (hysteresis at the borders: no flicker)
 *   'nav:route'    { id, name, zone, icon, target, radius, points, length, distance, source } | null   the current
 *                  guidance (`distance` = walking meters, null at Minimal assistance)
 *   'nav:arrived'  { id, name, source }         destination reached (then guidance ends)
 *
 * Destinations come from content/wayfinding.js (chosen in the Navigate panel or at a hub directory), or
 * from the first-steps checklist ("objective" guidance: the nearest unread terminal, the nearest machine…).
 * Routes follow the waypoint graph and bend around buildings (navigation/pathfinding.js). The assistance
 * level (`getAssist`: full / minimal / off, Phase 11C.6) decides how much of this is shown.
 */
export class NavigationSystem {
  /**
   * @param {object} opts
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {{ position: { x: number, z: number } }} opts.player the PlayerController
   * @param {{ colliders: { min: object, max: object }[] }} opts.collision
   * @param {{ id: string, zone: string, title: string, position: { x: number, z: number }, yaw: number }[]} [opts.terminals] world anchors
   * @param {{ isDiscovered: (id: string) => boolean }} [opts.progress]
   * @param {import('../interaction/InteractionSystem.js').InteractionSystem} [opts.interaction] hub directories (E)
   * @param {{ id: string, at: number[], yaw: number, size: number[], front: object, back?: object }[]} [opts.directories] signs whose faces are directories
   * @param {() => void} [opts.openPicker] opens the Navigate panel
   * @param {() => 'full'|'minimal'|'off'} [opts.getAssist]
   */
  constructor ({ events, player, collision, terminals = [], progress = null, interaction = null, directories = [], openPicker = null, getAssist = () => 'full' }) {
    this.events = events
    this.player = player
    this.terminals = terminals
    this.progress = progress
    this.openPicker = openPicker
    this.getAssist = getAssist
    this.graph = new NavGraph(NAV_NODES, NAV_EDGES, obstaclesFrom(collision.colliders))
    this.zone = null
    /** @type {{ id: string, name: string, zone: string, icon: string, target: number[], radius: number, exits?: string[], source: string } | null} */
    this.destination = null
    this.route = null
    this.step = null
    this._suppressStep = null
    this._zoneTimer = 0
    this._routeTimer = 0
    this._from = [0, 0]

    // Hub directories: E opens the Navigate panel (both faces of each directory kiosk).
    for (const s of directories) {
      for (const [side, face, yaw] of [['front', s.front, s.yaw], ['back', s.back, s.yaw + Math.PI]]) {
        if (!face?.interactive || !interaction) continue
        const nx = Math.sin(yaw)
        const nz = Math.cos(yaw)
        interaction.add(new Interactable({
          id: `${s.id}-${side}`, kind: 'directory', name: 'Campus directory', zone: 'hub',
          x: s.at[0] + nx * 0.3, z: s.at[2] + nz * 0.3, footprint: 0.5, range: 2.2, markerHeight: s.at[1] + s.size[1] / 2 + 0.5,
          focus: { x: s.at[0], y: s.at[1], z: s.at[2] }, front: { x: nx, z: nz, minDot: 0.2 },
          verbs: { interact: 'Choose destination', inspect: true },
          purpose: FUNCTIONS.directory,
          inspectInfo: { title: 'Campus directory', subtitle: 'Central Hub', text: 'Shows where every zone is from here. Press E to pick a destination: arrows on the floor and a marker lead you there, around buildings. N opens the campus map anywhere.' }
        }))
      }
    }

    this._offs = [
      events.on('state:changed', ({ from, to }) => {
        if (to === 'FREE_ROAM' && from === 'MENU') this._announceZone(true)
        if (to === 'MENU') { this.zone = null; this.clearDestination(false) }
      }),
      events.on('interact:use', ({ kind }) => { if (kind === 'directory') this.openPicker?.() }),
      events.on('freeRoam:step', ({ id }) => this._onStep(id)),
      events.on('terminal:discovered', () => { if (this.destination?.source === 'objective' && this.step === 'read') this._guideStep() }),
      events.on('settings:changed', ({ key }) => { if (key === 'navAssist' || key === '*') this._onAssistChanged() })
    ]
  }

  /** Every destination the player can choose (content/wayfinding.js). */
  get destinations () {
    return DESTINATIONS
  }

  /** True when the player may be guided at all (assistance not Off). */
  get enabled () {
    return this.getAssist() !== 'off'
  }

  /**
   * Starts guidance to a destination chosen by the player.
   * @param {string} id destination id (content/wayfinding.js)
   * @returns {boolean} false if unknown or navigation help is off
   */
  setDestination (id) {
    const d = DESTINATIONS.find((x) => x.id === id)
    if (!d || !this.enabled) return false
    this._start({ ...d, source: 'player' })
    return true
  }

  /**
   * Challenge Mode (Phase 10): the current mission objective's place. Like a player's choice (the first-steps
   * guide never replaces it), announced as an objective. Ignored when navigation help is off.
   * @param {string} id destination id
   */
  setMissionDestination (id) {
    const d = DESTINATIONS.find((x) => x.id === id)
    if (!d || !this.enabled) return false
    this._start({ ...d, source: 'mission' })
    return true
  }

  /** Ends mission guidance (objective done, mission over); the player's own destination is kept. */
  clearMissionDestination () {
    if (this.destination?.source === 'mission') this.clearDestination(false)
  }

  /**
   * Starts guidance to a spot marked on the campus map (Phase 11F). The spot is snapped to walkable ground
   * first (never inside a building, a prop or the water).
   * @param {number[]} point [x, z]
   * @param {string} [name]
   * @returns {number[] | null} the snapped target, or null if refused (help off / nothing walkable nearby)
   */
  setCustomDestination (point, name = 'Marked spot') {
    if (!this.enabled) return null
    const target = this.snap(point)
    if (!target) return null
    this._start({ id: 'custom', name, zone: 'hub', icon: 'flag', purpose: 'A spot you marked on the campus map', target, radius: 1.5, source: 'player' })
    return target
  }

  /** Nearest walkable point to a floor point (or null). */
  snap (point) {
    return snapToWalkable(point, this.graph.obstacles, { maxRadius: 20 }) // 20 m reaches the quay from anywhere in the water
  }

  /** Route and walking distance from the player to a point, without starting guidance (map previews). */
  preview (target) {
    return this.graph.route([this.player.position.x, this.player.position.z], target)
  }

  /**
   * Ends guidance.
   * @param {boolean} [byPlayer] the player pressed "Stop guidance": don't re-offer the current step's place
   */
  clearDestination (byPlayer = true) {
    if (byPlayer && this.step) this._suppressStep = this.step
    const had = this.destination
    this.destination = null
    this.route = null
    if (had) this.events.emit('nav:route', null)
  }

  /** @param {number} dt */
  update (dt) {
    const p = this.player.position
    this._zoneTimer -= dt
    if (this._zoneTimer <= 0) {
      this._zoneTimer = ZONE_CHECK
      const zone = zoneAt(p.x, p.z, this.zone)
      if (zone !== this.zone) this._announceZone(false, zone)
    }
    const d = this.destination
    if (!d) return
    if (Math.hypot(d.target[0] - p.x, d.target[1] - p.z) <= d.radius) return this._arrive()
    this._routeTimer -= dt
    if (this._routeTimer > 0) return
    // "Read a terminal" / "Inspect a machine" lead to the NEAREST one: re-pick it as the player wanders off (11G.4).
    if (d.source === 'objective' && this._guideStep(true)) return
    this._recompute()
  }

  dispose () {
    this._offs.forEach((off) => off())
  }

  /** @private */
  _start (dest) {
    this.destination = dest
    this._routeTimer = 0
    this._recompute()
    // Contextual hint (Full): say where the arrows lead, once per new destination.
    if (this.getAssist() === 'full') {
      const title = dest.source === 'player' ? NAV_TEXT.heading(dest.name) : NAV_TEXT.objective(dest.name)
      this.events.emit('hud:toast', { title, text: NAV_TEXT.follow, kind: 'info', duration: 4, tag: 'nav' })
    }
  }

  /** Recomputes the route from the player's position and announces it. @private */
  _recompute () {
    const d = this.destination
    if (!d) return
    this._routeTimer = ROUTE_REFRESH
    this._from[0] = this.player.position.x
    this._from[1] = this.player.position.z
    this.route = this.graph.route([this._from[0], this._from[1]], d.target, { exitNodes: d.exits ?? null })
    this.events.emit('nav:route', {
      id: d.id, name: d.name, zone: d.zone, icon: d.icon, target: d.target, radius: d.radius,
      // Walking distance along the route (not as the crow flies); hidden at Minimal assistance.
      points: this.route.points, length: this.route.length, distance: this.getAssist() === 'full' ? this.route.length : null, source: d.source
    })
  }

  /** @private */
  _arrive () {
    const d = this.destination
    this.destination = null
    this.route = null
    this.events.emit('nav:route', null)
    this.events.emit('nav:arrived', { id: d.id, name: d.name, source: d.source })
    this.events.emit('hud:toast', { title: NAV_TEXT.arrived(d.name), text: d.purpose ?? '', kind: 'success', routine: true })
    if (d.source === 'objective') this._suppressStep = this.step // you're there: the step itself is next
  }

  /** The first-steps checklist moved on. @private */
  _onStep (id) {
    this.step = id
    this._suppressStep = null
    if (this.destination?.source === 'player' || this.destination?.source === 'mission') return // the player's own choice / the mission wins
    this._guideStep()
  }

  /** Objective guidance (Full assistance only): lead to where the current step happens. @private */
  _guideStep (rePick = false) {
    const place = STEP_PLACES[this.step]
    if (!place || this.getAssist() !== 'full' || this._suppressStep === this.step) {
      if (this.destination?.source === 'objective') this.clearDestination(false)
      return false
    }
    const dest = place === 'terminal' ? this._nearestTerminal() : place === 'resource' ? this._nearestOf(RESOURCE_DESTS) : DESTINATIONS.find((x) => x.id === place)
    if (!dest) return false
    const cur = this.destination
    if (cur?.id === dest.id) return false
    if (rePick && cur && this._dist(dest.target) > this._dist(cur.target) - GUIDE_SWITCH) return false
    this._start({ ...dest, source: 'objective' })
    return true
  }

  /** Straight-line floor distance from the player (m). @private */
  _dist ([x, z]) {
    return Math.hypot(x - this.player.position.x, z - this.player.position.z)
  }

  /** Nearest unread info terminal, as a destination in front of its screen. @private */
  _nearestTerminal () {
    const p = this.player.position
    let best = null
    for (const t of this.terminals) {
      if (this.progress?.isDiscovered(t.id)) continue
      const x = t.position.x + Math.sin(t.yaw) * TERMINAL_STAND
      const z = t.position.z + Math.cos(t.yaw) * TERMINAL_STAND
      const d = Math.hypot(x - p.x, z - p.z)
      if (!best || d < best.d) best = { d, dest: { id: `terminal:${t.id}`, name: t.title, zone: t.zone, icon: 'terminal', purpose: 'Info terminal', target: [x, z], radius: 1.4 } }
    }
    return best?.dest ?? null
  }

  /** @private */
  _nearestOf (ids) {
    const p = this.player.position
    let best = null
    for (const d of DESTINATIONS) {
      if (!ids.includes(d.id)) continue
      const dist = Math.hypot(d.target[0] - p.x, d.target[1] - p.z)
      if (!best || dist < best.dist) best = { dist, d }
    }
    return best?.d ?? null
  }

  /** @private */
  _onAssistChanged () {
    if (!this.enabled) return this.clearDestination(false)
    if (this.destination) this._recompute() // re-announce: the visuals adapt to the new level
    else this._guideStep()
  }

  /** @private */
  _announceZone (initial, zone = zoneAt(this.player.position.x, this.player.position.z)) {
    const from = this.zone
    this.zone = zone
    this.events.emit('nav:zone', { zone, from, initial })
  }
}
