import { ZONE_NAMES } from '../content/zones.js'
import { TerminalPanel } from '../ui/panels/TerminalPanel.js'

/**
 * Makes info terminals readable: on `interact:use` for a terminal it marks the concept discovered
 * (Progress persists it and emits 'terminal:discovered' for the HUD counter) and opens the Info
 * Terminal panel. Terminals already read show "Read again" as their prompt.
 * No per-frame work: it only reacts to events.
 */
export class TerminalReader {
  /**
   * @param {object} opts
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {import('../ui/UIManager.js').UIManager} opts.ui
   * @param {import('../core/Progress.js').Progress} opts.progress
   * @param {Record<string, object>} opts.content terminal content by id (content/terminals.js)
   * @param {import('./InteractionSystem.js').InteractionSystem} opts.interaction
   * @param {Record<string, string[]>} opts.bindings
   */
  constructor ({ events, ui, progress, content, interaction, bindings }) {
    this.progress = progress
    this.content = content
    this.interaction = interaction
    this.panel = new TerminalPanel({ ui, bindings })
    this._refreshLabels()
    this._offs = [
      events.on('interact:use', ({ kind, target }) => { if (kind === 'terminal') this.read(target) }),
      events.on('terminal:discovered', () => this._refreshLabels())
    ]
  }

  /** @param {import('./Interactable.js').Interactable} target */
  read (target) {
    const entry = this.content[target.id]
    if (!entry) return
    const isNew = this.progress.discover(target.id)
    this.panel.open(entry, {
      zone: target.zone,
      zoneName: ZONE_NAMES[target.zone] ?? target.zone,
      isNew,
      count: this.progress.count,
      total: this.progress.total
    })
  }

  dispose () {
    this._offs.forEach((off) => off())
    this.panel.dispose()
  }

  /** @private */
  _refreshLabels () {
    for (const it of this.interaction.interactables) {
      if (it.kind === 'terminal') it.setInteractLabel(this.progress.isDiscovered(it.id) ? 'Read again' : 'Read terminal')
    }
  }
}
