/**
 * Small, failure-proof wrapper around localStorage for FOUYE's save data.
 *
 * Everything lives under one versioned key: `{ version, settings, progress }`. Reads never throw:
 * storage can be unavailable (privacy modes, disabled cookies), quota-limited, or hold corrupted or
 * future-version data. In those cases the game just starts with defaults.
 */
export const SAVE_KEY = 'fouye:v1'
export const SAVE_VERSION = 1

export class Storage {
  /**
   * @param {object} [opts]
   * @param {{ getItem(k: string): string|null, setItem(k: string, v: string): void, removeItem(k: string): void }|null} [opts.backend]
   *   defaults to window.localStorage (or null where unavailable)
   * @param {string} [opts.key]
   */
  constructor ({ backend = safeLocalStorage(), key = SAVE_KEY } = {}) {
    this.backend = backend
    this.key = key
  }

  /** @returns {{ version: number, settings?: object, progress?: object }} never throws; {} when nothing usable */
  read () {
    if (!this.backend) return {}
    try {
      const raw = this.backend.getItem(this.key)
      if (!raw) return {}
      const data = JSON.parse(raw)
      if (!data || typeof data !== 'object' || data.version !== SAVE_VERSION) return {} // unknown format: start fresh
      return data
    } catch {
      return {}
    }
  }

  /**
   * Merges `section` into the stored data (e.g. write('settings', {...})).
   * @returns {boolean} false if the data could not be stored
   */
  write (section, value) {
    if (!this.backend) return false
    try {
      const data = { ...this.read(), version: SAVE_VERSION, [section]: value }
      this.backend.setItem(this.key, JSON.stringify(data))
      return true
    } catch {
      return false
    }
  }

  clear () {
    try { this.backend?.removeItem(this.key) } catch {}
  }
}

function safeLocalStorage () {
  try {
    const ls = globalThis.localStorage
    const probe = '__fouye_probe__'
    ls.setItem(probe, '1')
    ls.removeItem(probe)
    return ls
  } catch {
    return null
  }
}
