import { keyLabel } from '../../content/controls.js'
import { CONSOLE_HELP, describeRule, FIELD_LABELS, PRESETS, ruleSentence, SIMPLIFICATIONS } from '../../content/firewall.js'
import { ACTIONS, MAX_RULES, PORTS, PROTOCOLS, SOURCES } from '../../simulation/firewall/FirewallEngine.js'
import { el, Panel } from './Panel.js'
import { button, iconButton, statusBadge } from '../components.js'
import { IamTab } from './IamTab.js'

const FIELDS = [
  ['action', ACTIONS],
  ['protocol', PROTOCOLS],
  ['port', PORTS],
  ['source', SOURCES]
]
const NEW_RULE = { action: 'ALLOW', protocol: 'TCP', port: 443, source: 'INTERNET' }

/**
 * The Security Console (S, or E at the firewall gate). Tab 1: Firewall rules. Tab 2 (Identity &
 * access) arrives in Phase 9 and is shown disabled.
 *
 * Every field is a dropdown that only offers valid values, and the engine validates again, so an
 * invalid rule can't exist. Keyboard: ↑/↓ move between controls (like every panel), ←/→ change a
 * dropdown's value, Enter/Space open it or press a button, F sends a test wave, S/Esc close.
 * Gameplay input is off while it's open, so typing or choosing never moves the player.
 */
export class SecurityConsole extends Panel {
  /**
   * @param {object} opts
   * @param {import('../UIManager.js').UIManager} opts.ui
   * @param {Record<string, string[]>} opts.bindings
   * @param {import('../../simulation/firewall/FirewallEngine.js').FirewallEngine} opts.firewall
   * @param {() => void} opts.onSendWave
   * @param {() => { legitPct: number|null, blockedPct: number|null, breaches: number, feed: { text: string, good: boolean }[] }} opts.getStats
   */
  constructor ({ ui, bindings, firewall, onSendWave, getStats }) {
    // Phase 9 subtitle covers both tabs; the Firewall tab keeps its own help line below.
    const firewallHelp = CONSOLE_HELP
    super({ id: 'security-console', title: 'Security Console', subtitle: 'Firewall rules decide which network traffic gets in. Identity & access decides who may do what.', variant: 'console' })
    this.ui = ui
    this.firewall = firewall
    this.getStats = getStats
    this.onSendWave = onSendWave

    const tabs = el('div', 'console-tabs')
    tabs.setAttribute('role', 'tablist')
    this.tabButtons = {}
    for (const [id, label] of [['firewall', 'Firewall'], ['iam', 'Identity & access']]) {
      const b = el('button', 'console-tab', label)
      b.type = 'button'
      b.dataset.nav = ''
      b.dataset.focusKey = `tab:${id}`
      b.setAttribute('role', 'tab')
      b.id = `console-tab-${id}`
      b.setAttribute('aria-controls', `console-panel-${id}`)
      b.addEventListener('click', () => this.showTab(id))
      this.tabButtons[id] = b
      tabs.append(b)
    }
    // ARIA tabs pattern: ←/→ move between tabs (and select them), Home/End jump.
    tabs.addEventListener('keydown', (e) => {
      const order = Object.keys(this.tabButtons).filter((id) => !this.tabButtons[id].disabled)
      const i = order.indexOf(this.activeTab)
      const next = e.code === 'ArrowRight' ? order[(i + 1) % order.length] : e.code === 'ArrowLeft' ? order[(i - 1 + order.length) % order.length] : null
      if (!next) return
      e.preventDefault()
      e.stopPropagation()
      this.showTab(next)
      this.tabButtons[next].focus({ preventScroll: true })
    })
    this.header.after(tabs)
    this.firewallPanel = el('div', 'console-tab-panel')
    this.firewallPanel.setAttribute('role', 'tabpanel')
    this.firewallPanel.id = 'console-panel-firewall'
    this.firewallPanel.setAttribute('aria-labelledby', 'console-tab-firewall')
    this.iamPanel = el('div', 'console-tab-panel')
    this.iamPanel.setAttribute('role', 'tabpanel')
    this.iamPanel.id = 'console-panel-iam'
    this.iamPanel.setAttribute('aria-labelledby', 'console-tab-iam')
    this.iamPanel.hidden = true
    this.activeTab = 'firewall'

    this.score = el('div', 'fw-score')
    this.alert = el('p', 'fw-alert')
    this.alert.setAttribute('role', 'status')
    this.table = el('div', 'fw-rules')
    this.table.setAttribute('role', 'table')
    this.table.setAttribute('aria-label', 'Firewall rules, checked top to bottom')
    // Progressive disclosure: beginners see Action · Port · Source and a plain sentence per rule; the
    // Advanced toggle reveals the protocol and per-rule hit counts.
    this.advanced = false
    const presets = el('div', 'fw-tools')
    presets.append(el('span', 'fw-tools__label', 'Start from:'))
    this.presetButtons = {}
    for (const [key, preset] of Object.entries(PRESETS)) this.presetButtons[key] = this._smallButton(preset.label, () => this._preset(key), presets)
    const tools = el('div', 'fw-tools')
    this.addRuleButton = this._smallButton('+ Add rule', () => this._add(), tools)
    this.advancedButton = button('Advanced', () => this.setAdvanced(!this.advanced), { size: 'sm', variant: 'ghost', focusKey: 'tool:advanced', title: 'Show protocol and hit counts' })
    this.advancedButton.classList.add('fw-tools__toggle')
    this.advancedButton.setAttribute('aria-pressed', 'false')
    tools.append(this.advancedButton)
    this.feed = el('ul', 'fw-feed')
    this.feed.setAttribute('aria-label', 'Recent decisions')
    const feedSection = el('section', 'panel-section')
    feedSection.append(el('h2', 'panel-section__title', 'Recent decisions at the gate'), this.feed)
    this.firewallPanel.append(el('p', 'iam-help', firewallHelp), this.score, this.alert, presets, this.table, tools, feedSection, el('p', 'fw-note', SIMPLIFICATIONS))
    this.body.append(this.firewallPanel, this.iamPanel)

    const fKeys = (bindings.execute ?? []).map(keyLabel).join('/')
    this.actionButton = this.addButton('Send test wave', () => this.runAction(), { hint: fKeys, parent: this.footer })
    this.addButton('Close', () => ui.close(this), { hint: [...(bindings.openSecurity ?? []).map(keyLabel), 'Esc'].join(' / '), parent: this.footer })
    this.closeOnKeys(ui, bindings.openSecurity ?? [])
    this.el.addEventListener('keydown', (e) => this._onConsoleKey(e, bindings))

    firewall.onChange = () => this.render()
    this.render()
    this._syncTabs()
  }

