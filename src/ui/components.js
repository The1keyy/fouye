import { keyLabel } from '../content/controls.js'
import { el } from './panels/Panel.js'

/**
 * Shared UI components (Phase 11B, DESIGN_SYSTEM §4). Every screen builds these the same way, so a key
 * hint, a status, a button or a removable tag looks and behaves identically everywhere.
 * Plain DOM factories (no framework); styles in styles/components.css.
 */

/** Semantic status → shape + default word. Color comes from CSS; meaning never relies on color alone. */
export const STATUS = {
  success: { icon: '✓', word: 'OK' },
  warning: { icon: '▲', word: 'Warning' },
  danger: { icon: '✕', word: 'Problem' },
  neutral: { icon: '○', word: 'Off' },
  info: { icon: '◆', word: 'Info' }
}

/** Maps every system's vocabulary onto the five semantic statuses (one vocabulary, DESIGN_SYSTEM §2.1). */
export const STATUS_OF = {
  serving: 'success', online: 'success', allowed: 'success', granted: 'success', good: 'success', safe: 'success',
  idle: 'warning', overloaded: 'warning', overPrivileged: 'warning', warn: 'warning',
  failed: 'danger', denied: 'danger', blocked: 'danger', attack: 'danger', bad: 'danger',
  offline: 'neutral', off: 'neutral',
  traffic: 'info', info: 'info'
}

/** One key cap, e.g. keyCap('E'). The ONLY key-hint style (DESIGN_SYSTEM §4, KeyCap). */
export function keyCap (label) {
  const k = el('kbd', 'fy-key', label)
  return k
}

/** Key caps for every key bound to an action (live bindings, so rebinding updates every hint). */
export function keyCapsFor (bindings, action) {
  return [...new Set((bindings[action] ?? []).map(keyLabel))].map(keyCap)
}

/**
 * Status badge: shape + word (+ color via CSS).
 * @param {string} status any key of STATUS or STATUS_OF
 * @param {string} [label] the word to show (defaults to the status's word)
 */
export function statusBadge (status, label) {
  const kind = STATUS[status] ? status : (STATUS_OF[status] ?? 'neutral')
  const b = el('span', `fy-badge fy-badge--${kind}`)
  b.dataset.status = kind
  b.append(el('span', 'fy-badge__icon', STATUS[kind].icon), el('span', 'fy-badge__label', label ?? STATUS[kind].word))
  b.firstChild.setAttribute('aria-hidden', 'true')
  return b
}

/** Updates an existing badge in place (no DOM churn in live views). */
export function setBadge (badge, status, label) {
  const kind = STATUS[status] ? status : (STATUS_OF[status] ?? 'neutral')
  badge.className = `fy-badge fy-badge--${kind}`
  badge.dataset.status = kind
  badge.firstChild.textContent = STATUS[kind].icon
  badge.lastChild.textContent = label ?? STATUS[kind].word
  return badge
}

/**
 * A button. Variants: primary / secondary / ghost / danger; sizes: md (40 px) / sm (32 px).
 * Marked `data-nav` so panel arrow-key navigation includes it.
 * @param {string} label
 * @param {() => void} onClick
 * @param {{ variant?: string, size?: string, keys?: string[], focusKey?: string, ariaLabel?: string, title?: string }} [opts]
 */
export function button (label, onClick, { variant = 'secondary', size = 'md', keys = [], focusKey, ariaLabel, title } = {}) {
  const b = el('button', `fy-btn fy-btn--${variant} fy-btn--${size}`)
  b.type = 'button'
  b.dataset.nav = ''
  if (focusKey) b.dataset.focusKey = focusKey
  if (ariaLabel) b.setAttribute('aria-label', ariaLabel)
  if (title) b.title = title
  b.append(el('span', 'fy-btn__label', label))
  if (keys.length) {
    const k = el('span', 'fy-btn__keys')
    for (const key of keys) k.append(keyCap(key))
    b.append(k)
  }
  b.addEventListener('click', () => onClick())
  return b
}

/** Square icon button (32 × 32 px), always labelled for assistive tech and tooltips. */
export function iconButton (icon, label, onClick, { focusKey, disabled = false, variant = 'secondary' } = {}) {
  const b = el('button', `fy-icon-btn fy-icon-btn--${variant}`, icon)
  b.type = 'button'
  b.dataset.nav = ''
  if (focusKey) b.dataset.focusKey = focusKey
  b.disabled = disabled
  b.setAttribute('aria-label', label)
  b.title = label
  b.addEventListener('click', () => onClick())
  return b
}

/**
 * Removable tag (policy chips). The ✕ target is 24 × 24 px minimum (Fitts's law, WCAG 2.5.8).
 * @param {string} label
 * @param {{ tone?: 'default'|'warning'|'danger', onRemove?: () => void, removeLabel?: string, focusKey?: string, title?: string }} [opts]
 */
export function chip (label, { tone = 'default', onRemove = null, removeLabel = `Remove ${label}`, focusKey, title } = {}) {
  const c = el('span', `fy-chip fy-chip--${tone}`)
  if (title) c.title = title
  c.append(el('span', 'fy-chip__label', label))
  if (onRemove) {
    const x = iconButton('✕', removeLabel, onRemove, { focusKey, variant: 'ghost' })
    x.className = 'fy-chip__remove'
    c.append(x)
  }
  return c
}

/** Section label (12 px uppercase caption). */
export function caption (text) {
  return el('h2', 'fy-caption', text)
}
