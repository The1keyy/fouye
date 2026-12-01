import { BoxGeometry } from 'three'
import { PALETTE } from '../materials.js'
import { firewallGate, watchTower } from '../props/infrastructure.js'

/** Security perimeter (east, red): walls, the firewall gate, a protected app, towers, a quarantine cage. */
export function buildSecurity (kit) {
  for (const [x1, z1, x2, z2] of [[24, -17, 58, -17], [24, 17, 58, 17], [58, -17, 58, 17]]) kit.floorStrip({ x1, z1, x2, z2, zone: 'security', width: 0.14 })

  // Perimeter wall at x = 30 with a 6 m opening for the firewall gate.
  for (const [z1, z2] of [[-16, -3], [3, 16]]) {
    const z = (z1 + z2) / 2
    kit.block({ x: 30, z, w: 0.8, h: 3.2, d: z2 - z1, color: PALETTE.panel })
    kit.batch.add('glowSecurity', new BoxGeometry(0.85, 0.08, z2 - z1), null, [30, 3.2, z])
  }
  firewallGate(kit, { x: 30, z: 0, width: 6, height: 4.2, yaw: Math.PI / 2 })

  // Protected application behind the firewall.
  kit.block({ x: 47, z: 0, w: 8, h: 5, d: 7, color: PALETTE.panel })
  kit.block({ x: 47, z: 0, y: 5, w: 6, h: 1.2, d: 5, color: PALETTE.panelLight, key: 'metal' })
  for (const y of [1.5, 3.2]) kit.batch.add('glowSecurity', new BoxGeometry(8.05, 0.1, 7.05), null, [47, y, 0])
  kit.light(43, 3, 0, 0xff4a3d, undefined, 14)

  watchTower(kit, { x: 35, z: -13 })
  watchTower(kit, { x: 35, z: 13 })
  // Jersey barriers outside the gate (a chicane that slows traffic, not the player).
  for (const [x, z] of [[25, -8.5], [25, 8.5], [21.5, -11.5], [21.5, 11.5]]) kit.block({ x, z, w: 0.7, h: 0.9, d: 2.2, color: PALETTE.panelLight })

  // Quarantine cage (where blocked malware "goes").
  kit.railing({ x1: 50, z1: 9, x2: 55, z2: 9, zone: 'security' })
  kit.railing({ x1: 50, z1: 14, x2: 55, z2: 14, zone: 'security' })
  kit.railing({ x1: 50, z1: 9, x2: 50, z2: 14, zone: 'security' })
  kit.railing({ x1: 55, z1: 9, x2: 55, z2: 14, zone: 'security' })

  kit.terminal({ id: 'security-firewall', zone: 'security', x: 27, z: 5, yaw: -Math.PI / 2, title: 'Firewall console' })
  kit.terminal({ id: 'security-rules', zone: 'security', x: 27, z: -5, yaw: -Math.PI / 2, title: 'How firewall rules work' })
  kit.terminal({ id: 'security-threats', zone: 'security', x: 40, z: -10, yaw: 0, title: 'Common attacks' })
  kit.terminal({ id: 'security-defense', zone: 'security', x: 40, z: 9, yaw: Math.PI, title: 'Defense in depth' })
}
