/**
 * Non-overlapping placement for screen-space labels (network view, name tags). Pure; unit tested.
 *
 * Greedy, by priority (nearer = more important): each label is placed at its anchor; if it overlaps a label
 * already placed, it is nudged upward (stacked) up to `maxShifts` times; if it still overlaps, it is hidden.
 * Gestalt proximity: a label must clearly belong to one thing, so overlapping labels are worse than fewer
 * labels. O(n²) with n ≈ 20 labels: negligible.
 */

/**
 * @param {{ id: string, x: number, y: number, w: number, h: number, priority: number }[]} items
 *   x, y = anchor (bottom center of the label, pixels); w, h = label size
 * @param {{ gap?: number, maxShifts?: number, obstacles?: { left: number, top: number, right: number, bottom: number }[] }} [opts]
 *   obstacles = screen rects labels must avoid (visible HUD panels: a label under a panel is unreadable)
 * @returns {Map<string, { x: number, y: number, visible: boolean }>} final bottom-center positions
 */
export function layoutLabels (items, { gap = 4, maxShifts = 2, obstacles = [] } = {}) {
  // Copy the fields explicitly: DOMRect's left/top/… are prototype getters, which `{ ...rect }` would drop.
  const placed = obstacles.map((o) => ({ left: o.left, top: o.top, right: o.right, bottom: o.bottom }))
  const out = new Map()
  const sorted = [...items].sort((a, b) => b.priority - a.priority)
  for (const it of sorted) {
    let y = it.y
    let ok = false
    for (let k = 0; k <= maxShifts; k++) {
      const r = { left: it.x - it.w / 2, right: it.x + it.w / 2, top: y - it.h, bottom: y }
      const hit = placed.find((p) => r.left < p.right + gap && r.right > p.left - gap && r.top < p.bottom + gap && r.bottom > p.top - gap)
      if (!hit) { placed.push(r); ok = true; break }
      y = hit.top - gap // stack above the label it collided with
    }
    out.set(it.id, { x: it.x, y, visible: ok })
  }
  return out
}
