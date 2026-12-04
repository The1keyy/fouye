import { GROUP_NAMES, INFRASTRUCTURE } from '../content/infrastructure.js'
import { failureHelp } from '../content/learning.js'
import { ZONE_NAMES } from '../content/zones.js'
import { FUNCTIONS } from '../content/wayfinding.js'
import { CloudInfrastructure, COMPONENTS, WEB_SERVERS } from '../simulation/infrastructure/CloudInfrastructure.js'
import { SERVER_ROWS } from '../world/network/campusNetwork.js'
import { ResourceCard } from '../ui/ResourceCard.js'
import { InfrastructureVisuals } from '../visuals/InfrastructureVisuals.js'
import { Interactable } from './Interactable.js'

/** Interaction shape of each component (positions come from the world anchors). */
const SHAPES = {
  gateway: { node: 'gateway', footprint: 1.2, range: 3, markerHeight: 10.6, focusY: 5 }, // walk under the arch
  loadBalancer: { node: 'loadBalancer', footprint: 1.6, range: 1.6, markerHeight: 9.4, focusY: 3.5 },
  database: { node: 'databasePrimary', footprint: 1.4, range: 1.6, markerHeight: 5.6, focusY: 2 },
  storage: { node: 'storage', footprint: 1.6, range: 1.6, markerHeight: 3.3, focusY: 1 }
}
// Web servers: one per rack row, used at the row's east end (where its cable arrives). The inspect camera
// frames that end (x −37.6, just inside the row's end face at −37.4): framing the middle of the 8-m row put the
// camera's pivot inside the racks and the view went black (Phase 11G, finding G3).
for (const [id, z] of Object.entries(SERVER_ROWS)) {
  SHAPES[id] = { x: -37.9, z, footprint: 0.55, range: 1.4, markerHeight: 2.9, focusY: 1.6, focusX: -37.6 }
}
const INTERACT_LABEL = { online: 'Power off', offline: 'Power on', failed: 'Restart' }
/** Function line per component (content/wayfinding.js) and the action-bar badge per visual state. */
const PURPOSE = { gateway: FUNCTIONS.gateway, loadBalancer: FUNCTIONS.loadBalancer, database: FUNCTIONS.database, storage: FUNCTIONS.storage }
const BADGE = { serving: ['success', 'Online'], idle: ['warning', 'Idle'], offline: ['neutral', 'Off'], failed: ['danger', 'Failed'] }

/**
 * Glue between the pure infrastructure model, its 3D visuals, the interaction system and the HUD:
 *  - registers the five components as interactables (E power on/off/restart, W inspect, D info);
 *  - E toggles power → the model changes → beacons/lights/racks react, 'infra:stateChanged' is emitted;
 *  - D toggles the live resource card, which follows the targeted (or nearest) resource.
 */
export class InfrastructureController {
  /**
   * @param {object} opts
   * @param {import('three').Scene} opts.scene
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {import('./InteractionSystem.js').InteractionSystem} opts.interaction
   * @param {import('../ui/HUD.js').HUD} opts.hud
   * @param {{ position: { x: number, z: number } }} opts.player the PlayerController
   * @param {object} opts.anchors world anchors (nodes, lights, rackLights)
   * @param {number} opts.rackColor
   * @param {Record<string, string[]>} opts.bindings
   * @param {{ range: number, refreshHz: number }} opts.config resource card settings
   */
  constructor ({ scene, events, interaction, hud, player, anchors, rackColor, bindings, config }) {
    this.events = events
    this.interaction = interaction
    this.hud = hud
    this.player = player
    this.config = config
    this.model = new CloudInfrastructure({ onChange: (e) => this._onChange(e) })
    this.visuals = new InfrastructureVisuals({ scene, anchors, model: this.model, rackColor })
    this.card = new ResourceCard({ parent: hud.status ?? hud.el, bindings })
    this.cardTarget = null
    this._refreshTimer = 0

    /** @type {Record<string, Interactable>} */
    this.interactables = {}
    for (const id of Object.keys(COMPONENTS)) {
      const shape = SHAPES[id]
      const node = shape.node ? anchors.nodes[shape.node] : {}
      const x = shape.x ?? node.x
      const z = shape.z ?? node.z
      const def = INFRASTRUCTURE[id]
      this.interactables[id] = interaction.add(new Interactable({
        id,
        kind: 'resource',
        name: def.name,
        zone: def.zone,
        x,
        z,
        footprint: shape.footprint,
        range: shape.range,
        markerHeight: shape.markerHeight,
        focus: { x: shape.focusX ?? node.x ?? x, y: shape.focusY, z: node.z ?? z },
        verbs: { interact: INTERACT_LABEL.online, inspect: true, resourceInfo: true },
        purpose: PURPOSE[id] ?? FUNCTIONS.server,
        inspectInfo: { title: def.name, subtitle: `${def.type} · ${ZONE_NAMES[def.zone]}`, text: def.summary }
      }))
    }

    /** Challenge Mode hook (Phase 10): `(id) => true` when a level handles E on that resource itself. */
    this.useHandler = null
    /** True while a mission sets up or restores machines: their state changes are not announced as news. */
    this.quiet = false
    this._syncBadges()
    this._offs = [
      events.on('interact:use', ({ kind, id }) => { if (kind === 'resource' && !this.useHandler?.(id)) this.model.togglePower(id) }),
      events.on('interact:resourceInfo', () => this.toggleCard())
    ]
  }

