import { BoxGeometry } from 'three'
import { PALETTE } from '../materials.js'
import { databaseSilo, loadBalancer, storageStack } from '../props/infrastructure.js'

/** Compute (west, cyan): load balancer, web-server rack rows, private subnet with databases, storage, mezzanine. */
export function buildCompute (kit) {
  // Zone border.
  for (const [x1, z1, x2, z2] of [[-58, -17, -24, -17], [-58, 17, -24, 17], [-58, -17, -58, 17]]) kit.floorStrip({ x1, z1, x2, z2, zone: 'compute', width: 0.14 })

  loadBalancer(kit, { x: -27, z: 0 })

  // Web servers: four rows of 8 racks (hot/cold aisles: fronts face the 4.5 m aisles).
  for (const [z, yaw] of [[-9, Math.PI], [-4.5, 0], [4.5, Math.PI], [9, 0]]) {
    for (let i = 0; i < 8; i++) kit.rack({ x: -45 + i, z, yaw })
    kit.solid(-45.5, 0, z - 0.6, -37.5, 2.2, z + 0.6) // one collider per row
    kit.batch.add('metal', new BoxGeometry(8.2, 0.12, 1.3), PALETTE.metal, [-41.5, 2.26, z]) // cable tray on top
  }
  kit.anchors.nodes.webServers = [{ x: -41.5, y: 1.2, z: -6.75 }, { x: -41.5, y: 1.2, z: 6.75 }]
  kit.anchors.lights.webServers = kit.light(-41.5, 3.2, 0, 0x3ee6ff, undefined, 14)

  // Private subnet: fenced enclosure (gap on the east side) with two database silos.
  kit.railing({ x1: -57, z1: -12, x2: -50, z2: -12, zone: 'compute' })
  kit.railing({ x1: -57, z1: 12, x2: -50, z2: 12, zone: 'compute' })
  kit.railing({ x1: -50, z1: -12, x2: -50, z2: -1.5, zone: 'compute' })
  kit.railing({ x1: -50, z1: 1.5, x2: -50, z2: 12, zone: 'compute' })
  databaseSilo(kit, { x: -54, z: -6, id: 'databasePrimary' })
  databaseSilo(kit, { x: -54, z: 6, id: 'databaseReplica' })

  // Cables: load balancer → server aisle; server aisle → private subnet → databases.
  kit.cable([[-25.3, 0.12, 0.6], [-31, 0.12, 0.6], [-37, 0.12, 0.6]])
  kit.cable([[-46, 0.12, 0.6], [-49, 0.12, 0.6], [-52, 0.12, -3], [-53, 0.12, -4.6]])
  kit.cable([[-49, 0.12, 0.8], [-52, 0.12, 3], [-53, 0.12, 4.6]])
  kit.cable([[-12, 0.12, 1.2], [-20, 0.12, 1.2], [-25.6, 0.12, 1.2]])

  // Object storage (jumpable crates) and a mezzanine with stairs (1 m platform).
  storageStack(kit, { x: -32, z: -12 })
  kit.block({ x: -33, z: 12.5, w: 6, h: 1.0, d: 4, color: PALETTE.panel })
  kit.floorStrip({ x1: -36, z1: 10.5, x2: -30, z2: 10.5, zone: 'compute', y: 1.012 })
  kit.stairs({ x: -33, z: 8, width: 2, height: 1.0, dir: [0, 1] })

  kit.terminal({ id: 'compute-lb', zone: 'compute', x: -29.5, z: 4, yaw: Math.PI / 2, title: 'Load balancers' })
  kit.terminal({ id: 'compute-servers', zone: 'compute', x: -35.5, z: -1.5, yaw: Math.PI / 2, title: 'Web servers & scaling' })
  kit.terminal({ id: 'compute-db', zone: 'compute', x: -48, z: 2.5, yaw: Math.PI / 2, title: 'Databases & private subnets' })
  kit.terminal({ id: 'compute-storage', zone: 'compute', x: -29.5, z: -9, yaw: Math.PI / 2, title: 'Object storage' })
}

