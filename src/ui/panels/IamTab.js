import { ACTION_LABELS, ACTIONS, DOORS, explainDecision, IAM_HELP, LEAST_PRIVILEGE, overPrivileged, POLICIES, PRINCIPALS, SIMPLIFICATIONS, START_ATTACHMENTS } from '../../content/iam.js'
import { evaluate } from '../../simulation/iam/IAMEngine.js'
import { el } from './Panel.js'

/**
 * The Security Console's second tab: Identity & access (Phase 9).
 *
 * Left: the identities (people and services) with a status badge — "jobs blocked", "over-privileged",
 * or "least privilege ✓". Right, for the selected identity: what its job needs (✓/✗ live), its attached
 * policies (✕ to detach, a dropdown to attach more), and the effective-permissions grid (every door ×
 * action: allowed / denied / explicitly denied). Bottom: an access test (who, what, which door) that sends
 * that identity's avatar to the door (F), presets, and a log of explained decisions.
 * All controls are buttons/selects marked data-nav, so the whole tab works with the keyboard.
 */
export class IamTab {
  /**
   * @param {object} opts
   * @param {import('../../simulation/iam/IAMEngine.js').IAMEngine} opts.iam
   * @param {(principalId: string, action: string, doorId: string) => void} opts.onTest run an access test
   */
  constructor ({ iam, onTest }) {
    this.iam = iam
    this.onTest = onTest
    this.selected = PRINCIPALS[0].id
    this.el = el('div', 'iam-tab')
    this.el.append(el('p', 'iam-help', IAM_HELP))
    const cols = el('div', 'iam-cols')
    this.list = el('div', 'iam-list')
    this.list.setAttribute('role', 'listbox')
    this.list.setAttribute('aria-label', 'Identities')
    this.detail = el('div', 'iam-detail')
    cols.append(this.list, this.detail)
    this.testRow = el('div', 'iam-test')
    this.logEl = el('ul', 'iam-log')
    this.logEl.setAttribute('aria-label', 'Recent access decisions')
    const logSection = el('section', 'panel-section')
    logSection.append(el('h2', 'panel-section__title', 'Recent access decisions'), this.logEl)
    // The access test sits on top so what the footer's Run access test / F will do is always visible.
    this.el.append(this.testRow, cols, logSection, el('p', 'fw-note', SIMPLIFICATIONS))
    this._buildTestRow()
    this.render()
  }

  /** Can principal `id` do `action` on `resource` right now? */
  can (id, action, resource) {
    return evaluate(this.iam.principal(id), action, resource, this.iam.policies).allowed
  }

  /** Status of one identity for its badge. */
  status (p) {
    const blocked = p.jobs.some(([a, d]) => !this.can(p.id, a, DOORS[d].resource))
    if (blocked) return { kind: 'bad', text: 'a job is blocked' }
    if (overPrivileged(p, (a, r) => this.can(p.id, a, r))) return { kind: 'warn', text: 'over-privileged' }
    return { kind: 'good', text: 'least privilege ✓' }
  }

  /** Rebuilds the lists (after attach/detach/select), keeping keyboard focus where it was. */
  render () {
    const focusKey = document.activeElement?.dataset?.focusKey
    this.list.replaceChildren()
    for (const p of PRINCIPALS) {
      const s = this.status(p)
      const b = el('button', `iam-who${p.id === this.selected ? ' is-selected' : ''}`)
      b.type = 'button'
      b.dataset.nav = ''
      b.dataset.focusKey = `who:${p.id}`
      b.setAttribute('role', 'option')
      b.setAttribute('aria-selected', String(p.id === this.selected))
      b.style.setProperty('--who', `#${p.color.toString(16).padStart(6, '0')}`)
      b.append(el('span', 'iam-who__name', p.name), el('span', `iam-badge is-${s.kind}`, s.text))
      b.addEventListener('click', () => { this.selected = p.id; this.render() })
      this.list.append(b)
    }
    this._renderDetail()
    this.refreshLog()
    if (focusKey) {
      // The focused control may be gone (a detached policy's ✕): fall back so focus never leaves the dialog.
      const target = [focusKey, `attach-select:${this.selected}`, `who:${this.selected}`]
        .map((k) => this.el.querySelector(`[data-focus-key="${k}"]`))
        .find((n) => n && !n.disabled)
      target?.focus({ preventScroll: true })
    }
  }

  /** Updates the decision log (called by the controller after each attempt). */
  refreshLog () {
    const names = Object.fromEntries(PRINCIPALS.map((p) => [p.id, p.name]))
    const doorOf = (resource) => Object.values(DOORS).find((d) => d.resource === resource)?.name ?? resource
    const rows = this.iam.log.slice(0, 5).map((l) => {
      const li = el('li', l.decision.allowed ? 'is-good' : 'is-bad', `${l.decision.allowed ? '✓' : '✗'} ${explainDecision(names[l.principalId], l.action, doorOf(l.resource), l.decision)}`)
      return li
    })
    this.logEl.replaceChildren(...rows)
    if (!rows.length) this.logEl.append(el('li', 'is-empty', 'No attempts yet. The team walks to the vault doors on their own, or run a test below.'))
  }

