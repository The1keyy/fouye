import { SOUND_STATUS } from '../content/audio.js'
import { keyLabel } from '../content/controls.js'
import { iconSvg } from './icons.js'
import { el } from './panels/Panel.js'

/**
 * Visible mute state (Phase 12.5): while sound is muted, the HUD status card shows "Sound off · M" with a
 * crossed-speaker pictogram, so a player who muted (or forgot) always sees why the game is silent. Hidden while
 * sound is on (the default HUD stays as it was). Follows the `muted` setting from any source (M, Settings, reset).
 */
export class SoundStatus {
  /**
   * @param {object} opts
   * @param {import('./HUD.js').HUD} opts.hud
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {import('../core/Settings.js').Settings} opts.settings
   * @param {Record<string, string[]>} opts.bindings
   */
  constructor ({ hud, events, settings, bindings }) {
    this.settings = settings
    this.row = el('div', 'hud-sound')
    const key = (bindings.mute ?? []).map(keyLabel).join('/')
    this.row.append(iconSvg('soundOff', 'fy-icon hud-sound__icon'), el('strong', 'hud-sound__label', SOUND_STATUS.muted), el('kbd', 'hud-sound__key', key || SOUND_STATUS.hint))
    hud.statusCard.append(this.row)
    this._off = events.on('settings:changed', ({ key }) => { if (key === 'muted' || key === '*') this.sync() })
    this.sync()
  }

  /** Shows the row only while muted. */
  sync () {
    this.row.hidden = !this.settings.get('muted')
  }

  dispose () {
    this._off()
    this.row.remove()
  }
}
