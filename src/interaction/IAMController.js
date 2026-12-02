import { DOORS, explainDecision, POLICIES, PRINCIPALS, START_ATTACHMENTS, overPrivileged } from '../content/iam.js'
import { AccessRoutine } from '../simulation/iam/accessRoutine.js'
import { evaluate, IAMEngine } from '../simulation/iam/IAMEngine.js'
import { NameTags } from '../ui/NameTags.js'

const SAVE_SECTION = 'sandbox'
const HINT_FLAG = 'hint:iam'
/** Idle spots of the team in the identity zone (between the hub path and the vault). */
const HOMES = { developer: { x: -4.5, z: -32 }, auditor: { x: 4.5, z: -32 }, intern: { x: -11, z: -33 }, backup: { x: 11, z: -33 } }

/**
 * Identity & access in Free Roam (Phase 9): glue between the pure IAMEngine, the team's routine
 * (AccessRoutine), their avatars (NpcCrowd), the vault doors (VaultDoorFX), the console's Identity tab
 * and the pendant.
 *
 *  - Every attempt is decided by IAMEngine.evaluate at the moment the avatar reaches the door; the door
 *    opens or flashes red with a lock, and `iam:accessGranted` / `iam:accessDenied` are emitted with the
 *    explanation.
 *  - Attachments persist (sandbox.iamAttachments). The sandbox starts over-privileged (the Intern has
 *    FullAccess) so there's something to fix; a one-time hint says so near the vault.
 *  - Pendant: secure (green) on a granted attempt, threat (red) on a denied one — only near the vault or
 *    with the console open.
 */
export class IAMController {
  /**
   * @param {object} opts
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {import('../utils/storage.js').Storage} opts.storage
   * @param {import('../core/Progress.js').Progress} [opts.progress]
   * @param {import('../visuals/NpcCrowd.js').NpcCrowd} opts.crowd
   * @param {import('../visuals/VaultDoorFX.js').VaultDoorFX} opts.doors
   * @param {{ position: { x: number, z: number } }} opts.player
   * @param {() => boolean} opts.isPlaying
   * @param {() => boolean} opts.isConsoleOpen
   * @param {() => number} opts.random
   * @param {{ feedbackRange: number, tags: { maxDistance: number, statusTime: number } }} opts.config
   * @param {{ parent: HTMLElement, camera: import('three').Camera, viewport: HTMLElement }} [opts.tagView] name tags (HUD)
   */
  constructor ({ events, storage, progress = null, crowd, doors, player, isPlaying, isConsoleOpen, random, config, tagView = null }) {
    this.events = events
    this.storage = storage
    this.progress = progress
    this.crowd = crowd
    this.doorFX = doors
    this.player = player
    this.isPlaying = isPlaying
    this.isConsoleOpen = isConsoleOpen
    this.config = config
    this.time = 0
    this._lastPendant = -10

    const saved = storage.read()[SAVE_SECTION]?.iamAttachments
    this.iam = new IAMEngine({
      policies: POLICIES,
      principals: PRINCIPALS.map((p) => ({ id: p.id, name: p.name, policyIds: (saved && Array.isArray(saved[p.id]) ? saved[p.id] : START_ATTACHMENTS[p.id]) ?? [] })),
      onChange: () => this._changed()
    })
    const doorX = Object.fromEntries(Object.keys(DOORS).map((id) => [id, { x: doors._door(id)?.x ?? 0 }]))
    this.routine = new AccessRoutine({
      principals: PRINCIPALS, doors: doorX, homes: HOMES, random,
      onAttempt: (principalId, action, doorId) => this.attempt(principalId, action, doorId)
    })
    /** Optional listener (the console's Identity tab) refreshed after attempts/changes. */
    this.view = null
    this.tags = tagView ? new NameTags({ ...tagView, items: PRINCIPALS.map((p) => ({ id: p.id, label: p.name, color: p.color })), config: config.tags }) : null
  }