  /** Overrides a resource's E label (Challenge Mode); `resyncLabels` restores the power labels. */
  setInteractLabel (id, label) {
    this.interactables[id]?.setInteractLabel(label)
  }

  resyncLabels () {
    for (const [id, it] of Object.entries(this.interactables)) it.setInteractLabel(INTERACT_LABEL[this.model.status(id)])
  }

  /** D: shows/hides the live resource card. */
  toggleCard () {
    this.card.setVisible(!this.card.visible)
    this._refreshTimer = 0
    this._renderCard(true)
  }

  /** @param {number} dt @param {number} elapsed */
  update (dt, elapsed) {
    this.model.update(dt)
    this.visuals.update(dt, elapsed)
    if (!this.card.visible) return
    this._refreshTimer -= dt
    this._renderCard(false)
  }

  /** @param {import('../core/Debug.js').Debug} debug */
  addDebugControls (debug) {
    const f = debug.addFolder('Infrastructure')
    const view = {}
    for (const id of Object.keys(COMPONENTS)) {
      view[id] = this.model.status(id)
      f.add(view, id, ['online', 'offline', 'failed']).onChange((v) => this.model.setStatus(id, v))
    }
    this._debugView = view
    f.close()
  }

  dispose () {
    this._offs.forEach((off) => off())
    this.visuals.dispose()
    this.card.dispose()
  }

  /**
   * The resource the card describes: the targeted one, else the nearest within range.
   * @private
   */
  _pickCardTarget () {
    const t = this.interaction.target
    if (t?.kind === 'resource') return t.id
    let best = null
    let bestD = this.config.range
    for (const it of Object.values(this.interactables)) {
      const d = Math.hypot(it.x - this.player.position.x, it.z - this.player.position.z) - it.footprint
      if (d < bestD) {
        bestD = d
        best = it.id
      }
    }
    return best
  }

  /** Rewrites the card at `refreshHz`, or immediately when its resource changes. @private */
  _renderCard (force) {
    const id = this._pickCardTarget()
    if (!force && id === this.cardTarget && this._refreshTimer > 0) return
    this.cardTarget = id
    this._refreshTimer = 1 / this.config.refreshHz
    if (!id) return this.card.render(null, null, '', '')
    const info = this.model.info(id)
    const look = this.visuals.look(id)
    this.card.render(info, INFRASTRUCTURE[id], look, this._note(info, look))
  }

  /** Plain-language reason for the current state (the lesson). @private */
  _note (info, look) {
    const name = (id) => INFRASTRUCTURE[id]?.name ?? GROUP_NAMES[id]
    const downstream = info.downstream.map(name).join(' and ')
    const servers = info.onlineServers
    if (look === 'serving') {
      if (info.dropped > 0.5) return `Overloaded: about ${Math.round((info.dropped / (info.throughput + info.dropped)) * 100)} % of requests are dropped. Turn another web server on.`
      if (info.id === 'loadBalancer') return `Serving traffic, spread across ${servers} of ${WEB_SERVERS.length} web servers.`
      return info.load >= 0.85 ? 'Serving traffic, close to capacity.' : 'Serving traffic normally.'
    }
    if (look === 'idle') {
      if (info.blockedBy === 'webServers') return 'Running, but no traffic arrives: every web server is down.'
      return `Running, but no traffic arrives: the ${name(info.blockedBy)} is ${this.model.status(info.blockedBy)}.`
    }
    if (look === 'offline') {
      if (info.group === 'web') return servers ? `Powered off. The load balancer sends its share to the other ${servers} server${servers === 1 ? '' : 's'}.` : 'Powered off. With every web server down, no request can be answered.'
      return downstream ? `Powered off. The ${downstream} behind it get no traffic.` : 'Powered off. Requests that need it now fail.'
    }
    return info.group === 'web' ? 'Failed. Its traffic goes to the other servers; restart it (E).' : 'Failed. Restart it (E) to restore service.'
  }

  /** Live status badge on every component (one change can idle the ones behind it). @private */
  _syncBadges () {
    for (const [id, it] of Object.entries(this.interactables)) it.setStatus(...(BADGE[this.visuals.look(id)] ?? BADGE.offline))
  }

  /** @private */
  _onChange ({ id, from, to }) {
    this.interactables[id]?.setInteractLabel(INTERACT_LABEL[to])
    this._syncBadges()
    if (this._debugView) this._debugView[id] = to
    const name = INFRASTRUCTURE[id].name
    const text = to === 'offline' ? `${name} powered off` : to === 'failed' ? `${name} failed` : `${name} back online`
    // Switching power is the player's own action: confirm it in the action bar + log (routine), but a
    // failure is news: show it.
    if (!this.quiet) this.events.emit('hud:toast', { title: text, text: to === 'failed' ? failureHelp(name) : '', kind: to === 'online' ? 'success' : to === 'failed' ? 'danger' : 'warning', routine: to !== 'failed' })
    this.events.emit('infra:stateChanged', { id, from, to, quiet: this.quiet }) // quiet: a mission's setup, not news
    this._refreshTimer = 0
  }
}
