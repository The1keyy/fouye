import { NetworkGraph } from '../../simulation/network/NetworkGraph.js'

/**
 * The Cloud Campus network: where every node sits and the exact route of every cable.
 * Pure data (no three.js). The world draws each link as a glowing cable through its points
 * (Catmull-Rom curve), and packets ride the SAME curves, so they follow the cables exactly.
 *
 * Request path: internet → gateway → load balancer → front switch → one of 4 web servers
 * (each a rack row) → back switch → database (+ replica), and front switch → object storage.
 * Responses travel the links in reverse. Points are [x, z] on the floor (y = CABLE_Y).
 */
export const CABLE_Y = 0.12

/** Rack rows (ComputeZone): one web server per row, z of the row. */
export const SERVER_ROWS = { web1: -9, web2: -4.5, web3: 4.5, web4: 9 }
const ROW_EAST = -37.4 // packets enter a rack row at its east end…
const ROW_WEST = -45.7 // …and leave toward the databases from its west end

export const NETWORK_NODES = [
  { id: 'internet', kind: 'endpoint', label: 'Internet', at: [1.2, 58.6] },
  { id: 'gateway', kind: 'component', label: 'Internet Gateway', at: [1.2, 46] },
  { id: 'edgeRouter', kind: 'junction', label: 'Edge router', at: [1.2, 15] },
  { id: 'loadBalancer', kind: 'component', label: 'Load Balancer', at: [-25.4, 1.2] },
  { id: 'switchFront', kind: 'junction', label: 'Switch', at: [-33.5, 0.9] },
  ...Object.entries(SERVER_ROWS).map(([id, z], i) => ({ id, kind: 'component', label: `Web Server ${i + 1}`, at: [ROW_EAST, z] })),
  { id: 'switchBack', kind: 'junction', label: 'Private switch', at: [-47.5, 0] },
  { id: 'database', kind: 'component', label: 'Database', at: [-53.3, -4.7] },
  { id: 'databaseReplica', kind: 'component', label: 'Replica', at: [-53.3, 4.7] },
  { id: 'storage', kind: 'component', label: 'Object Storage', at: [-32.3, -10.3] },
  { id: 'firewall', kind: 'junction', label: 'Firewall gate', at: [29.6, 0.8] },
  { id: 'app', kind: 'component', label: 'Protected app', at: [42.8, 0.8] }
]

/** Cables. `zone` colors the cable; `points` run from `from` to `to` (inclusive of both ends). */
export const NETWORK_LINKS = [
  { id: 'internet-gateway', from: 'internet', to: 'gateway', zone: 'gateway', points: [[1.2, 58.6], [1.2, 52], [1.2, 46]] },
  // Down the gateway path to the edge router at the hub, which sends web traffic west (load balancer)
  // and traffic for the protected application east, through the firewall gate (Phase 8).
  { id: 'gateway-edge', from: 'gateway', to: 'edgeRouter', zone: 'gateway', points: [[1.2, 46], [1.2, 30], [1.2, 15]] },
  { id: 'edge-lb', from: 'edgeRouter', to: 'loadBalancer', zone: 'gateway', points: [[1.2, 15], [-3.5, 12.6], [-9.6, 9], [-12.8, 3.6], [-15.5, 1.2], [-21, 1.2], [-25.4, 1.2]] },
  { id: 'edge-firewall', from: 'edgeRouter', to: 'firewall', zone: 'security', points: [[1.2, 15], [5.6, 12.8], [10.4, 8.6], [13.2, 3.6], [16.5, 0.8], [22, 0.8], [29.6, 0.8]] },
  { id: 'firewall-app', from: 'firewall', to: 'app', zone: 'security', points: [[29.6, 0.8], [36, 0.8], [42.8, 0.8]] },
  { id: 'lb-switch', from: 'loadBalancer', to: 'switchFront', zone: 'compute', points: [[-25.4, 1.2], [-28.8, 0.9], [-31, 0.9], [-33.5, 0.9]] },
  { id: 'switch-web1', from: 'switchFront', to: 'web1', zone: 'compute', points: [[-33.5, 0.9], [-34.2, -3], [-35.2, -7.4], [ROW_EAST, -9]] },
  { id: 'switch-web2', from: 'switchFront', to: 'web2', zone: 'compute', points: [[-33.5, 0.9], [-34.2, -3], [ROW_EAST, -4.5]] },
  { id: 'switch-web3', from: 'switchFront', to: 'web3', zone: 'compute', points: [[-33.5, 0.9], [-34.5, 3], [ROW_EAST, 4.5]] },
  { id: 'switch-web4', from: 'switchFront', to: 'web4', zone: 'compute', points: [[-33.5, 0.9], [-34.5, 3], [-35.2, 7.2], [ROW_EAST, 9]] },
  // Through each rack row (the request is processed inside), then to the private switch.
  { id: 'web1-back', from: 'web1', to: 'switchBack', zone: 'compute', points: [[ROW_EAST, -9], [ROW_WEST, -9.75], [-47, -5], [-47.5, 0]] },
  { id: 'web2-back', from: 'web2', to: 'switchBack', zone: 'compute', points: [[ROW_EAST, -4.5], [ROW_WEST, -3.75], [-46.8, -2], [-47.5, 0]] },
  { id: 'web3-back', from: 'web3', to: 'switchBack', zone: 'compute', points: [[ROW_EAST, 4.5], [ROW_WEST, 3.75], [-46.8, 2], [-47.5, 0]] },
  { id: 'web4-back', from: 'web4', to: 'switchBack', zone: 'compute', points: [[ROW_EAST, 9], [ROW_WEST, 9.75], [-47, 5], [-47.5, 0]] },
  { id: 'back-db', from: 'switchBack', to: 'database', zone: 'compute', points: [[-47.5, 0], [-50, 0], [-52, -2.8], [-53.3, -4.7]] },
  { id: 'db-replica', from: 'database', to: 'databaseReplica', zone: 'compute', points: [[-53.3, -4.7], [-55.7, -2.5], [-55.7, 2.5], [-53.3, 4.7]] },
  { id: 'switch-storage', from: 'switchFront', to: 'storage', zone: 'compute', points: [[-33.5, 0.9], [-33.3, -3.5], [-32.8, -7.5], [-32.3, -10.3]] }
]

/** Straight-line length of a point list (meters). The world replaces it with the curve's arc length. */
export function polylineLength (points) {
  let len = 0
  for (let i = 1; i < points.length; i++) len += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
  return len
}

/**
 * The campus as a NetworkGraph.
 * @param {Record<string, number>} [lengths] link id → length (defaults to the polyline length)
 */
export function createCampusGraph (lengths = {}) {
  return new NetworkGraph({
    nodes: NETWORK_NODES.map(({ id, kind, label }) => ({ id, kind, label })),
    links: NETWORK_LINKS.map(({ id, from, to, points }) => ({ id, from, to, length: lengths[id] ?? polylineLength(points) }))
  })
}
