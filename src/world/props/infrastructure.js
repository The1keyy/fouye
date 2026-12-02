import {
  AdditiveBlending, BoxGeometry, Color, CylinderGeometry, DoubleSide, Group, IcosahedronGeometry, Mesh, PlaneGeometry,
  ShaderMaterial, TorusGeometry
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { bake } from '../../utils/lowpoly.js'
import { glowKey, PALETTE, ZONE_COLORS } from '../materials.js'

/*
 * Landmark props built from the WorldKit. Static parts go into the batch; moving parts
 * (rings, gate field, door rings) are separate meshes with an update function.
 */

/** The hub's "cloud core": pedestal, three rotating rings, a floating glowing cloud. */
export function cloudCore (kit, { x = 0, z = 0 } = {}) {
  kit.cylinder({ x, z, r: 2.2, rTop: 1.8, h: 0.9, sides: 8, color: PALETTE.panel })
  kit.cylinder({ x, z, y: 0.9, r: 1.5, rTop: 1.2, h: 0.5, sides: 8, color: PALETTE.panelLight, key: 'metal' })
  kit.batch.add(glowKey('hub'), new CylinderGeometry(1.85, 1.85, 0.06, 8), null, [x, 0.92, z], [0, Math.PI / 8, 0])

  const group = new Group()
  group.position.set(x, 4.2, z)
  const ringMaterial = kit.materials.glowHub
  const rings = [2.4, 1.9, 1.45].map((r, i) => {
    const ring = new Mesh(new TorusGeometry(r, 0.07 + i * 0.01, 6, 48), i === 1 ? kit.materials.glowCompute : ringMaterial)
    ring.rotation.set(Math.PI / 2 + i * 0.5, i * 0.7, 0)
    group.add(ring)
    return ring
  })
  // The floating cloud: four puffs merged into ONE mesh (one draw call; they only move together).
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
  kit.light(x, 4.2, z, ZONE_COLORS.hub, undefined, 22)
  kit.anchors.nodes.cloudCore = { x, y: 4.2, z }
}

/** Load balancer: a tall hexagonal tower with glowing bands and a beacon. */
export function loadBalancer (kit, { x, z }) {
  kit.cylinder({ x, z, r: 1.6, rTop: 1.3, h: 6.5, sides: 6, color: PALETTE.panel })
  for (const y of [1.6, 3.2, 4.8]) kit.batch.add('glowCompute', new CylinderGeometry(1.48 - y * 0.03, 1.5 - y * 0.03, 0.12, 6), null, [x, y, z], [0, Math.PI / 6, 0])
  kit.batch.add('metal', new CylinderGeometry(0.7, 1.1, 0.8, 6), PALETTE.metal, [x, 6.9, z], [0, Math.PI / 6, 0])
  kit.batch.add('glowCompute', new IcosahedronGeometry(0.45, 0), null, [x, 7.6, z])
  kit.anchors.lights.loadBalancer = kit.light(x, 7.2, z, ZONE_COLORS.compute, undefined, 16)
  kit.anchors.nodes.loadBalancer = { x, y: 3, z }
}

/** Database: stacked silo cylinders with glowing rings (inside the private subnet). */
export function databaseSilo (kit, { x, z, id }) {
  kit.cylinder({ x, z, r: 1.4, h: 3.6, sides: 10, color: PALETTE.panelLight })
  for (const y of [0.9, 1.8, 2.7]) kit.batch.add('glowCompute', new CylinderGeometry(1.43, 1.43, 0.08, 10), null, [x, y, z])
  kit.batch.add('metal', new CylinderGeometry(1.0, 1.4, 0.5, 10), PALETTE.metal, [x, 3.85, z])
  kit.anchors.nodes[id] = { x, y: 2, z }
}

/** Object storage: a jumpable stack of "bucket" crates (0.6 m and 1.0 m tiers). */
export function storageStack (kit, { x, z }) {
  kit.block({ x, z, w: 3, h: 0.6, d: 3, color: PALETTE.panel })
  kit.block({ x: x + 0.4, z: z - 0.3, w: 1.8, h: 1.0, d: 1.8, y: 0.6, color: PALETTE.panelLight })
  kit.batch.add('glowCompute', new BoxGeometry(3.05, 0.05, 3.05), null, [x, 0.6, z])
  kit.batch.add('glowCompute', new BoxGeometry(1.85, 0.05, 1.85), null, [x + 0.4, 1.6, z - 0.3])
  kit.anchors.nodes.storage = { x, y: 1, z }
}

/**
 * Firewall gate: two pylons and an animated energy field between them (not solid: players walk
 * through; packets will be filtered here in Phase 8).
 *
 * CG CONCEPT: Animated shader + additive blending.
 * The field is a transparent plane whose fragment shader scrolls horizontal bands and a hexagon-like
 * grid with `time`. Additive blending (src + dst) makes it glow over whatever is behind it.
 */
export function firewallGate (kit, { x, z, width = 6, height = 4.2, yaw = Math.PI / 2 }) {
  const half = width / 2
  const dx = Math.cos(yaw) * half
  const dz = -Math.sin(yaw) * half
  for (const s of [-1, 1]) {
    kit.block({ x: x + dx * s, z: z + dz * s, w: 0.8, h: height + 0.6, d: 0.8, color: PALETTE.trim, key: 'metal' })
    kit.batch.add('glowSecurity', new BoxGeometry(0.84, 0.12, 0.84), null, [x + dx * s, height + 0.65, z + dz * s])
    kit.batch.add('glowSecurity', new BoxGeometry(0.12, height, 0.84), null, [x + dx * s * 0.88, height / 2, z + dz * s * 0.88], [0, yaw, 0])
  }
  kit.batch.add('metal', new BoxGeometry(width + 0.8, 0.35, 0.6), PALETTE.metalDark, [x, height + 0.4, z], [0, yaw + Math.PI / 2, 0])
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: { time: { value: 0 }, color: { value: new Color(ZONE_COLORS.security) } },
    vertexShader: 'varying vec2 vUv; void main () { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform float time;
      uniform vec3 color;
      varying vec2 vUv;
      void main () {
        float bands = 0.5 + 0.5 * sin(vUv.y * 40.0 - time * 3.0);
        vec2 g = abs(fract(vUv * vec2(10.0, 7.0) + vec2(0.0, time * 0.2)) - 0.5);
        float grid = smoothstep(0.46, 0.5, max(g.x, g.y));
        float edge = smoothstep(0.35, 0.5, abs(vUv.x - 0.5)) + smoothstep(0.4, 0.5, abs(vUv.y - 0.5));
        float a = 0.08 + 0.12 * bands + 0.45 * grid + 0.4 * edge;
        gl_FragColor = vec4(color * a * 1.6, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const field = new Mesh(new PlaneGeometry(width - 0.8, height), material)
  field.position.set(x, height / 2, z)
  field.rotation.y = yaw
  field.name = 'firewall-field'
  kit.addObject(field, (dt, elapsed) => { material.uniforms.time.value = elapsed })
  kit.light(x, height, z, ZONE_COLORS.security, undefined, 18)
  kit.anchors.nodes.firewallGate = { x, y: height / 2, z }
}

/** Watch tower: thin pillar with a blinking red beacon. */
export function watchTower (kit, { x, z }) {
  kit.cylinder({ x, z, r: 0.55, rTop: 0.35, h: 7, sides: 6, color: PALETTE.trim, key: 'metal' })
  kit.batch.add('structure', new BoxGeometry(1.6, 0.6, 1.6), PALETTE.panel, [x, 7.3, z])
  const beacon = new Mesh(new IcosahedronGeometry(0.32, 0), kit.materials.glowSecurity)
  beacon.position.set(x, 7.9, z)
  kit.addObject(beacon, (dt, elapsed) => { beacon.visible = Math.sin(elapsed * 4 + x) > -0.3 })
}

/**
 * Vault door set into a wall facing +Z: frame (static), and a movable round door "leaf" carrying a glowing
 * ring and spinning spokes. Phase 9 (VaultDoorFX) slides the leaf open or shakes it; each door has its own
 * ring/spoke material so one door can flash green/red without recoloring the others.
 */
export function vaultDoor (kit, { x, z, id }) {
  kit.batch.add('metal', new BoxGeometry(3.6, 4.2, 0.5), PALETTE.metalDark, [x, 2.1, z + 0.1])
  // The leaf: disc + hub merged into one vertex-colored mesh (one draw call per door), in a group that also
  // holds the ring and spokes, so they all move together.
  const leaf = new Group()
  leaf.position.set(x, 2.0, z + 0.4)
  leaf.name = `vault-leaf-${id}`
  const discParts = [
    bake(new CylinderGeometry(1.45, 1.45, 0.35, 16), PALETTE.metal, [0, 0, 0], [Math.PI / 2, 0, 0]),
    bake(new CylinderGeometry(0.3, 0.3, 0.2, 8), PALETTE.trim, [0, 0, 0.25], [Math.PI / 2, 0, 0])
  ]
  const disc = new Mesh(mergeGeometries(discParts), kit.materials.metal)
  discParts.forEach((g) => g.dispose())
  disc.castShadow = disc.receiveShadow = true
  const glow = kit.materials.glowIdentity.clone()
  const ring = new Mesh(new TorusGeometry(1.25, 0.06, 6, 32), glow)
  ring.position.set(0, 0, 0.2)
  // Six glowing spokes merged into one mesh that spins as a unit.
  const parts = []
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    parts.push(bake(new BoxGeometry(0.08, 1.0, 0.06), null, [Math.sin(a) * 0.65, Math.cos(a) * 0.65, 0], [0, 0, -a]))
  }
  const spokes = new Mesh(mergeGeometries(parts), glow.clone())
  parts.forEach((g) => g.dispose())
  spokes.position.copy(ring.position)
  leaf.add(disc, ring, spokes)
  kit.addObject(leaf, (dt) => { spokes.rotation.z += dt * 0.3 })
  kit.anchors.nodes[id] = { x, y: 2, z: z + 1.2 }
  kit.anchors.doors.push({ id, x, z: z + 1.2, leaf, ring, spokes })
}

/** Internet gateway arch at the campus edge (walk under it). */
export function gatewayArch (kit, { x, z }) {
  for (const s of [-1, 1]) {
    kit.block({ x: x + s * 5, z, w: 1.4, h: 8, d: 1.4, color: PALETTE.panel })
    kit.batch.add('glowGateway', new BoxGeometry(0.15, 7, 1.45), null, [x + s * 4.28, 4, z])
  }
  kit.batch.add('structure', new BoxGeometry(11.6, 1.3, 1.6), PALETTE.panelLight, [x, 8.6, z])
  kit.batch.add('glowGateway', new BoxGeometry(9.4, 0.25, 1.65), null, [x, 8.1, z])
  // Not solid at the top (the lintel is out of reach), so no collider beyond the pillars.
  kit.anchors.lights.gateway = kit.light(x, 7, z - 1, ZONE_COLORS.gateway, undefined, 18)
  kit.anchors.nodes.gateway = { x, y: 4, z }
}