  /**
   * Adds the Identity & access tab (Phase 9).
   * @param {import('../../simulation/iam/IAMEngine.js').IAMEngine} iam
   * @param {(principalId: string, action: string, doorId: string) => void} onTest
   */
  attachIam (iam, onTest) {
    this.iamTab = new IamTab({ iam, onTest })
    this.iamPanel.append(this.iamTab.el)
    return this.iamTab
  }

  /** Beginner ⇄ advanced rule view. @param {boolean} on */
  setAdvanced (on) {
    this.advanced = on
    this.table.classList.toggle('is-advanced', on)
    this.advancedButton.setAttribute('aria-pressed', String(on))
    this.advancedButton.querySelector('.fy-btn__label').textContent = on ? 'Advanced: on' : 'Advanced'
  }

  /** @param {'firewall'|'iam'} id */
  showTab (id) {
    if (id === 'iam' && !this.iamTab) return
    this.activeTab = id
    this._syncTabs()
    if (id === 'iam') this.iamTab.render()
  }

  /** F / the footer's action button: test wave (Firewall) or access test (Identity). */
  runAction () {
    if (this.activeTab === 'iam') this.iamTab.runTest()
    else this.onSendWave()
  }

  /**
   * Challenge Mode (Phase 10): hides the presets that would hand over the answer (Recommended rules, the Least
   * privilege and sandbox Reset attachments). Players solve the mission themselves; Free Roam shows them again.
   */
  setSolutionsHidden (hidden) {
    this.presetButtons.recommended.hidden = hidden
    this.iamTab?.setPresetsHidden(hidden)
  }

