import { FUNCTIONS, ZONES } from './wayfinding.js'

/**
 * Every 3D sign on the campus (Phase 11C): where it stands and what each face says.
 *
 * Lynch's wayfinding elements (DESIGN_SYSTEM §5): directories at the hub (nodes), path signs where each
 * path leaves the plaza, gateway arches over each district entrance (districts), nameplates on the
 * landmarks and machines. Every face = pictogram + name + one-line function (+ an arrow when it points
 * somewhere), so a sign reads without color and without having to remember anything.
 *
 *   at    [x, y, z] center of the sign panel (m)      yaw   direction the FRONT face looks (0 = +Z)
 *   size  [w, h] panel size (m)                       mount how it stands (world/props/signMounts.js)
 *   to    [x, z] the arrow points from the sign toward this place, relative to a reader facing the face
 *
 * Signs stand beside paths or overhead (panel bottom ≥ 2.1 m), never across a walking line: the
 * navigation tests check every route against their colliders.
 */

const HUB = [0, 0]
const back = { zone: 'hub', icon: 'hub', title: ZONES.hub.name, text: 'Back to the campus center', to: HUB } // gantry backs
const face = (zone, icon, title, text, extra = {}) => ({ zone, icon, title, text, ...extra })
/** Same face on both sides (free-hanging plates seen from both directions). */
const both = (f) => ({ front: f, back: f })
const DIR_ROWS = [
  { zone: 'identity', icon: 'identity', title: ZONES.identity.name, text: 'Access & vault doors', to: [0, -30] },
  { zone: 'compute', icon: 'compute', title: ZONES.compute.name, text: 'Servers & data', to: [-30, 0] },
  { zone: 'security', icon: 'security', title: ZONES.security.name, text: 'Firewall', to: [30, 0] },
  { zone: 'gateway', icon: 'gateway', title: ZONES.gateway.name, text: 'Way in from the internet', to: [0, 44] }
]