  /** The decision at the door. Exactly IAMEngine.evaluate for that principal, action and resource. */
  attempt (principalId, action, doorId) {
    const door = DOORS[doorId]
    const decision = this.iam.check(principalId, action, door.resource)
    const principal = PRINCIPALS.find((p) => p.id === principalId)
    const text = explainDecision(principal.name, action, door.name, decision)
    if (decision.allowed) this.doorFX.grant(doorId)
    else this.doorFX.deny(doorId)
    this.tags?.setStatus(principalId, `${decision.allowed ? '✓' : '✗'} ${action}`, decision.allowed ? 'good' : 'bad')
    this.events.emit(decision.allowed ? 'iam:accessGranted' : 'iam:accessDenied', { principalId, action, doorId, resource: door.resource, decision, text })
    if (this._feedbackNear() && this.time - this._lastPendant > 0.8) {
      this._lastPendant = this.time
      this.events.emit('security:indicator', { state: decision.allowed ? 'secure' : 'threat', duration: 1.6 })
    }
    this.view?.refreshLog()
    return decision
  }

  /** Access test (F / Run test in the console): that identity walks to that door and tries. */
  test (principalId, action, doorId) {
    if (!this.routine.request(principalId, action, doorId)) return false
    const p = PRINCIPALS.find((x) => x.id === principalId)
    this.events.emit('iam:test', { principalId, action, doorId })
    this.events.emit('hud:toast', { text: `Access test: the ${p.name} walks to the ${DOORS[doorId].name} to try ${action}.`, kind: 'info', duration: 3 })
    return true
  }

  /** Who currently has more access than their job needs (for hints and the overlay). */
  overPrivileged () {
    return PRINCIPALS.filter((p) => overPrivileged(p, (a, r) => evaluate(this.iam.principal(p.id), a, r, this.iam.policies).allowed)).map((p) => p.id)
  }

  /** @param {number} dt @param {number} elapsed */
  update (dt, elapsed) {
    this.time += dt
    this.routine.update(dt)
    this.crowd.update(this.routine.avatars, elapsed)
    this.doorFX.update(dt, elapsed)
    if (this.tags && this.isPlaying()) {
      this.tags.update(dt, (id, out) => {
        const a = this.routine.avatar(id)
        return a ? out.set(a.x, 2.05, a.z) : null
      })
    }
    if (this.isPlaying()) this._maybeHint()
  }

  /** @param {import('../core/Debug.js').Debug} debug */
  addDebugControls (debug) {
    const f = debug.addFolder('IAM')
    f.add(this.routine, 'ambient').name('team routine')
    f.close()
  }

  dispose () {
    this.tags?.dispose()
    this.crowd.dispose()
    this.doorFX.dispose()
  }

  /** @private */
  _feedbackNear () {
    if (this.isConsoleOpen()) return true
    return this.isPlaying() && Math.hypot(this.player.position.x, this.player.position.z + 44) < this.config.feedbackRange
  }

  /** @private */
  _maybeHint () {
    if (!this.progress || this.progress.hasFlag(HINT_FLAG)) return
    if (Math.hypot(this.player.position.x, this.player.position.z + 40) > 14) return
    const risky = this.overPrivileged()
    if (!risky.length) return
    this.progress.setFlag(HINT_FLAG)
    const names = risky.map((id) => PRINCIPALS.find((p) => p.id === id).name).join(' and ')
    this.events.emit('hud:toast', { text: `${names} can open doors their job doesn't need. Press S → Identity & access to apply least privilege.`, kind: 'warning', duration: 7 })
  }

  /** @private */
  _changed () {
    this.storage.write(SAVE_SECTION, { ...(this.storage.read()[SAVE_SECTION] ?? {}), iamAttachments: this.iam.attachments() })
    this.events.emit('iam:policiesChanged', {})
  }
}
