/**
 * The campus network as a graph (pure logic: no three.js, no DOM; unit tested).
 *
 * Nodes are endpoints (the internet), cloud components (gateway, load balancer, servers, database,
 * storage) and junctions (network switches where cables branch). Links are the cables between them;
 * each knows its length in meters so packets can move at a constant speed. Links are undirected:
 * requests travel `from → to`, responses travel back `to → from`.
 *
 * CG/CS CONCEPT: Shortest path (Dijkstra).
 * `findPath` explores nodes in order of their distance from the start (a priority queue), so the first
 * time it reaches the destination it has the shortest route by cable length. With ~15 nodes a sorted
 * array is plenty; real routers use the same idea (link-state routing, e.g. OSPF) on huge graphs.
 */
export class NetworkGraph {
  /**
   * @param {object} opts
   * @param {{ id: string, kind: 'endpoint'|'component'|'junction', label?: string }[]} opts.nodes
   * @param {{ id: string, from: string, to: string, length: number }[]} opts.links
   */
  constructor ({ nodes, links }) {
    /** @type {Map<string, object>} */
    this.nodes = new Map()
    for (const n of nodes) {
      if (this.nodes.has(n.id)) throw new Error(`Duplicate node '${n.id}'`)
      this.nodes.set(n.id, { ...n })
    }
    /** @type {Map<string, { id: string, from: string, to: string, length: number }>} */
    this.links = new Map()
    /** @type {Map<string, { link: object, other: string, dir: 1|-1 }[]>} adjacency */
    this.adjacent = new Map([...this.nodes.keys()].map((id) => [id, []]))
    for (const l of links) {
      if (!this.nodes.has(l.from) || !this.nodes.has(l.to)) throw new Error(`Link '${l.id}' references an unknown node`)
      if (!(l.length > 0)) throw new Error(`Link '${l.id}' needs a positive length`)
      if (this.links.has(l.id)) throw new Error(`Duplicate link '${l.id}'`)
      const link = { ...l }
      this.links.set(l.id, link)
      this.adjacent.get(l.from).push({ link, other: l.to, dir: 1 })
      this.adjacent.get(l.to).push({ link, other: l.from, dir: -1 })
    }
  }

  /** @param {string} id */
  node (id) {
    return this.nodes.get(id) ?? null
  }

  /** Nodes directly connected to `id`. */
  neighbors (id) {
    return (this.adjacent.get(id) ?? []).map((a) => a.other)
  }

  /**
   * Shortest path by cable length.
   * @param {string} from
   * @param {string} to
   * @param {{ canPass?: (nodeId: string) => boolean }} [opts] nodes the path may go THROUGH (not the
   *   endpoints); e.g. skip junctions that are cut. Default: every node passes.
   * @returns {{ nodes: string[], hops: { linkId: string, dir: 1|-1, from: string, to: string, length: number }[], length: number } | null}
   */
  findPath (from, to, { canPass = () => true } = {}) {
    if (!this.nodes.has(from) || !this.nodes.has(to)) return null
    const dist = new Map([[from, 0]])
    const prev = new Map()
    const open = [from]
    const done = new Set()
    while (open.length) {
      // Pop the closest unvisited node (tiny graph: a linear scan beats a heap).
      let k = 0
      for (let i = 1; i < open.length; i++) if (dist.get(open[i]) < dist.get(open[k])) k = i
      const id = open.splice(k, 1)[0]
      if (id === to) break
      if (done.has(id)) continue
      done.add(id)
      if (id !== from && !canPass(id)) continue // reached, but traffic can't continue through it
      for (const { link, other, dir } of this.adjacent.get(id)) {
        const d = dist.get(id) + link.length
        if (d < (dist.get(other) ?? Infinity)) {
          dist.set(other, d)
          prev.set(other, { id, link, dir })
          open.push(other)
        }
      }
    }
    if (!dist.has(to)) return null
    const hops = []
    const nodes = [to]
    for (let id = to; id !== from;) {
      const p = prev.get(id)
      hops.unshift({ linkId: p.link.id, dir: p.dir, from: p.id, to: id, length: p.link.length })
      nodes.unshift(p.id)
      id = p.id
    }
    return { nodes, hops, length: dist.get(to) }
  }
}
