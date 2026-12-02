/**
 * Generic finite state machine (no DOM, no three.js; unit tested).
 *
 * Each state may define `enter(from, data)`, `exit(to)` and `update(dt, elapsed)`. Transitions are
 * whitelisted: `transitions[from]` lists the states reachable from `from`. A transition always runs
 * `exit` of the old state BEFORE `enter` of the new one, and `current` already names the new state
 * during `enter`, so an enter handler can safely trigger a follow-up transition.
 *
 * Example: BOOT → MENU ⇄ FREE_ROAM ⇄ PAUSED → MENU (ARCHITECTURE.md §4.2).
 */
export class StateMachine {
  /**
   * @param {object} opts
   * @param {Record<string, { enter?: Function, exit?: Function, update?: Function }>} opts.states
   * @param {Record<string, string[]>} opts.transitions allowed targets per state
   * @param {string} opts.initial
   * @param {(event: { from: string|null, to: string, data: any }) => void} [opts.onChange]
   */
  constructor ({ states, transitions, initial, onChange = null }) {
    if (!states[initial]) throw new Error(`StateMachine: unknown initial state '${initial}'`)
    for (const [from, targets] of Object.entries(transitions)) {
      if (!states[from]) throw new Error(`StateMachine: transitions from unknown state '${from}'`)
      for (const to of targets) if (!states[to]) throw new Error(`StateMachine: transition to unknown state '${to}'`)
    }
    this.states = states
    this.transitions = transitions
    this.onChange = onChange
    this.current = null
    this.previous = null
    this._changing = false
    this._enter(initial, null, undefined)
  }

  /** True if `to` is reachable from the current state. */
  can (to) {
    return (this.transitions[this.current] ?? []).includes(to)
  }

  /** True if the current state is one of the given names. */
  is (...names) {
    return names.includes(this.current)
  }

  /**
   * Moves to state `to`. Throws on a transition that isn't allowed (bugs should be loud).
   * @param {string} to
   * @param {any} [data] passed to the new state's enter()
   */
  transition (to, data) {
    if (!this.can(to)) throw new Error(`StateMachine: transition ${this.current} → ${to} is not allowed`)
    if (this._changing) throw new Error(`StateMachine: transition to ${to} requested during exit of ${this.current}`)
    const from = this.current
    this._changing = true
    this.states[from].exit?.(to)
    this._changing = false
    this.previous = from
    this._enter(to, from, data)
  }

  /** Updates the current state. */
  update (dt, elapsed) {
    this.states[this.current].update?.(dt, elapsed)
  }

  /** @private */
  _enter (to, from, data) {
    this.current = to
    this.onChange?.({ from, to, data })
    this.states[to].enter?.(from, data)
  }
}
