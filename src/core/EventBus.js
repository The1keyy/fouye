/**
 * Minimal publish/subscribe hub. Systems announce what happened (`emit`) without knowing who
 * listens, which keeps modules decoupled (e.g. AudioManager reacts to 'packet:blocked'
 * without the firewall knowing audio exists).
 *
 * Guarantees:
 * - handlers run synchronously in subscription order
 * - subscribing or unsubscribing during an emit doesn't affect that emit
 * - a handler that throws is reported and doesn't stop the other handlers
 *
 * Event names use `domain:action` (e.g. 'renderer:resize'). The catalog is in ARCHITECTURE.md §4.3.
 */
export class EventBus {
  /**
   * @param {object} [opts]
   * @param {(error: unknown, event: string) => void} [opts.onError] receives handler exceptions
   */
  constructor ({ onError = defaultOnError } = {}) {
    /** @type {Map<string, Function[]>} */
    this._handlers = new Map()
    this._onError = onError
  }

  /**
   * Subscribes to an event.
   * @param {string} event
   * @param {(payload: any) => void} handler
   * @returns {() => void} unsubscribe function
   */
  on (event, handler) {
    if (typeof handler !== 'function') throw new TypeError(`EventBus.on('${event}'): handler must be a function`)
    const list = this._handlers.get(event) ?? []
    // Replace the array instead of pushing, so an emit in progress keeps iterating its snapshot.
    this._handlers.set(event, [...list, handler])
    return () => this.off(event, handler)
  }

  /**
   * Subscribes for a single emission.
   * @param {string} event
   * @param {(payload: any) => void} handler
   * @returns {() => void} unsubscribe function (if it hasn't fired yet)
   */
  once (event, handler) {
    const wrapper = (payload) => {
      this.off(event, wrapper)
      handler(payload)
    }
    return this.on(event, wrapper)
  }

  /**
   * Removes a handler. Unknown handlers are ignored.
   * @param {string} event
   * @param {Function} handler
   */
  off (event, handler) {
    const list = this._handlers.get(event)
    if (!list) return
    const next = list.filter((h) => h !== handler)
    if (next.length) this._handlers.set(event, next)
    else this._handlers.delete(event)
  }

  /**
   * Calls every handler of `event` with `payload`.
   * @param {string} event
   * @param {any} [payload]
   */
  emit (event, payload) {
    const list = this._handlers.get(event)
    if (!list) return
    for (const handler of list) {
      try {
        handler(payload)
      } catch (error) {
        this._onError(error, event)
      }
    }
  }

  /** Number of handlers for an event (useful in tests and leak checks). */
  listenerCount (event) {
    return this._handlers.get(event)?.length ?? 0
  }

  /** Removes every handler of every event. */
  clear () {
    this._handlers.clear()
  }
}

function defaultOnError (error, event) {
  console.error(`[EventBus] handler for '${event}' threw:`, error)
}