export const SIGNS = [
  // ---- Hub: directory + future plaza (facing south, toward the spawn point), path signs at each exit ----
  {
    id: 'hub-directory', mount: 'kiosk', at: [-7.6, 2.05, 14], yaw: 0, size: [3.4, 3.1],
    front: { zone: 'hub', icon: 'hub', title: ZONES.hub.name, badge: 'You are here', rows: DIR_ROWS, interactive: true },
    back: { zone: 'hub', icon: 'hub', title: ZONES.hub.name, badge: 'You are here', rows: DIR_ROWS, interactive: true }
  },
  {
    id: 'hub-plaza', mount: 'kiosk', at: [7.6, 2.35, 14], yaw: 0, size: [3.6, 1.6],
    front: face('hub', 'plaza', 'UMass Boston Plaza', 'The Beacon · campus center'),
    back: face('hub', 'hub', ZONES.hub.name, 'You are here')
  },
  // Exit signs: eye-level beside each path. Front (read leaving the hub): the zone ahead. Back (read on the
  // way in): "you are at the Central Hub" + where the other zones are from here.
  ...[
    ['compute', [-13.5, -3.4], Math.PI / 2, [-30, 0]],
    ['security', [13.5, -3.4], -Math.PI / 2, [30, 0]],
    ['identity', [-3.4, -13.5], 0, [0, -30]],
    ['gateway', [-3.4, 27], Math.PI, [0, 44]]
  ].map(([zone, [x, z], yaw, to]) => ({
    id: `exit-${zone}`, mount: 'pylon', at: [x, 1.85, z], yaw, size: [2.8, 1.9],
    front: face(zone, ZONES[zone].icon, ZONES[zone].name, DIR_ROWS.find((r) => r.zone === zone).text, { to }),
    back: { zone: 'hub', icon: 'hub', title: ZONES.hub.name, badge: 'You are here', rows: DIR_ROWS.filter((r) => r.zone !== zone) }
  })),

  // ---- District entrances: gantries over the path (front = arriving, back = the way home) ----
  { id: 'gate-compute', mount: 'gantry', span: 6.8, at: [-22.5, 3.8, 0], yaw: Math.PI / 2, size: [5.6, 1], front: face('compute', 'compute', ZONES.compute.name, ZONES.compute.purpose), back },
  { id: 'gate-security', mount: 'gantry', span: 6.8, at: [22.5, 3.8, 0], yaw: -Math.PI / 2, size: [5.6, 1], front: face('security', 'security', ZONES.security.name, ZONES.security.purpose), back },
  { id: 'gate-identity', mount: 'gantry', span: 6.8, at: [0, 3.8, -22.5], yaw: 0, size: [5.6, 1], front: face('identity', 'identity', ZONES.identity.name, ZONES.identity.purpose), back },
  {
    id: 'gate-gateway', mount: 'none', at: [0, 8.75, 45.1], yaw: Math.PI, size: [8, 0.95], depthOffset: 1.7,
    front: face('gateway', 'gateway', ZONES.gateway.name, FUNCTIONS.gateway), back
  },

  // ---- Compute zone ----
  { id: 'plate-lb', mount: 'none', at: [-25.55, 5.35, 0], yaw: Math.PI / 2, size: [2.9, 0.8], front: face('compute', 'loadBalancer', 'Load Balancer', FUNCTIONS.loadBalancer) },
  { id: 'sign-public', mount: 'pylon', at: [-25, 2.75, 10.5], yaw: Math.PI / 2, size: [3.4, 1.1], ...both(face('compute', 'publicSubnet', 'Public Subnet', `${FUNCTIONS.publicSubnet} · load balancer & web servers`)) },
  { id: 'sign-servers', mount: 'none', at: [-36.8, 3.65, 0], yaw: Math.PI / 2, size: [3.4, 0.9], ...both(face('compute', 'server', 'Web Servers', FUNCTIONS.server)) },
  ...[[1, -9], [2, -4.5], [3, 4.5], [4, 9]].map(([n, z]) => ({
    id: `plate-web${n}`, mount: 'none', at: [-37.42, 2.85, z], yaw: Math.PI / 2, size: [2.9, 0.8], ...both(face('compute', 'server', `Web Server ${n}`, 'Processes requests'))
  })),
  { id: 'plate-storage', mount: 'none', at: [-30.4, 2.35, -12], yaw: Math.PI / 2, size: [3.2, 0.8], ...both(face('compute', 'storage', 'Object Storage', FUNCTIONS.storage)) },
  {
    id: 'gate-private', mount: 'gantry', span: 3.5, at: [-50, 2.9, 0], yaw: Math.PI / 2, size: [3.2, 0.9],
    front: face('compute', 'privateSubnet', 'Private Subnet', `${FUNCTIONS.privateSubnet} · web servers only`),
    back: face('compute', 'server', 'Web Servers', 'Back to the server aisle', { to: [-40, 0] })
  },
  { id: 'sign-database', mount: 'posts', at: [-57.2, 1.6, 0], yaw: Math.PI / 2, size: [3.6, 0.8], front: face('compute', 'database', 'Database Area', FUNCTIONS.database) },
  { id: 'plate-db', mount: 'none', at: [-52.45, 2.25, -6], yaw: Math.PI / 2, size: [2.9, 0.8], front: face('compute', 'database', 'Database', FUNCTIONS.database) },
  { id: 'plate-replica', mount: 'none', at: [-52.45, 2.25, 6], yaw: Math.PI / 2, size: [2.9, 0.8], front: face('compute', 'database', 'Replica', FUNCTIONS.replica) },

  // ---- Security zone ----
  {
    // On the perimeter wall beside the gate (above the gate, the gate's own light washes it out).
    id: 'plate-firewall', mount: 'none', at: [29.52, 2.35, -7.4], yaw: -Math.PI / 2, size: [4.4, 0.85], depthOffset: 0.95,
    front: face('security', 'firewall', 'Firewall', FUNCTIONS.firewall),
    back: face('security', 'firewall', 'Firewall', 'Only allowed traffic gets this far')
  },
  { id: 'plate-app', mount: 'none', at: [42.85, 3.75, 0], yaw: -Math.PI / 2, size: [3.2, 0.8], front: face('security', 'app', 'Protected App', FUNCTIONS.app) },

  // ---- Campus (Phase 11E) ----
  { id: 'sign-harborwalk', mount: 'posts', at: [24.6, 1.6, 30.2], yaw: -Math.PI / 2, size: [3.4, 0.8], front: face('beacon', 'wave', 'Harborwalk', 'Waterfront walk · the Overlook pier') },

  // ---- Identity zone ----
  // Bottom edge ≥ 2 m makes the plate camera-solid (signMounts): walking on to the vaults, the camera no longer
  // ends up behind it with the plate filling the view (Phase 11G.4).
  { id: 'plate-iam', mount: 'none', at: [0, 2.4, -40.1], yaw: 0, size: [3, 0.75], ...both(face('identity', 'iam', 'IAM Terminal', FUNCTIONS.iam)) },
  ...[['vault0', 'Storage Vault', -8], ['vault1', 'Database Vault', 0], ['vault2', 'Log Archive', 8]].map(([id, name, x]) => ({
    id: `plate-${id}`, mount: 'none', at: [x, 4.75, -49.88], yaw: 0, size: [3.4, 0.8], front: face('identity', 'identity', name, 'Badge reader on the right')
  }))
]

/**
 * Arrow angle for a sign face (radians, 0 = straight ahead/up, positive = clockwise/right), as seen by a
 * reader standing in front of the face, looking at it. Snapped to 45° (directories: 90°) so arrows read
 * as "ahead", "ahead-left", "left"… like real signage.
 * @param {number[]} at sign position [x, y, z]
 * @param {number} yaw direction the face looks
 * @param {number[]} to [x, z]
 * @param {number} [step] snapping step (radians)
 */
export function arrowAngle (at, yaw, to, step = Math.PI / 4) {
  const fx = -Math.sin(yaw) // reader looks against the face normal
  const fz = -Math.cos(yaw)
  const rx = -fz // reader's right (y up)
  const rz = fx
  const dx = to[0] - at[0]
  const dz = to[1] - at[2]
  const a = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz)
  return Math.round(a / step) * step
}
