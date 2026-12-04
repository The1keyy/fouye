/**
 * Campus navigation data (Phase 11C): where each district is, and a waypoint graph that follows the
 * walkable paths. Pure data + small pure functions (no three.js, no DOM), unit tested against the
 * real world colliders (tests/navigation.test.js) so a route never cuts through a building.
 *
 * Coordinates are floor meters (x, z); the hub is at the origin, Compute west, Security east,
 * Identity north (−z), the Internet Gateway south (+z). See world/zones/*.js.
 */

/**
 * District regions, tested in order (first match wins). The hub is everything else: the plaza and the
 * four paths leaving it. `pad` = hysteresis (m): once inside a district, the player must leave it by
 * this much before the location changes, so walking along a border never flickers.
 */
/** Clearly on the Harborwalk (`pad` m past its border): the neighbours' hysteresis must not keep it (11G.4). */
const inHarborwalk = (x, z, p) => x > 24 + p && z > 28 + p

export const ZONE_REGIONS = [
  // The waterfront (south-east corner, Phase 11E) is its own place: without this test the whole east side
  // reported "Security Zone" on the Harborwalk (Phase 11G, finding G7).
  { zone: 'harborwalk', test: (x, z, p) => x > 24 - p && z > 28 - p },
  { zone: 'compute', test: (x, z, p) => x < -22 + p },
  { zone: 'security', test: (x, z, p) => x > 22 - p && !inHarborwalk(x, z, p) },
  { zone: 'identity', test: (x, z, p) => z < -22 + p },
  { zone: 'gateway', test: (x, z, p) => z > 34 - p && !inHarborwalk(x, z, p) }
]
export const ZONE_PAD = 1.5

/**
 * District footprints for maps and labels [minX, minZ, maxX, maxZ] (m): the drawn extent of each district
 * (the hub is the plaza circle, `PLAZA_ANCHOR`). Shared by the overview labels (ui/CameraHud.js) and the
 * minimap / campus map (ui/map/mapModel.js).
 */
export const DISTRICT_RECTS = {
  compute: [-58, -17, -22, 17],
  security: [22, -17, 58, 17],
  identity: [-17, -58, 17, -22],
  gateway: [-8, 34, 8, 58]
}

/**
 * District at a floor position.
 * @param {number} x
 * @param {number} z
 * @param {string|null} [current] the player's current district (gets the hysteresis pad)
 * @returns {'hub'|'compute'|'security'|'identity'|'gateway'}
 */
export function zoneAt (x, z, current = null) {
  if (current && current !== 'hub') {
    const own = ZONE_REGIONS.find((r) => r.zone === current)
    if (own?.test(x, z, ZONE_PAD)) return current
  }
  for (const r of ZONE_REGIONS) if (r.test(x, z, 0)) return r.zone
  return 'hub'
}

/**
 * Waypoints on walkable ground (≥ 0.4 m from every collider). Routes run node to node along NAV_EDGES,
 * then straight to the destination's target point.
 */
export const NAV_NODES = {
  // Hub ring (r = 12, outside the planters and terminals) and the spawn.
  hubS: [0, 12], hubSW: [-9, 9], hubW: [-12, 0], hubNW: [-9, -9],
  hubN: [0, -12], hubNE: [9, -9], hubE: [12, 0], hubSE: [9, 9],
  spawn: [0, 18],
  // Gateway path (south).
  gate1: [0, 26], gate2: [0, 36], gateway: [0, 42.6],
  // Compute (west): entrance, around the load balancer, into the server aisle, through the subnet gap.
  compEntry: [-22, 0], lbNorth: [-25, -3.4], lbSouth: [-25, 3.4], lbFront: [-24.2, 0],
  storage: [-30.8, -8.2], aisleEast: [-33.2, 2.4], aisleMouth: [-37, 1.6], aisleWest: [-46.4, 0.4],
  subnetGap: [-50, 0], dbArea: [-52.4, 0],
  // Security (east): entrance, in front of the gate, through it, the protected app.
  secEntry: [22, 0], gateFront: [27.4, 0], gateBack: [33, 0], appFront: [41.4, 0],
  // Identity (north): entrance, the console, the vault plaza.
  idEntry: [0, -22], iamFront: [0, -32], vaultWest: [-4.2, -45.6], vaultEast: [4.2, -45.6]
}

/** Two-way walkable connections (each one is checked against the colliders in the unit tests). */
export const NAV_EDGES = [
  ['hubS', 'hubSW'], ['hubSW', 'hubW'], ['hubW', 'hubNW'], ['hubNW', 'hubN'],
  ['hubN', 'hubNE'], ['hubNE', 'hubE'], ['hubE', 'hubSE'], ['hubSE', 'hubS'],
  ['spawn', 'hubS'], ['spawn', 'gate1'], ['gate1', 'gate2'], ['gate2', 'gateway'],
  ['hubW', 'compEntry'], ['compEntry', 'lbFront'], ['compEntry', 'lbNorth'], ['compEntry', 'lbSouth'],
  ['lbFront', 'lbNorth'], ['lbFront', 'lbSouth'],
  ['lbNorth', 'storage'], ['lbSouth', 'aisleEast'], ['aisleEast', 'aisleMouth'], ['aisleMouth', 'aisleWest'],
  ['aisleWest', 'subnetGap'], ['subnetGap', 'dbArea'],
  ['hubE', 'secEntry'], ['secEntry', 'gateFront'], ['gateFront', 'gateBack'], ['gateBack', 'appFront'],
  ['hubN', 'idEntry'], ['idEntry', 'iamFront'], ['iamFront', 'vaultWest'], ['iamFront', 'vaultEast'],
  ['vaultWest', 'vaultEast']
]

/**
 * UMass Boston Plaza (built in Phase 11E): the Beacon monument's footprint and the walking ring around it.
 * Navigation treats the plaza as the hub destination (arrive anywhere on the ring).
 */
export const PLAZA_ANCHOR = { x: 0, z: 0, monumentRadius: 4.4, ringRadius: 12, approach: 'hubS' }
