import { BoxGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry } from 'three'
import { PALETTE } from '../materials.js'

/**
 * UMass Boston Plaza landscape (Phase 11E, DESIGN_SYSTEM §5b): the hub as a green connector.
 *  - paving: a light outer disc and a darker inner band around the monument;
 *  - seating: round benches around the four diagonal trees, benches facing the monument on the E/W/N spokes;
 *  - "Gathering Grove" lawns with tree clusters in the four quadrants between the paths (outside the ring);
 *  - lamp posts along the four paths.
 * All static-batched (no extra draw calls); every solid part has a collider placed off the walking ring and the
 * path axes (the navigation tests check every route against them).
 */
export const PLAZA = {
  paving: 13.5, // m radius of the light paving
  band: 9.6, // inner darker band
  groves: [[16, -16], [-16, -16], [16, 16], [-16, 16]],
  lamps: [16.5, 20.5] // distance along each path
}

const LAWN = 0x1f4a35
const LAWN_EDGE = 0x2b6a4b
const PAVING = 0x2d3954
const PAVING_BAND = 0x1e263a
const WOOD = 0x6b4a33

export function plazaLandscape (kit) {
  // Paving discs (just above the floor tiles, below the path strips at y 0.012).
  kit.batch.add('structure', new CylinderGeometry(PLAZA.paving, PLAZA.paving, 0.012, 48), PAVING, [0, 0.002, 0])
  kit.batch.add('structure', new CylinderGeometry(PLAZA.band, PLAZA.band, 0.012, 48), PAVING_BAND, [0, 0.004, 0])

  // Round benches around the four diagonal trees (the Phase 4 planters stay where they are).
  for (const [x, z] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) roundBench(kit, x, z)
  // Benches facing the monument on the east, west and north spokes (the south one is the UMASS BOSTON plinth).
  bench(kit, 6.6, 0, -Math.PI / 2)
  bench(kit, -6.6, 0, Math.PI / 2)
  bench(kit, 0, -6.6, 0)

  // Gathering Grove lawns: a raised lawn disc with three trees each, between the paths.
  PLAZA.groves.forEach(([x, z], i) => {
    kit.batch.add('structure', new CylinderGeometry(4.6, 4.75, 0.14, 20), LAWN_EDGE, [x, 0.07, z])
    kit.batch.add('structure', new CylinderGeometry(4.45, 4.45, 0.15, 20), LAWN, [x, 0.08, z])
    for (const [dx, dz, s] of [[-1.6, -1.2, 1.15], [1.7, -0.6, 0.95], [0.1, 1.9, 1.05]]) {
      tree(kit, x + dx * (i % 2 ? -1 : 1), z + dz, s)
    }
  })

  // Lamp posts on both sides of the four paths.
  for (const d of PLAZA.lamps) {
    for (const side of [-2.4, 2.4]) {
      lamp(kit, -d, side)
      lamp(kit, d, side)
      lamp(kit, side, -d)
    }
  }
  for (const d of [31, 37]) for (const side of [-2.6, 2.6]) lamp(kit, side, d) // the gateway path
}

/** A faceted tree on its own (no planter): trunk collider only, so you can walk under the canopy's edge. */
export function tree (kit, x, z, s = 1) {
  kit.batch.add('structure', new CylinderGeometry(0.1 * s, 0.16 * s, 2.0 * s, 6), PALETTE.trim, [x, s, z])
  kit.batch.add('structure', new IcosahedronGeometry(1.15 * s, 0), 0x1f6b5a, [x, 2.5 * s, z], [0.3, x, 0], [1, 1.15, 1])
  kit.batch.add('structure', new ConeGeometry(0.85 * s, 1.6 * s, 6), 0x24806a, [x, 3.5 * s, z])
  const t = 0.2 * s
  kit.solid(x - t, 0, z - t, x + t, 2.4 * s, z + t)
}

/** Round seat around a planter tree (seat ring + rim light). */
function roundBench (kit, x, z) {
  kit.cylinder({ x, z, r: 1.55, h: 0.42, sides: 12, color: PALETTE.panelLight })
  kit.batch.add('structure', new CylinderGeometry(1.6, 1.6, 0.06, 12), WOOD, [x, 0.45, z])
  kit.batch.add('glowHub', new CylinderGeometry(1.62, 1.62, 0.03, 12), null, [x, 0.05, z])
}

/** Straight bench facing `yaw` (0 = the sitter looks toward −Z… i.e. the seat faces +Z rotated by yaw). */
function bench (kit, x, z, yaw) {
  const along = Math.abs(Math.sin(yaw)) > 0.5 // seat runs along z when facing ±X
  const w = along ? 0.55 : 2.4
  const d = along ? 2.4 : 0.55
  kit.batch.add('structure', new BoxGeometry(2.4, 0.08, 0.55), WOOD, [x, 0.46, z], [0, yaw, 0])
  const bx = -Math.sin(yaw) * 0.3 // backrest behind the sitter
  const bz = -Math.cos(yaw) * 0.3
  kit.batch.add('structure', new BoxGeometry(2.4, 0.5, 0.07), WOOD, [x + bx, 0.78, z + bz], [0, yaw, 0])
  for (const k of [-1, 1]) {
    const lx = along ? 0 : k * 1.0
    const lz = along ? k * 1.0 : 0
    kit.batch.add('metal', new BoxGeometry(0.08, 0.44, 0.5), PALETTE.metal, [x + lx, 0.22, z + lz], [0, yaw, 0])
  }
  kit.solid(x - w / 2, 0, z - d / 2, x + w / 2, 1.05, z + d / 2)
}

/** Lamp post with a soft glowing head. */
function lamp (kit, x, z) {
  kit.batch.add('metal', new CylinderGeometry(0.06, 0.09, 3.4, 6), PALETTE.metal, [x, 1.7, z])
  kit.batch.add('metal', new CylinderGeometry(0.28, 0.2, 0.12, 8), PALETTE.metalDark, [x, 3.45, z])
  kit.batch.add('glowNeutral', new CylinderGeometry(0.22, 0.22, 0.08, 8), null, [x, 3.37, z])
  kit.solid(x - 0.1, 0, z - 0.1, x + 0.1, 3.4, z + 0.1)
}
