import { NAV_ASSIST, QUALITY_PRESETS, SETTINGS_SCHEMA } from '../../core/Settings.js'
import { el, Panel } from './Panel.js'

/**
 * Settings panel built from SETTINGS_SCHEMA. Every change is applied and saved immediately
 * (no "Apply" button). Keyboard: ↑/↓ move between controls, ←/→ adjust sliders, Space toggles
 * checkboxes, Enter/Space opens a list (graphics quality, navigation help).
 * @param {import('../UIManager.js').UIManager} ui
 * @param {import('../../core/Settings.js').Settings} settings
 */
export function createSettingsPanel (ui, settings) {
  const panel = new Panel({ id: 'settings', title: 'Settings', subtitle: 'Changes apply instantly and are saved on this device.' })
  const rows = {}

  const addRow = (key, control, format) => {
    const row = el('label', 'setting')
    const label = el('span', 'setting__label', SETTINGS_SCHEMA[key].label)
    const value = el('span', 'setting__value')
    row.append(label, value, control)
    control.dataset.nav = ''
    panel.body.append(row)
    rows[key] = { control, value, format }
  }

  const checkbox = (key) => {
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.addEventListener('change', () => settings.set(key, input.checked))
    addRow(key, input, (v) => (v ? 'On' : 'Off'))
  }
  const slider = (key, format) => {
    const s = SETTINGS_SCHEMA[key]
    const input = document.createElement('input')
    input.type = 'range'
    Object.assign(input, { min: s.min, max: s.max, step: s.step })
    input.addEventListener('input', () => settings.set(key, Number(input.value)))
    addRow(key, input, format)
  }

  checkbox('mouseLook')
  slider('mouseSensitivity', (v) => `${(v / SETTINGS_SCHEMA.mouseSensitivity.default).toFixed(2)}×`)
  checkbox('invertY')
  slider('cameraTurnSpeed', (v) => `${Math.round((v * 180) / Math.PI)}°/s`)

  const select = (key, options, format) => {
    const input = document.createElement('select')
    for (const [value, o] of Object.entries(options)) {
      const option = document.createElement('option')
      option.value = value
      option.textContent = o.label
      input.append(option)
    }
    input.addEventListener('change', () => settings.set(key, input.value))
    addRow(key, input, format)
  }
  select('quality', QUALITY_PRESETS, (v) => (v === 'low' ? 'Fastest' : v === 'medium' ? 'Balanced' : 'Best'))
  // Navigation help (Phase 11C): the value line says what the chosen level shows.
  select('navAssist', NAV_ASSIST, (v) => NAV_ASSIST[v].summary)

  panel.addButton('Reset to defaults', () => { settings.reset(); refresh() }, { parent: panel.footer })
  panel.addButton('Back', () => ui.close(panel), { hint: 'Esc', parent: panel.footer })

  const refresh = () => {
    for (const [key, row] of Object.entries(rows)) {
      const v = settings.get(key)
      if (row.control.type === 'checkbox') row.control.checked = v
      else row.control.value = v
      row.value.textContent = row.format(v)
    }
  }
  refresh()
  panel._offChange = settings.events?.on('settings:changed', refresh)
  const dispose = panel.dispose.bind(panel)
  panel.dispose = () => { panel._offChange?.(); dispose() }
  return panel
}
