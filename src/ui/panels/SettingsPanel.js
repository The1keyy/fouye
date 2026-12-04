import { AUDIO_KEYS, CAMERA_VIEWS, COLOR_VISION, NAV_ASSIST, QUALITY_PRESETS, SETTINGS_SCHEMA, TEXT_SIZES } from '../../core/Settings.js'
import { AUDIO_SETTINGS_TEXT } from '../../content/audio.js'
import { promptFor } from '../../content/controls.js'
import { el, Panel } from './Panel.js'

/** Settings restored by "Reset camera settings" (the camera section + mouse camera). */
const CAMERA_KEYS = ['cameraView', 'cameraDistance', 'cameraTurnSpeed', 'reduceCameraMotion', 'mouseLook', 'mouseSensitivity', 'invertY']

/**
 * Settings panel built from SETTINGS_SCHEMA. Every change is applied and saved immediately
 * (no "Apply" button). Keyboard: ↑/↓ move between controls, ←/→ adjust sliders, Space toggles
 * checkboxes, Enter/Space opens a list (graphics quality, navigation help).
 * @param {import('../UIManager.js').UIManager} ui
 * @param {import('../../core/Settings.js').Settings} settings
 * @param {{ bindings?: Record<string, string[]> }} [opts] key bindings (the mute key shown in the Audio note)
 */
export function createSettingsPanel (ui, settings, { bindings = {} } = {}) {
  const panel = new Panel({ id: 'settings', title: 'Settings', subtitle: 'Changes apply instantly and are saved on this device.', variant: 'settings' })
  const rows = {}
  // Groups (Gestalt: proximity) in four columns (Audio added in Phase 12) so every setting fits on screen without scrolling.
  const columns = [0, 1, 2, 3].map(() => el('div', 'settings-column'))
  panel.body.append(...columns)
  let group = null
  const section = (title, column) => {
    group = el('section', 'settings-group')
    group.append(el('h2', 'fy-caption settings-section', title))
    columns[column].append(group)
  }

  const addRow = (key, control, format) => {
    const row = el('label', 'setting')
    const label = el('span', 'setting__label', SETTINGS_SCHEMA[key].label)
    const value = el('span', 'setting__value')
    row.append(label, value, control)
    control.dataset.nav = ''
    group.append(row)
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
  section('Camera', 0)
  select('cameraView', CAMERA_VIEWS, (v) => CAMERA_VIEWS[v].summary)
  slider('cameraDistance', (v) => `${v.toFixed(1)} m`)
  slider('cameraTurnSpeed', (v) => `${Math.round((v * 180) / Math.PI)}°/s`)
  checkbox('reduceCameraMotion')
  section('Graphics', 0)
  select('quality', QUALITY_PRESETS, (v) => (v === 'low' ? 'Fastest' : v === 'medium' ? 'Balanced' : 'Best'))
  section('Navigation', 1)
  // Navigation help (Phase 11C): the value line says what the chosen level shows.
  select('navAssist', NAV_ASSIST, (v) => NAV_ASSIST[v].summary)
  checkbox('showMinimap') // Phase 11F
  checkbox('tutorialHints')
  section('Mouse (optional)', 1)
  checkbox('mouseLook')
  slider('mouseSensitivity', (v) => `${(v / SETTINGS_SCHEMA.mouseSensitivity.default).toFixed(2)}×`)
  checkbox('invertY')
  // Accessibility + comfort (Phase 11F.5). Status is never colour alone; these make it easier still.
  section('Accessibility', 2)
  select('textSize', TEXT_SIZES, (v) => TEXT_SIZES[v].summary)
  checkbox('highContrast')
  select('colorVision', COLOR_VISION, (v) => COLOR_VISION[v].summary)
  slider('hudOpacity', (v) => `${Math.round(v * 100)} %`)
  checkbox('showHelpStrip')
  // Audio (Phase 12): four volumes in %, mute. Sound is never the only way information is given.
  section(AUDIO_SETTINGS_TEXT.heading, 3)
  const pct = (v) => `${Math.round(v * 100)} %`
  slider('masterVolume', pct)
  slider('musicVolume', pct)
  slider('ambienceVolume', pct)
  slider('sfxVolume', pct)
  checkbox('muted')
  rows.muted.format = (v) => (v ? 'Muted' : 'Sound on')
  group.append(el('p', 'settings-note', `${promptFor(bindings, 'mute', 'mutes or unmutes during play.')} ${AUDIO_SETTINGS_TEXT.note}`))

  panel.addButton('Reset camera settings', () => { settings.resetKeys(CAMERA_KEYS); refresh() }, { parent: panel.footer })
  panel.addButton(AUDIO_SETTINGS_TEXT.reset, () => { settings.resetKeys(AUDIO_KEYS); refresh() }, { parent: panel.footer })
  panel.addButton('Reset all settings', () => { settings.reset(); refresh() }, { parent: panel.footer })
  panel.addButton('Back', () => ui.close(panel), { hint: 'Esc', parent: panel.footer })

  const refresh = () => {
    for (const [key, row] of Object.entries(rows)) {
      const v = settings.get(key)
      if (row.control.type === 'checkbox') row.control.checked = v
      else row.control.value = v
      row.value.textContent = row.format(v)
      if (row.control.type === 'range') row.control.setAttribute('aria-valuetext', row.format(v)) // e.g. "80 %", not "0.8"
    }
  }
  refresh()
  panel._offChange = settings.events?.on('settings:changed', refresh)
  const dispose = panel.dispose.bind(panel)
  panel.dispose = () => { panel._offChange?.(); dispose() }
  return panel
}
