import { DESTINATIONS, ZONES } from '../../content/wayfinding.js'
import { DISTRICT_RECTS, NAV_EDGES, NAV_NODES, PLAZA_ANCHOR } from '../../navigation/campusNav.js'
import { obstaclesFrom } from '../../navigation/pathfinding.js'
import { BUILDINGS, HARBOR } from '../../world/props/campusBuildings.js'

/** Footprint above which a solid box is drawn as a building rather than a prop (m²). */
const BUILDING_AREA = 24

/**
 * Everything the minimap and the campus map draw (Phase 11F), derived from data the game already has — the
 * world's colliders, the district rectangles, the waypoint graph, the destinations and the terminal anchors —
 * so the maps can't drift from the world. Pure (no DOM, no three): unit tested.
 *
 * Coordinates stay in world meters on the floor plane (x right, z down = south); the painter maps them to pixels.
 * @param {object} opts
 * @param {{ min: object, max: object, tag?: string }[]} opts.colliders the CollisionWorld's colliders
 * @param {{ id: string, zone: string, title: string, position: { x: number, z: number } }[]} opts.terminals
 * @param {number} opts.platformSize
 */
export function buildMapModel ({ colliders, terminals, platformSize }) {
  const half = platformSize / 2
  const solids = obstaclesFrom(colliders.filter((c) => (c.tag ?? 'world') === 'world'))
    // Skip the perimeter's invisible walls (outside the platform) and the water's collider (drawn as water).
    .filter((b) => b.minX > -half - 0.01 && b.maxX < half + 0.01 && b.minZ > -half - 0.01 && b.maxZ < half + 0.01)
    .filter((b) => !(b.minX >= HARBOR.x0 - 0.01 && b.maxX <= HARBOR.x1 + 0.01 && b.minZ >= HARBOR.z0 - 0.01 && b.maxZ <= HARBOR.z1 + 0.01 && (b.maxX - b.minX) * (b.maxZ - b.minZ) > 20))
  const area = (b) => (b.maxX - b.minX) * (b.maxZ - b.minZ)
  return {
    half,
    districts: Object.entries(DISTRICT_RECTS).map(([zone, [x0, z0, x1, z1]]) => ({ zone, name: ZONES[zone].name, icon: ZONES[zone].icon, x0, z0, x1, z1 })),
    plaza: { x: PLAZA_ANCHOR.x, z: PLAZA_ANCHOR.z, r: 13.5, ring: PLAZA_ANCHOR.ringRadius },
    beacon: { x: PLAZA_ANCHOR.x, z: PLAZA_ANCHOR.z, r: PLAZA_ANCHOR.monumentRadius },
    halls: BUILDINGS.map(({ x0, z0, x1, z1 }) => ({ x0, z0, x1, z1 })),
    water: { x0: HARBOR.x0, z0: HARBOR.z0, x1: HARBOR.x1, z1: HARBOR.z1 },
    buildings: solids.filter((b) => area(b) >= BUILDING_AREA),
    props: solids.filter((b) => area(b) < BUILDING_AREA && area(b) > 0.05),
    paths: NAV_EDGES.map(([a, b]) => [NAV_NODES[a], NAV_NODES[b]]),
    destinations: DESTINATIONS.map((d) => ({ id: d.id, name: d.name, zone: d.zone, icon: d.icon, x: d.target[0], z: d.target[1] })),
    terminals: terminals.map((t) => ({ id: t.id, zone: t.zone, title: t.title, x: t.position.x, z: t.position.z }))
  }
}

// CG CONCEPT: Orthographic top-down projection as a 2D viewport transform.
// The map is the world seen from straight above: drop Y, then scale + translate X/Z into canvas pixels
// (a 2D affine "world → screen" transform, the same idea as a camera's view + viewport matrices without
// perspective). Its inverse turns a click back into world meters, so marking a spot and drawing the player
// use exactly the same coordinates as the 3D scene and the navigation graph.
/**
 * World ↔ map pixel transform (north-up: −z is up). `scale` = pixels per meter, (cx, cz) = world point at the
 * canvas center (w, h).
 */
export function mapTransform ({ cx, cz, scale, w, h }) {
  return {
    cx, cz, scale, w, h,
    toPx: (x, z) => [w / 2 + (x - cx) * scale, h / 2 + (z - cz) * scale],
    toWorld: (px, py) => [cx + (px - w / 2) / scale, cz + (py - h / 2) / scale]
  }
}

/** District (or the hub) a world point belongs to on the map, for labels and tooltips. */
export function districtAt (model, x, z) {
  if (Math.hypot(x - model.plaza.x, z - model.plaza.z) <= model.plaza.r) return 'hub'
  return model.districts.find((d) => x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1)?.zone ?? null
}
