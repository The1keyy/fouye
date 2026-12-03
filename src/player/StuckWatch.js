const MOVE = ['moveForward', 'moveBack', 'moveLeft', 'moveRight']

/**
 * Notices when the player is trying to move but can't (wedged between props, on a ledge…), and offers the way
 * out instead of leaving them to guess (Phase 11D, error recovery): emits 'player:stuck' once, then waits
 * `stuckHintCooldown` seconds before it may offer again. Pure logic (no DOM): unit tested.
 */
export class StuckWatch {
  /**
   * @param {object} opts
   * @param {{ isActionDown: (a: string) => boolean }} opts.input
   * @param {{ position: { x: number, z: number } }} opts.player the PlayerController
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {{ stuckTime: number, stuckDistance: number, stuckHintCooldown: number }} opts.config
   */
  constructor ({ input, player, events, config }) {
    this.input = input
    this.player = player
    this.events = events
    this.config = config
    this._t = 0
    this._cooldown = 0
    this._from = { x: 0, z: 0 }
  }

  /** @param {number} dt */
  update (dt) {
    this._cooldown = Math.max(0, this._cooldown - dt)
    const p = this.player.position
    if (!MOVE.some((a) => this.input.isActionDown(a))) { this._t = 0; return }
    if (this._t === 0) { this._from.x = p.x; this._from.z = p.z }
    this._t += dt
    if (Math.hypot(p.x - this._from.x, p.z - this._from.z) >= this.config.stuckDistance) { this._t = 0; return }
    if (this._t >= this.config.stuckTime && this._cooldown === 0) {
      this._cooldown = this.config.stuckHintCooldown
      this._t = 0
      this.events.emit('player:stuck', { x: p.x, z: p.z })
    }
  }
}
