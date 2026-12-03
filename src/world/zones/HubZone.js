import { BoxGeometry } from 'three'
import { gatewayArch } from '../props/infrastructure.js'
import { beaconMonument } from '../props/beaconMonument.js'
import { pixelLetters } from '../props/pixelLetters.js'
import { plazaLandscape } from '../props/campusLandscape.js'
import { PALETTE } from '../materials.js'

/**
 * Hub (center) = UMass Boston Plaza (Phase 11E): the Beacon monument with the floating cloud, the UMASS BOSTON
 * letters facing the spawn, paths to every zone, the Internet Gateway (south).
 */
export function buildHub (kit) {
  plazaLandscape(kit) // paving, seating, groves, lamps (Phase 11E.3)
  beaconMonument(kit, { x: 0, z: 0 })
  // Standing letters on a low plinth between the monument and the spawn point (read from the spawn and the
  // gateway path). The info terminals in front of it keep their places.
  kit.block({ x: 0, z: 5.4, w: 16.2, h: 0.85, d: 0.9, color: PALETTE.beaconDeep })
  kit.batch.add('glowBeacon', new BoxGeometry(16.25, 0.05, 0.95), null, [0, 0.83, 5.4])
  const { height } = pixelLetters(kit, 'UMASS BOSTON', { x: 0, z: 5.4, y: 0.85, cell: 0.22, depth: 0.32 })
  kit.solid(-7.7, 0.85, 5.24, 7.7, 0.85 + height, 5.56)
  // Plaza ring and paths (floor light strips in each destination's color).
  const n = 16
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2
    const a1 = ((i + 0.8) / n) * Math.PI * 2
    kit.floorStrip({ x1: Math.cos(a0) * 11, z1: Math.sin(a0) * 11, x2: Math.cos(a1) * 11, z2: Math.sin(a1) * 11, zone: 'hub', width: 0.12 })
  }
  kit.floorStrip({ x1: -11.5, z1: 0, x2: -24, z2: 0, zone: 'compute' })
  kit.floorStrip({ x1: 11.5, z1: 0, x2: 24, z2: 0, zone: 'security' })
  kit.floorStrip({ x1: 0, z1: -11.5, x2: 0, z2: -24, zone: 'identity' })
  kit.floorStrip({ x1: 0, z1: 11.5, x2: 0, z2: 44, zone: 'gateway' })
  for (const [x, z] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) kit.planter({ x, z })
  // Direction signs: content/signage.js (Phase 11C) replaced the three blank pylons.
  kit.terminal({ id: 'hub-welcome', zone: 'hub', x: 3.5, z: 8, yaw: 0, title: 'Welcome to the Cloud Campus' })
  kit.terminal({ id: 'hub-cloud', zone: 'hub', x: -4.5, z: 6.5, yaw: 0.6, title: 'What is "the cloud"?' })
  kit.terminal({ id: 'hub-shared', zone: 'hub', x: -8.5, z: -3, yaw: Math.PI / 2, title: 'Shared responsibility' })
  kit.terminal({ id: 'hub-zones', zone: 'hub', x: 8.5, z: 3, yaw: -Math.PI / 2, title: 'Campus map' })
  // Internet Gateway: where all outside traffic enters (south edge).
  gatewayArch(kit, { x: 0, z: 46 })
  kit.anchors.spots.spawn = { x: 0, z: 18 }
}