  /** @private */
  _syncTabs () {
    for (const [id, b] of Object.entries(this.tabButtons)) {
      const active = id === this.activeTab
      b.classList.toggle('is-active', active)
      b.setAttribute('aria-selected', String(active))
      b.tabIndex = active ? 0 : -1
      b.disabled = id === 'iam' && !this.iamTab
    }
    this.firewallPanel.hidden = this.activeTab !== 'firewall'
    this.iamPanel.hidden = this.activeTab !== 'iam'
    this.actionButton.querySelector('.fy-btn__label').textContent = this.activeTab === 'iam' ? 'Run access test' : 'Send test wave'
  }

  /** Rebuilds the rule rows (after any edit), keeping keyboard focus on the same control. */
  render () {
    const focused = document.activeElement?.dataset?.focusKey
    this.table.replaceChildren(rowHead())
    this.firewall.rules.forEach((rule, i) => this.table.append(this._row(rule, i)))
    const def = el('div', 'fw-row fw-row--default')
    def.setAttribute('role', 'row')
    def.append(el('span', 'fw-idx', '∗'), el('span', 'fw-default', 'Default: deny everything else'), el('span', 'fw-hits'))
    def.lastChild.dataset.hits = 'default'
    this.table.append(def)
    this.addRuleButton.disabled = this.firewall.rules.length >= MAX_RULES
    this.refresh()
    if (focused) this._restoreFocus(focused)
  }

  /** Live numbers: hit counters, scores, alert, decision feed (called a few times per second while open). */
  refresh () {
    for (const node of this.table.querySelectorAll('[data-hits]')) node.textContent = String(this.firewall.hits[node.dataset.hits] ?? 0)
    const s = this.getStats()
    const pct = (v) => (v === null ? '—' : `${Math.round(v)} %`)
    this.score.replaceChildren(
      scoreItem('Legitimate traffic delivered', pct(s.legitPct), s.legitPct === null ? '' : s.legitPct >= 90 ? 'good' : 'bad'),
      scoreItem('Attacks blocked', pct(s.blockedPct), s.blockedPct === null ? '' : s.blockedPct >= 90 ? 'good' : 'bad')
    )
    const open = this.firewall.rules.some((r) => r.action === 'ALLOW' && r.source === 'ANY' && r.port === 'ANY')
    const alertText = s.breaches > 0
      ? `${s.breaches} attack${s.breaches === 1 ? '' : 's'} reached the protected app in the last minute.${open ? ' A rule allows anyone on any port.' : ''}`
      : open ? 'A rule allows anyone on any port: attackers will get through.' : ''
    this.alert.replaceChildren(...(alertText ? [statusBadge('danger', 'Risk'), el('span', '', alertText)] : []))
    this.alert.hidden = !alertText
    this.feed.replaceChildren(...s.feed.map((f) => {
      const li = el('li', f.good ? 'is-good' : 'is-bad')
      li.append(statusBadge(f.good ? 'success' : 'danger', f.good ? 'Correct' : 'Problem'), el('span', '', f.text))
      return li
    }))
    if (!s.feed.length) this.feed.append(el('li', 'is-empty', 'Waiting for traffic… (Send test wave to see attacks right away.)'))
  }

  /**
   * Puts keyboard focus back on the same control after a rebuild. If that control is gone (rule removed)
   * or disabled (a moved rule reached the top/bottom), fall back to the rule's other move button, then
   * its Action dropdown, then the first control, so focus never drops out of the dialog.
   * @private
   */
  _restoreFocus (key) {
    const [ruleId] = key.split(':')
    const candidates = [key, `${ruleId}:up`, `${ruleId}:down`, `${ruleId}:action`]
    for (const k of candidates) {
      const node = this.card.querySelector(`[data-focus-key="${k}"]`)
      if (node && !node.disabled) return node.focus({ preventScroll: true })
    }
    this.focus()
  }

