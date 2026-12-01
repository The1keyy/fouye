import { cloudCore, gatewayArch } from '../props/infrastructure.js'

/** Hub (center): spawn plaza, the cloud core landmark, paths to every zone, the Internet Gateway (south). */
export function buildHub (kit) {
  cloudCore(kit, { x: 0, z: 0 })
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
  kit.sign({ x: -13, z: 2.2, yaw: Math.PI / 2, zone: 'compute' })
  kit.sign({ x: 13, z: -2.2, yaw: -Math.PI / 2, zone: 'security' })
  kit.sign({ x: -2.2, z: -13, yaw: 0, zone: 'identity' })
  kit.terminal({ id: 'hub-welcome', zone: 'hub', x: 3.5, z: 8, yaw: 0, title: 'Welcome to the Cloud Campus' })
  kit.terminal({ id: 'hub-cloud', zone: 'hub', x: -4.5, z: 6.5, yaw: 0.6, title: 'What is "the cloud"?' })
  kit.terminal({ id: 'hub-shared', zone: 'hub', x: -8.5, z: -3, yaw: Math.PI / 2, title: 'Shared responsibility' })
  kit.terminal({ id: 'hub-zones', zone: 'hub', x: 8.5, z: 3, yaw: -Math.PI / 2, title: 'Campus map' })
  // Internet Gateway: where all outside traffic enters (south edge).
  gatewayArch(kit, { x: 0, z: 46 })
  kit.cable([[1.2, 0.12, 45], [1.2, 0.12, 30], [1.2, 0.12, 12.5]], { zone: 'gateway' })
  kit.anchors.spots.spawn = { x: 0, z: 18 }
}