  /** @private */
  _renderDetail () {
    const p = PRINCIPALS.find((x) => x.id === this.selected)
    const principal = this.iam.principal(p.id)
    this.detail.replaceChildren()
    const head = el('header', 'iam-detail__head')
    head.append(el('h3', '', p.name), el('span', 'iam-kind', p.kind === 'service' ? 'service account' : 'user'))
    this.detail.append(head, el('p', 'panel-text', p.about))

    const jobs = el('ul', 'iam-jobs')
    for (const [action, door] of p.jobs) {
      const ok = this.can(p.id, action, DOORS[door].resource)
      jobs.append(el('li', ok ? 'is-good' : 'is-bad', `${ok ? '✓' : '✗'} Needs to ${ACTION_LABELS[action]} (${action}) in the ${DOORS[door].name}`))
    }
    this.detail.append(section('Job needs', jobs))

    const chips = el('div', 'iam-chips')
    for (const id of principal.policyIds) {
      const pol = this.iam.policies[id]
      const chip = el('span', `iam-chip${pol.statements.some((s) => s.effect === 'Deny') ? ' is-deny' : ''}${id === 'FullAccess' ? ' is-danger' : ''}`)
      chip.title = pol.summary ?? ''
      chip.append(el('span', '', pol.name))
      const x = navButton('✕', `Detach ${pol.name} from ${p.name}`, `detach:${p.id}:${id}`, () => { this.iam.detach(p.id, id); this.render() })
      x.className = 'iam-chip__x'
      chip.append(x)
      chips.append(chip)
    }
    if (!principal.policyIds.length) chips.append(el('span', 'iam-none', 'No policies: every request is denied.'))
    const attachRow = el('div', 'iam-attach')
    const select = el('select', 'fw-field')
    select.dataset.nav = ''
    select.dataset.focusKey = `attach-select:${p.id}`
    select.setAttribute('aria-label', `Policy to attach to ${p.name}`)
    const free = POLICIES.filter((pol) => !principal.policyIds.includes(pol.id))
    for (const pol of free) {
      const o = el('option', '', `${pol.name} — ${pol.summary}`)
      o.value = pol.id
      select.append(o)
    }
    select.disabled = free.length === 0
    const attach = navButton('Attach', `Attach the selected policy to ${p.name}`, `attach:${p.id}`, () => { if (select.value) { this.iam.attach(p.id, select.value); this.render() } })
    attach.className = 'fw-btn'
    attach.disabled = free.length === 0
    attachRow.append(select, attach)
    this.detail.append(section('Attached policies', chips, attachRow))

    const grid = el('div', 'iam-grid')
    grid.setAttribute('role', 'table')
    grid.setAttribute('aria-label', `Effective permissions of ${p.name}`)
    grid.append(el('span', 'iam-grid__corner'), ...Object.values(DOORS).map((d) => el('span', 'iam-grid__head', d.short)))
    for (const action of ACTIONS) {
      grid.append(el('span', 'iam-grid__action', action))
      for (const door of Object.values(DOORS)) {
        const d = evaluate(principal, action, door.resource, this.iam.policies)
        const cell = el('span', `iam-cell is-${d.reason}`, d.allowed ? '✓' : d.reason === 'explicit-deny' ? '⛔' : '·')
        cell.title = d.allowed ? `Allowed by ${d.match.policyName}` : d.reason === 'explicit-deny' ? `Denied by ${d.match.policyName}` : 'Not allowed by any policy'
        grid.append(cell)
      }
    }
    this.detail.append(section('Effective permissions', grid))
    // Keep the access test's "who" in sync with the selection.
    if (this.testWho) this.testWho.value = p.id
  }

  /** @private */
  _buildTestRow () {
    this.testRow.append(el('span', 'iam-test__label', 'Access test:'))
    this.testWho = options('who', PRINCIPALS.map((p) => [p.id, p.name]))
    this.testAction = options('action', ACTIONS.map((a) => [a, a]))
    this.testDoor = options('door', Object.entries(DOORS).map(([id, d]) => [id, d.name]))
    const run = navButton('Run test', 'Send this identity to the door to try it', 'iam:run', () => this.runTest())
    run.className = 'fw-btn fw-btn--primary'
    const least = navButton('Least privilege', 'Preset: exactly what each job needs', 'iam:least', () => { this.iam.setAttachments(LEAST_PRIVILEGE); this.render() })
    least.className = 'fw-btn'
    const reset = navButton('Reset', 'Back to the starting (over-privileged) setup', 'iam:reset', () => { this.iam.setAttachments(START_ATTACHMENTS); this.render() })
    reset.className = 'fw-btn'
    this.testRow.append(this.testWho, this.testAction, this.testDoor, run, el('span', 'fw-tools__sep', 'Presets:'), least, reset)
  }

  /** F / Run test. */
  runTest () {
    this.onTest(this.testWho.value, this.testAction.value, this.testDoor.value)
  }
}

function section (title, ...content) {
  const s = el('section', 'panel-section iam-section')
  s.append(el('h2', 'panel-section__title', title), ...content)
  return s
}

function navButton (text, label, key, onClick) {
  const b = el('button', '', text)
  b.type = 'button'
  b.dataset.nav = ''
  b.dataset.focusKey = key
  b.setAttribute('aria-label', label)
  b.title = label
  b.addEventListener('click', onClick)
  return b
}

function options (name, pairs) {
  const s = el('select', 'fw-field')
  s.dataset.nav = ''
  s.dataset.focusKey = `test:${name}`
  s.setAttribute('aria-label', `Access test ${name}`)
  for (const [value, text] of pairs) {
    const o = el('option', '', text)
    o.value = value
    s.append(o)
  }
  return s
}