  /** @private */
  _row (rule, i) {
    const row = el('div', 'fw-row')
    row.setAttribute('role', 'row')
    row.setAttribute('aria-label', `Rule ${i + 1}: ${describeRule(rule)}`)
    row.dataset.action = rule.action
    row.append(el('span', 'fw-idx', String(i + 1)))
    for (const [field, values] of FIELDS) {
      const select = el('select', `fw-field fw-field--${field}`)
      select.dataset.nav = ''
      select.dataset.focusKey = `${rule.id}:${field}`
      select.setAttribute('aria-label', `Rule ${i + 1} ${field}`)
      for (const v of values) {
        const o = el('option', '', FIELD_LABELS[field][v])
        o.value = String(v)
        select.append(o)
      }
      select.value = String(rule[field])
      select.addEventListener('change', () => {
        const raw = select.value
        this.firewall.update(rule.id, { [field]: field === 'port' && raw !== 'ANY' ? Number(raw) : raw })
      })
      row.append(select)
    }
    const hits = el('span', 'fw-hits')
    hits.dataset.hits = rule.id
    hits.title = 'Packets this rule decided'
    row.append(hits)
    const sentence = el('span', 'fw-sentence', ruleSentence(rule))
    const n = this.firewall.rules.length
    this._iconButton(row, '↑', `Move rule ${i + 1} up`, `${rule.id}:up`, i === 0, () => this.firewall.move(rule.id, -1))
    this._iconButton(row, '↓', `Move rule ${i + 1} down`, `${rule.id}:down`, i === n - 1, () => this.firewall.move(rule.id, 1))
    this._iconButton(row, '✕', `Remove rule ${i + 1}`, `${rule.id}:remove`, false, () => this.firewall.remove(rule.id))
    row.append(sentence)
    return row
  }

  /** @private */
  _iconButton (row, text, label, key, disabled, onClick) {
    row.append(iconButton(text, label, onClick, { focusKey: key, disabled, variant: text === '✕' ? 'danger' : 'secondary' }))
  }

  /** @private */
  _smallButton (text, onClick, parent) {
    const b = button(text, onClick, { size: 'sm', focusKey: `tool:${text}` })
    parent.append(b)
    return b
  }

  /** @private */
  _add () {
    const r = this.firewall.add(NEW_RULE)
    if (r.ok) this.card.querySelector(`[data-focus-key="${r.rule.id}:action"]`)?.focus({ preventScroll: true })
  }

  /** @private */
  _preset (key) {
    this.firewall.setRules(PRESETS[key].rules)
  }

  /** ←/→ change a dropdown in place; F sends a wave. @private */
  _onConsoleKey (e, bindings) {
    const t = e.target
    if (t.tagName === 'SELECT' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) {
      e.preventDefault()
      const next = t.selectedIndex + (e.code === 'ArrowRight' ? 1 : -1)
      if (next >= 0 && next < t.options.length) {
        t.selectedIndex = next
        t.dispatchEvent(new Event('change'))
      }
    } else if ((bindings.execute ?? []).includes(e.code) && t.tagName !== 'SELECT') {
      e.preventDefault()
      e.stopPropagation()
      this.runAction()
    }
  }
}

function rowHead () {
  const head = el('div', 'fw-row fw-row--head')
  head.setAttribute('role', 'row')
  for (const [h, cls] of [['#', ''], ['Action', ''], ['Protocol', 'fw-col-adv'], ['Port', ''], ['Source', ''], ['Hits', 'fw-col-adv'], ['', ''], ['', ''], ['', '']]) head.append(el('span', cls, h))
  return head
}

function scoreItem (label, value, kind) {
  const item = el('div', `fw-score__item${kind ? ' is-' + kind : ''}`)
  const top = el('div', 'fw-score__top')
  top.append(el('span', 'fw-score__value', value))
  if (kind) top.append(statusBadge(kind === 'good' ? 'success' : 'danger', kind === 'good' ? 'Good' : 'Needs work'))
  item.append(top, el('span', 'fw-score__label', label))
  return item
}
