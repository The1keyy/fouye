import { BoxGeometry, IcosahedronGeometry } from 'three'
import { PALETTE } from '../materials.js'
import { vaultDoor } from '../props/infrastructure.js'

/** Identity vault (north, purple): vault building with three doors, badge readers, IAM console. */
export function buildIdentity (kit) {
  for (const [x1, z1, x2, z2] of [[-17, -58, -17, -24], [17, -58, 17, -24], [-17, -58, 17, -58]]) kit.floorStrip({ x1, z1, x2, z2, zone: 'identity', width: 0.14 })

  // Vault building (front face at z = −50).
  kit.block({ x: 0, z: -53, w: 26, h: 7.5, d: 6, color: PALETTE.panel })
  kit.block({ x: 0, z: -53, y: 7.5, w: 22, h: 1.2, d: 4.5, color: PALETTE.panelLight, key: 'metal' })
  kit.batch.add('glowIdentity', new BoxGeometry(26.05, 0.12, 6.05), null, [0, 7.4, -53])
  kit.batch.add('glowIdentity', new IcosahedronGeometry(0.7, 0), null, [0, 6.2, -49.9]) // keystone emblem
  const doors = []
  for (const [i, x] of [[0, -8], [1, 0], [2, 8]]) {
    vaultDoor(kit, { x, z: -50.35, id: `vault${i}` })
    kit.block({ x: x + 2.4, z: -48.2, w: 0.32, h: 1.2, d: 0.32, color: PALETTE.trim, key: 'metal' }) // badge reader
    kit.batch.add('glowIdentity', new BoxGeometry(0.22, 0.28, 0.34), null, [x + 2.4, 1.05, -48.2])
    doors.push(kit.anchors.nodes[`vault${i}`])
  }
  kit.anchors.nodes.vaultDoors = doors
  for (const x of [-12, 12]) kit.cylinder({ x, z: -46, r: 0.6, h: 6, sides: 8, color: PALETTE.panelLight })
  kit.light(0, 6, -46, 0xb26bff, undefined, 20)

  kit.terminal({ id: 'identity-iam', zone: 'identity', x: 0, z: -40, yaw: 0, title: 'IAM console' })
  kit.terminal({ id: 'identity-users', zone: 'identity', x: -8, z: -37, yaw: 0.3, title: 'Users, roles and policies' })
  kit.terminal({ id: 'identity-least', zone: 'identity', x: 8, z: -37, yaw: -0.3, title: 'Least privilege' })
  kit.terminal({ id: 'identity-mfa', zone: 'identity', x: 13, z: -44, yaw: -Math.PI / 2, title: 'Authentication & MFA' })
}
