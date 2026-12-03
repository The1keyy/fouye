import {
  BoxGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, TorusGeometry
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { bake } from '../../utils/lowpoly.js'
import { PALETTE, ZONE_COLORS } from '../materials.js'

/** Monument proportions (m). The lantern is the brightest point of the campus; the cloud crowns it. */
export const BEACON = {
  tiers: [[4.4, 0, 0.4], [3.7, 0.4, 0.4], [3.0, 0.8, 0.45]], // [radius, bottom y, height]
  finBase: 2.35, // radius where the four fins stand
  finTop: 1.2, // radius where they meet the lantern
  lanternY: 9.6,
  cloudY: 11.9
}

/**
 * The Beacon monument at the hub (Phase 11E; replaces the Phase 4 "cloud core" pedestal):
 *  - a three-tier octagonal blue pedestal with glowing trims;
 *  - four tapered blue fins leaning in to a glowing lantern ring (≈ 9.6 m), a glass core with light bands;
 *  - the existing floating cloud and its three rings, lifted to crown the beacon (≈ 11.9 m).
 * Its glow "breathes" with the other neon (World.update), the subtle animated light of the landmark. (A sweeping
 * light beam was tried and removed: in the night sky it read as a solid blue pipe, not as light.)
 * Static parts go into the batch; moving parts are one group with an update function, as before.
 * Anchors: `nodes.cloudCore` (the cloud, used by the menu camera) and `nodes.beacon` (the lantern).
 *
 * CG CONCEPT: Building geometry by transforming primitives.
 * Each fin is a box that is first tilted (rotateX) and then turned around the vertical axis (rotateY) so its
 * top leans toward the center: two matrix multiplications baked into the vertices, then merged with every
 * other static part into one mesh per material.
 */
export function beaconMonument (kit, { x = 0, z = 0 } = {}) {
  // Pedestal: three octagonal tiers with a glowing trim on each edge.
  for (const [r, y, h] of BEACON.tiers) {
    kit.batch.add('structure', new CylinderGeometry(r * 0.97, r, h, 8), PALETTE.beaconDeep, [x, y + h / 2, z], [0, Math.PI / 8, 0])
    kit.batch.add('glowBeacon', new CylinderGeometry(r + 0.01, r + 0.01, 0.05, 8), null, [x, y + h - 0.03, z], [0, Math.PI / 8, 0])
  }
  const s = BEACON.tiers[0][0] * 0.82 // inscribed square of the octagon
  kit.solid(x - s, 0, z - s, x + s, 3.2, z + s) // tall enough that nobody climbs the pedestal
  const top = BEACON.tiers[2][1] + BEACON.tiers[2][2]

  // Four fins on the diagonals, leaning in to the lantern; a glowing strip on each inner edge.
  const h = BEACON.lanternY - top + 0.2
  const lean = Math.atan2(BEACON.finBase - BEACON.finTop, h)
  const R = (BEACON.finBase + BEACON.finTop) / 2
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + (k * Math.PI) / 2
    const yaw = Math.PI / 2 - a // local −Z then points at the center
    const fin = new BoxGeometry(0.75, h, 0.36).rotateX(-lean).rotateY(yaw)
    const glow = new BoxGeometry(0.14, h * 0.9, 0.05).translate(0, 0, -0.2).rotateX(-lean).rotateY(yaw)
    const pos = [x + Math.cos(a) * R, top + h / 2, z + Math.sin(a) * R]
    kit.batch.add('metal', fin, PALETTE.beaconBlue, pos)
    kit.batch.add('glowBeacon', glow, null, pos)
  }
  // Glass core with light bands, and the lantern: a crown band + the glowing ring.
  kit.batch.add('structure', new CylinderGeometry(0.42, 0.55, BEACON.lanternY - top, 8), PALETTE.glass, [x, (top + BEACON.lanternY) / 2, z])
  for (let y = top + 1.6; y < BEACON.lanternY - 0.8; y += 1.6) kit.batch.add('glowBeacon', new CylinderGeometry(0.6, 0.6, 0.07, 8), null, [x, y, z])
  kit.batch.add('metal', new CylinderGeometry(1.45, 1.3, 0.45, 12), PALETTE.beaconBlue, [x, BEACON.lanternY - 0.05, z])
  kit.batch.add('glowBeacon', new TorusGeometry(1.5, 0.11, 6, 32), null, [x, BEACON.lanternY + 0.22, z], [Math.PI / 2, 0, 0])
  kit.batch.add('glowBeacon', new IcosahedronGeometry(0.55, 0), null, [x, BEACON.lanternY + 0.55, z])

  // Moving parts: the floating cloud with its three rings (from the Phase 4 core).
  const group = new Group()
  group.position.set(x, BEACON.cloudY, z)
  const rings = [2.4, 1.9, 1.45].map((r, i) => {
    const ring = new Mesh(new TorusGeometry(r, 0.07 + i * 0.01, 6, 48), i === 1 ? kit.materials.glowCompute : kit.materials.glowHub)
    ring.rotation.set(Math.PI / 2 + i * 0.5, i * 0.7, 0)
    group.add(ring)
    return ring
  })
  // The cloud: four puffs merged into ONE mesh (one draw call; they only move together).
  const puffs = [[-0.55, -0.1, 0.55], [0, 0.18, 0.75], [0.6, -0.08, 0.5], [0, -0.3, 0.6]]
    .map(([cx, cy, r]) => bake(new IcosahedronGeometry(r, 1), null, [cx, cy, 0], [0, 0, 0], [1, 0.85, 0.85]))
  const cloud = new Mesh(mergeGeometries(puffs), kit.materials.glowNeutral)
  puffs.forEach((g) => g.dispose())
  group.add(cloud)

  kit.addObject(group, (dt, elapsed) => {
    rings[0].rotation.z += dt * 0.35
    rings[1].rotation.x += dt * 0.5
    rings[2].rotation.y += dt * 0.8
    cloud.position.y = Math.sin(elapsed * 0.9) * 0.15
    cloud.rotation.y = elapsed * 0.25
  })
  kit.light(x, 6.5, z, ZONE_COLORS.beacon, undefined, 26)
  kit.anchors.nodes.cloudCore = { x, y: BEACON.cloudY, z }
  kit.anchors.nodes.beacon = { x, y: BEACON.lanternY, z }
}
