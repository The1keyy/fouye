import { CHALLENGE_TEXT, L3_TEXT } from '../../content/challenges.js'
import { ACTION_LABELS, ACTIONS, DOORS, PRINCIPALS } from '../../content/iam.js'
import { Mission } from './Mission.js'
import { scoreLeastPrivilege } from './scoring.js'

/** Starting attachments: two identities with everything, one that can't do its job, one with a little too much. */
export const L3_START = {
  developer: ['FullAccess'],
  auditor: [],
  intern: ['FullAccess'],
  backup: ['StorageRead', 'DbAdmin']
}
const ATTACKER = 'intern' // whose badge is stolen in the drill
const REACH = 4.5 // m from the IAM terminal
/** Every action on its own vault: what a stolen badge tries. */
const DRILL = Object.keys(DOORS).flatMap((doorId) => ACTIONS.filter((a) => DOORS[doorId].resource.endsWith(a.split(':')[0] === 'db' ? 'database' : a.split(':')[0])).map((a) => [a, doorId]))

/**
 * Level 3 — Least Privilege (GAME_DESIGN §5.2). Uses the existing IAM engine, the team's avatars, the vault doors,
 * the badge readers, the console's Identity tab and the pendant.
 *   reach the IAM terminal → open the Identity tab → work shift (F): every job must be allowed → stolen-badge
 *   drill (F): an attacker with the Intern's badge tries every action on every vault; it must open nothing the
 *   Intern's job doesn't need.
 *
 * The mission is complete only when both hold on the CURRENT policies (any change after a passed shift asks for a
 * new shift), so it can't be finished by granting everything (the drill fails) or by removing everything (the
 * shift fails). A drill that opens an unneeded door is a failed test; `maxStrikes` end the mission.
 *
 * services: { iam: IAMController (iam, routine, overPrivileged()), terminal: { x, z }, player: { position },
 *   isIdentityTabOpen(), security(state) }
 */
export class LeastPrivilege extends Mission {
  setup () {
    const ctl = this.services.iam
    ctl.iam.setAttachments(L3_START)
    ctl.routine.ambient = false
    ctl.routine.resetAvatars()
    ctl.routine.config.speed = this.config.walkSpeed
    this.test = null // { kind: 'shift'|'drill', pending: [[principalId, action, doorId]], refused: [], opened: [] }
    this.shiftOk = false
  }

  /** F in play: run the work shift, or the drill once the shift passed on the current policies. */
  execute () {
    if (!this.isCurrent('jobs') && !this.isCurrent('drill')) return false
    if (this.test) {
      this.emit('hud:toast', { title: L3_TEXT.busy, text: '', kind: 'info', duration: 2.5 })
      return true
    }
    if (this.isCurrent('drill') && this.shiftOk) this._drill()
    else this._shift()
    return true
  }

  onEvent (type, e) {
    if (type === 'iam:policiesChanged' && this.shiftOk) {
      this.shiftOk = false
      if (this.isCurrent('drill')) this.emit('hud:toast', { title: L3_TEXT.changed, text: '', kind: 'info', duration: 4 })
    }
    if ((type === 'iam:accessGranted' || type === 'iam:accessDenied') && this.test) this._attempt(e, type === 'iam:accessGranted')
  }

  tick () {
    const { terminal, player } = this.services
    if (this.isCurrent('reach') && Math.hypot(player.position.x - terminal.x, player.position.z - terminal.z) < REACH) this.complete('reach')
    if (this.isCurrent('review') && this.services.isIdentityTabOpen()) this.complete('review')
  }

  score () {
    const ctl = this.services.iam
    const metrics = {
      fullAccess: ctl.iam.principals.filter((p) => p.policyIds.includes('FullAccess')).length,
      overPrivileged: ctl.overPrivileged().length
    }
    return { ...scoreLeastPrivilege(metrics, this.config, this.def.stars), metrics }
  }

  dispose () {
    this.test = null
  }

  /** @private */
  _shift () {
    const pending = []
    for (const p of PRINCIPALS) {
      this.services.iam.routine.tour(p.id, p.jobs)
      for (const [action, doorId] of p.jobs) pending.push([p.id, action, doorId])
    }
    this.test = { kind: 'shift', pending, refused: [], opened: [] }
    this.setProgress(L3_TEXT.shiftProgress(0, pending.length))
    this.emit('hud:toast', { ...L3_TEXT.shiftStart, kind: 'info', duration: 4 })
  }

  /** @private */
  _drill () {
    this.services.iam.routine.tour(ATTACKER, DRILL)
    this.test = { kind: 'drill', pending: DRILL.map(([a, d]) => [ATTACKER, a, d]), refused: [], opened: [] }
    this.emit('hud:toast', { ...L3_TEXT.drillStart, kind: 'warning', duration: 5 })
  }

  /** One decision at a door; ignored unless it is an attempt of the running test. @private */
  _attempt ({ principalId, action, doorId }, allowed) {
    const t = this.test
    const i = t.pending.findIndex(([p, a, d]) => p === principalId && a === action && d === doorId)
    if (i < 0) return
    t.pending.splice(i, 1)
    const who = PRINCIPALS.find((p) => p.id === principalId)
    if (t.kind === 'shift') {
      if (!allowed) t.refused.push(`${who.name} could not ${ACTION_LABELS[action]}`)
      const total = PRINCIPALS.reduce((s, p) => s + p.jobs.length, 0)
      this.setProgress(L3_TEXT.shiftProgress(total - t.pending.length - t.refused.length, total))
    } else if (allowed && !who.jobs.some(([a, d]) => a === action && d === doorId)) {
      t.opened.push(`the ${DOORS[doorId].name} (${ACTION_LABELS[action]})`)
      this.services.security?.('threat')
    }
    if (t.pending.length === 0) this._endTest()
  }

  /** @private */
  _endTest () {
    const t = this.test
    this.test = null
    this.setProgress('')
    if (t.kind === 'shift') {
      if (t.refused.length) return this.emit('hud:toast', { ...L3_TEXT.shiftFail(t.refused.join('; ')), kind: 'warning', duration: 9 })
      this.shiftOk = true
      this.emit('hud:toast', { ...L3_TEXT.shiftOk, kind: 'success', duration: 5 })
      this.complete('jobs')
      return
    }
    if (!t.opened.length) {
      this.complete('drill')
      this.services.security?.('secure')
      return this.finish(true, [L3_TEXT.drillOk.text])
    }
    const reason = L3_TEXT.drillFail(t.opened.join(', '))
    const left = this.strike(reason)
    if (left > 0) this.emit('hud:toast', { title: 'Badge not contained', text: `${reason} ${CHALLENGE_TEXT.strikes(left)}`, kind: 'danger', duration: 10 })
  }
}
