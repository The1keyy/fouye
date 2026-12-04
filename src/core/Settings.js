/**
 * Player settings: defaults, validation, persistence, change events. Pure logic (no DOM, no three);
 * `applySettings()` in GameFlow pushes the values into the running systems.
 */

/** Graphics quality presets (performance ↔ visual quality). */
export const QUALITY_PRESETS = {
  low: { label: 'Low', maxPixelRatio: 1, bloom: false, shadowMapSize: 1024, shadowRadius: 1.5, dustCount: 250 },
  medium: { label: 'Medium', maxPixelRatio: 1.5, bloom: true, shadowMapSize: 2048, shadowRadius: 2.5, dustCount: 450 },
  high: { label: 'High', maxPixelRatio: 2, bloom: true, shadowMapSize: 2048, shadowRadius: 3, dustCount: 700 }
}

/** Interface text sizes (Phase 11F.5): scales every rem-based UI text; the 3D world is unaffected. */
export const TEXT_SIZES = {
  100: { label: '100 %', summary: 'Default' },
  125: { label: '125 %', summary: 'Larger' },
  150: { label: '150 %', summary: 'Largest' }
}

/** Status colour palettes (Phase 11F.5): status is always also shown with a shape and a word. */
export const COLOR_VISION = {
  standard: { label: 'Standard', summary: 'Green = allowed, red = blocked' },
  safe: { label: 'Colour-vision safe', summary: 'Blue = allowed, orange = blocked' }
}

/** Setting definitions: default, type and range (used for validation and to build the UI). */
export const SETTINGS_SCHEMA = {
  mouseLook: { type: 'boolean', default: true, label: 'Mouse look (optional)' },
  mouseSensitivity: { type: 'number', default: 0.0022, min: 0.0008, max: 0.005, step: 0.0001, label: 'Mouse sensitivity' },
  invertY: { type: 'boolean', default: false, label: 'Invert mouse Y' },
  cameraTurnSpeed: { type: 'number', default: 2.2, min: 1, max: 4.2, step: 0.1, label: 'Keyboard camera speed (Q / R, T / G)' },
  cameraView: { type: 'enum', default: 'standard', options: ['close', 'standard', 'wide'], label: 'Camera view' }, // Phase 11D
  cameraDistance: { type: 'number', default: 5.5, min: 2.2, max: 16, step: 0.1, label: 'Camera distance (C returns here)' }, // Phase 11D
  reduceCameraMotion: { type: 'boolean', default: false, label: 'Reduce camera motion' }, // Phase 11D (also on with the OS setting)
  quality: { type: 'enum', default: 'high', options: Object.keys(QUALITY_PRESETS), label: 'Graphics quality' },
  navAssist: { type: 'enum', default: 'full', options: ['full', 'minimal', 'off'], label: 'Navigation help' }, // Phase 11C
  showMinimap: { type: 'boolean', default: true, label: 'Show minimap' }, // Phase 11F
  tutorialHints: { type: 'boolean', default: true, label: 'Tutorial hints when stuck' }, // Phase 11F
  // Accessibility + comfort (Phase 11F.5)
  textSize: { type: 'enum', default: '100', options: Object.keys(TEXT_SIZES), label: 'Text size' },
  highContrast: { type: 'boolean', default: false, label: 'High-contrast interface' },
  colorVision: { type: 'enum', default: 'standard', options: Object.keys(COLOR_VISION), label: 'Status colours' },
  hudOpacity: { type: 'number', default: 1, min: 0.5, max: 1, step: 0.05, label: 'HUD panel opacity' },
  showHelpStrip: { type: 'boolean', default: true, label: 'Show key help (bottom right)' },
  // Audio (Phase 12): slider 0–1, heard as a perceptual (squared) gain; mute keeps the slider values.
  masterVolume: { type: 'number', default: 0.8, min: 0, max: 1, step: 0.05, label: 'Master volume' },
  musicVolume: { type: 'number', default: 0.6, min: 0, max: 1, step: 0.05, label: 'Music' },
  ambienceVolume: { type: 'number', default: 0.7, min: 0, max: 1, step: 0.05, label: 'Ambience' },
  sfxVolume: { type: 'number', default: 0.8, min: 0, max: 1, step: 0.05, label: 'Sound effects' },
  muted: { type: 'boolean', default: false, label: 'Mute all sound' }
}

/** Settings restored by "Reset audio" (Phase 12). */
export const AUDIO_KEYS = ['masterVolume', 'musicVolume', 'ambienceVolume', 'sfxVolume', 'muted']

/** Camera views (Phase 11D; distances and angles in config.thirdPerson.presets). */
export const CAMERA_VIEWS = {
  close: { label: 'Close', summary: 'Detailed character view' },
  standard: { label: 'Standard', summary: 'Normal third-person view' },
  wide: { label: 'Wide', summary: 'More of the surroundings' }
}

/** Navigation help levels (Phase 11C): what each one shows. */
export const NAV_ASSIST = {
  full: { label: 'Full', summary: 'Floor arrows, marker with distance, next-step guidance' },
  minimal: { label: 'Minimal', summary: 'Destination marker and beacon only' },
  off: { label: 'Off', summary: 'Explore with the signs only' }
}

export class Settings {
  /**
   * @param {object} opts
   * @param {import('../utils/storage.js').Storage} opts.storage
   * @param {import('./EventBus.js').EventBus} [opts.events] emits 'settings:changed' { key, value, settings }
   */
  constructor ({ storage, events = null }) {
    this.storage = storage
    this.events = events
    this.values = defaults()
    const saved = storage.read().settings ?? {}
    for (const [key, value] of Object.entries(saved)) {
      if (key in SETTINGS_SCHEMA) this.values[key] = validate(key, value)
    }
  }

  get (key) {
    return this.values[key]
  }

  /**
   * Validates (clamps / falls back), stores, persists and announces a change.
   * @returns {any} the value actually stored
   */
  set (key, value) {
    if (!(key in SETTINGS_SCHEMA)) throw new Error(`Settings: unknown setting '${key}'`)
    const v = validate(key, value)
    this.values[key] = v
    this.storage.write('settings', this.values)
    this.events?.emit('settings:changed', { key, value: v, settings: this.values })
    return v
  }

  /** Restores every default (persisted). */
  reset () {
    this.values = defaults()
    this.storage.write('settings', this.values)
    this.events?.emit('settings:changed', { key: '*', value: null, settings: this.values })
  }

  /**
   * Restores the defaults of some settings only (e.g. "Reset camera settings"), persisted, one change event.
   * @param {string[]} keys
   */
  resetKeys (keys) {
    for (const k of keys) if (k in SETTINGS_SCHEMA) this.values[k] = SETTINGS_SCHEMA[k].default
    this.storage.write('settings', this.values)
    this.events?.emit('settings:changed', { key: '*', value: null, settings: this.values })
  }

  /** The active quality preset. */
  get preset () {
    return QUALITY_PRESETS[this.values.quality]
  }
}

function defaults () {
  return Object.fromEntries(Object.entries(SETTINGS_SCHEMA).map(([k, s]) => [k, s.default]))
}

/** Coerces a raw value to the setting's type and range; invalid input falls back to the default. */
export function validate (key, value) {
  const s = SETTINGS_SCHEMA[key]
  switch (s.type) {
    case 'boolean': return typeof value === 'boolean' ? value : s.default
    case 'number': {
      const n = Number(value)
      return Number.isFinite(n) ? Math.min(s.max, Math.max(s.min, n)) : s.default
    }
    case 'enum': return s.options.includes(value) ? value : s.default
    default: return s.default
  }
}
