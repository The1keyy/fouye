/**
 * The player's learning progress: which info terminals have been read (and so which glossary terms
 * are unlocked), small milestones, and the best result of each challenge level (Phase 10).
 *
 * Persisted in the save (`utils/storage.js`, key fouye:v1) under `progress`. Pure logic: storage and
 * the event bus are injected, so it runs in Node tests. Saved ids are validated against the current
 * content, so a renamed or removed terminal can't inflate the counter.
 */
export class Progress {
  /**
   * @param {object} opts
   * @param {import('../utils/storage.js').Storage} opts.storage
   * @param {Record<string, { title: string, terms: { term: string, definition: string }[] }>} opts.terminals content by id
   * @param {import('./EventBus.js').EventBus} [opts.events] emits 'terminal:discovered' { id, count, total }
   */
  constructor ({ storage, terminals, events = null }) {
    this.storage = storage
    this.terminals = terminals
    this.events = events
    const saved = storage.read().progress ?? {}
    const ids = Array.isArray(saved.discoveredTerminals) ? saved.discoveredTerminals : []
    /** @type {Set<string>} */
    this.discovered = new Set(ids.filter((id) => typeof id === 'string' && id in terminals))
    /** Small persisted milestones, e.g. completed Free Roam first steps. @type {Set<string>} */
    this.flags = new Set((Array.isArray(saved.flags) ? saved.flags : []).filter((f) => typeof f === 'string'))
    /** Challenge results by level number: { stars 0–3, completed }. Validated on load. */
    this.levels = {}
    for (const [n, r] of Object.entries(saved.levels ?? {})) {
      if (!/^[1-9]$/.test(n) || !r || typeof r !== 'object') continue
      this.levels[n] = { stars: Math.max(0, Math.min(3, Math.floor(Number(r.stars) || 0))), completed: r.completed === true }
    }
  }

  /** Best saved result of a challenge level, or null if never completed or played. */
  levelResult (n) {
    return this.levels[n] ?? null
  }

  /** Level 1 is always open; every other level opens when the one before it was completed. */
  isLevelUnlocked (n) {
    return n <= 1 || this.levels[n - 1]?.completed === true
  }

  /**
   * Saves a level's best result (more stars win; a completion is never undone).
   * @param {number} n
   * @param {{ stars: number, completed: boolean }} best
   */
  recordLevel (n, best) {
    this.levels[n] = { stars: best.stars, completed: best.completed }
    this._save()
    this.events?.emit('challenge:saved', { level: n, ...this.levels[n] })
  }

  get count () {
    return this.discovered.size
  }

  get total () {
    return Object.keys(this.terminals).length
  }

  /** @param {string} id */
  isDiscovered (id) {
    return this.discovered.has(id)
  }

  /**
   * Marks a terminal as read. Only the first read counts, persists and emits.
   * @param {string} id
   * @returns {boolean} true if this was a new discovery
   */
  discover (id) {
    if (!(id in this.terminals) || this.discovered.has(id)) return false
    this.discovered.add(id)
    this._save()
    this.events?.emit('terminal:discovered', { id, count: this.count, total: this.total })
    return true
  }

  /**
   * Glossary terms from every discovered terminal, alphabetical.
   * @returns {{ term: string, definition: string, source: string }[]}
   */
  unlockedTerms () {
    const list = []
    for (const id of this.discovered) {
      for (const t of this.terminals[id].terms ?? []) list.push({ ...t, source: this.terminals[id].title })
    }
    return list.sort((a, b) => a.term.localeCompare(b.term))
  }

  /** @param {string} flag */
  hasFlag (flag) {
    return this.flags.has(flag)
  }

  /** Records a milestone (persisted). @returns {boolean} true if it was new */
  setFlag (flag) {
    if (this.flags.has(flag)) return false
    this.flags.add(flag)
    this._save()
    return true
  }

  /** Forgets all discoveries and milestones (debug / a future "reset progress" setting). */
  reset () {
    this.discovered.clear()
    this.flags.clear()
    this.levels = {}
    this._save()
    this.events?.emit('terminal:discovered', { id: null, count: 0, total: this.total })
  }

  /** @private */
  _save () {
    this.storage.write('progress', { ...(this.storage.read().progress ?? {}), discoveredTerminals: [...this.discovered], flags: [...this.flags], levels: this.levels })
  }
}
