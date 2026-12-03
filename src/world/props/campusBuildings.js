import { BoxGeometry, Color, CylinderGeometry, Mesh, PlaneGeometry, ShaderMaterial, UniformsLib, UniformsUtils } from 'three'
import { PALETTE } from '../materials.js'
import { tree } from './campusLandscape.js'

/**
 * Campus architecture and waterfront (Phase 11E, DESIGN_SYSTEM §5b). Corners only: nothing stands on a zone
 * axis, so every zone keeps its line of sight to the Beacon.
 *  - academic buildings: brick-toned ground floor, blue-glass curtain wall with mullions, floor slabs and a soft
 *    band of window light per floor, a rooftop parapet with plant rooms, an entrance canopy facing the hub;
 *  - the Harborwalk (south-east): water with a light wave shader, a granite quay, a boardwalk with railing,
 *    benches, lamps and a small Overlook pier.
 * Static parts are batched with existing materials; the water is the one extra mesh (1 draw call).
 */
export const BUILDINGS = [
  // [x0, z0, x1, z1, floors, entrance side] — University Hall–like (4 floors), Campus Center–like, a third hall.
  { x0: -52, z0: 27, x1: -30, z1: 39, floors: 4, door: 'east' },
  { x0: 30, z0: -44, x1: 52, z1: -27, floors: 3, door: 'west' },
  { x0: -50, z0: -50, x1: -31, z1: -32, floors: 3, door: 'east' }
]
export const HARBOR = { x0: 26, z0: 34, x1: 58.8, z1: 58.8, walk: 3.2 }

const BRICK = 0x6a3a30
const GLASS = 0x3b5f99
const SLAB = 0x52627f
const ROOF = 0x252d40
const WOOD = 0x6b4a33
const GRANITE = 0x5b6170
const FLOOR_H = 3.6

export function campusBuildings (kit) {
  for (const b of BUILDINGS) academicBuilding(kit, b)
  harborwalk(kit)
}

function academicBuilding (kit, { x0, z0, x1, z1, floors, door }) {
  const w = x1 - x0
  const d = z1 - z0
  const cx = (x0 + x1) / 2
  const cz = (z0 + z1) / 2
  const H = floors * FLOOR_H
  // Ground floor: brick; upper floors: blue glass (the metal material gives the glass a reflective sheen).
  kit.batch.add('structure', new BoxGeometry(w, FLOOR_H, d), BRICK, [cx, FLOOR_H / 2, cz])
  kit.batch.add('metal', new BoxGeometry(w - 0.3, H - FLOOR_H, d - 0.3), GLASS, [cx, FLOOR_H + (H - FLOOR_H) / 2, cz])
  // Floor slabs (slightly proud of the facade) and a band of window light per upper floor.
  for (let f = 1; f <= floors; f++) {
    const y = f * FLOOR_H
    kit.batch.add('structure', new BoxGeometry(w + 0.3, 0.22, d + 0.3), SLAB, [cx, y, cz])
    if (f < floors) {
      const ly = y + FLOOR_H * 0.55
      kit.batch.add('glowNeutral', new BoxGeometry(w - 0.2, 0.12, d + 0.02 - 0.3), null, [cx, ly, cz])
      kit.batch.add('glowNeutral', new BoxGeometry(w + 0.02 - 0.3, 0.12, d - 0.2), null, [cx, ly, cz])
    }
  }
  // Vertical mullions every ~2.4 m on all four faces (upper floors).
  for (const [len, axis] of [[w, 'x'], [d, 'z']]) {
    const n = Math.max(2, Math.round(len / 2.4))
    for (let i = 0; i <= n; i++) {
      const t = -len / 2 + (len * i) / n
      for (const side of [-1, 1]) {
        const px = axis === 'x' ? cx + t : cx + side * (w / 2 - 0.12)
        const pz = axis === 'x' ? cz + side * (d / 2 - 0.12) : cz + t
        kit.batch.add('metal', new BoxGeometry(axis === 'x' ? 0.14 : 0.2, H - FLOOR_H, axis === 'x' ? 0.2 : 0.14), PALETTE.metalDark, [px, FLOOR_H + (H - FLOOR_H) / 2, pz])
      }
    }
  }
  // Roof: parapet + two plant rooms; a blue light line on the parapet (campus color).
  kit.batch.add('structure', new BoxGeometry(w + 0.3, 0.7, d + 0.3), ROOF, [cx, H + 0.35, cz])
  kit.batch.add('glowBeacon', new BoxGeometry(w + 0.34, 0.06, d + 0.34), null, [cx, H + 0.72, cz])
  kit.batch.add('structure', new BoxGeometry(w * 0.25, 1.8, d * 0.35), PALETTE.panel, [cx - w * 0.2, H + 1.6, cz])
  kit.batch.add('structure', new BoxGeometry(w * 0.15, 1.4, d * 0.25), PALETTE.panel, [cx + w * 0.25, H + 1.4, cz + d * 0.1])
  // Entrance: dark glass doors framed by a campus-blue light, under a canopy, on the side facing the hub.
  const ex = door === 'east' ? x1 : x0
  const s = door === 'east' ? 1 : -1
  kit.batch.add('metal', new BoxGeometry(0.06, 2.4, 3.2), GLASS, [ex + s * 0.03, 1.2, cz])
  for (const dz of [-1.65, 1.65]) kit.batch.add('glowBeacon', new BoxGeometry(0.08, 2.5, 0.1), null, [ex + s * 0.05, 1.25, cz + dz])
  kit.batch.add('glowBeacon', new BoxGeometry(0.08, 0.1, 3.4), null, [ex + s * 0.05, 2.5, cz])
  kit.batch.add('structure', new BoxGeometry(1.8, 0.2, 5), SLAB, [ex + s * 0.9, 3.0, cz])
  kit.solid(x0, 0, z0, x1, H + 3, z1)
  // A few trees along the entrance side.
  for (const dz of [-d * 0.32, d * 0.32]) tree(kit, ex + s * 3.2, cz + dz, 1)
}

/** The Harborwalk: quay, boardwalk, railing, benches, lamps, an Overlook pier, and the water. */
function harborwalk (kit) {
  const { x0, z0, x1, z1, walk } = HARBOR
  // Boardwalk along the north and west sides of the water (just above the floor: walkable).
  kit.batch.add('structure', new BoxGeometry(x1 - x0 + walk, 0.08, walk), WOOD, [(x0 + x1 - walk) / 2, 0.04, z0 - walk / 2])
  kit.batch.add('structure', new BoxGeometry(walk, 0.08, z1 - z0), WOOD, [x0 - walk / 2, 0.04, (z0 + z1) / 2])
  // Granite quay blocks at the water's edge with a railing on top (gap for the Overlook pier at x 39–45).
  const [p0, p1, pLen] = [39, 45, 7] // pier
  for (const [a, b] of [[x0, p0], [p1, x1]]) {
    kit.batch.add('structure', new BoxGeometry(b - a, 0.45, 0.6), GRANITE, [(a + b) / 2, 0.225, z0 + 0.3])
    kit.railing({ x1: a + 0.3, z1: z0 + 0.3, x2: b - 0.2, z2: z0 + 0.3, zone: 'beacon' })
  }
  kit.batch.add('structure', new BoxGeometry(0.6, 0.45, z1 - z0), GRANITE, [x0 + 0.3, 0.225, (z0 + z1) / 2])
  kit.railing({ x1: x0 + 0.3, z1: z0 + 0.3, x2: x0 + 0.3, z2: z1 - 0.2, zone: 'beacon' })
  // The water itself can't be walked on (the camera may pass over it): everything except the pier.
  kit.solid(x0, -1, z0, p0, 1.05, z1, false)
  kit.solid(p1, -1, z0, x1, 1.05, z1, false)
  kit.solid(p0, -1, z0 + pLen, p1, 1.05, z1, false)
  // The Overlook: a low pier deck (a 0.25 m step) into the water, railed on three sides.
  kit.block({ x: (p0 + p1) / 2, z: z0 + pLen / 2, w: p1 - p0, h: 0.25, d: pLen, color: WOOD })
  kit.railing({ x1: p0, z1: z0 + 0.3, x2: p0, z2: z0 + pLen, zone: 'beacon' })
  kit.railing({ x1: p1, z1: z0 + 0.3, x2: p1, z2: z0 + pLen, zone: 'beacon' })
  kit.railing({ x1: p0, z1: z0 + pLen, x2: p1, z2: z0 + pLen, zone: 'beacon' })
  // Benches facing the water and lamps along the boardwalk.
  for (const x of [30, 35, 50, 55]) {
    kit.batch.add('structure', new BoxGeometry(2.2, 0.08, 0.5), WOOD, [x, 0.46, z0 - 1.6])
    kit.batch.add('structure', new BoxGeometry(2.2, 0.5, 0.07), WOOD, [x, 0.78, z0 - 1.88])
    kit.solid(x - 1.1, 0, z0 - 1.9, x + 1.1, 1.05, z0 - 1.35)
  }
  for (const x of [28, 33, 38, 48, 53, 57.5]) {
    kit.batch.add('metal', new CylinderGeometry(0.06, 0.09, 3.4, 6), PALETTE.metal, [x, 1.7, z0 - walk + 0.3])
    kit.batch.add('glowNeutral', new CylinderGeometry(0.22, 0.22, 0.08, 8), null, [x, 3.37, z0 - walk + 0.3])
    kit.solid(x - 0.1, 0, z0 - walk + 0.2, x + 0.1, 3.4, z0 - walk + 0.4)
  }
  // Water (fogged wave shader, one draw call), just above the floor tiles inside the quay.
  const water = new Mesh(new PlaneGeometry(x1 - x0 - 0.6, z1 - z0 - 0.6, 1, 1), waterMaterial())
  water.rotation.x = -Math.PI / 2
  water.position.set((x0 + x1 + 0.6) / 2, 0.03, (z0 + z1 + 0.6) / 2)
  water.name = 'harbor-water'
  water.receiveShadow = false
  kit.addObject(water, (dt, elapsed) => { water.material.uniforms.time.value = elapsed })
  kit.anchors.spots.harborwalk = { x: 42, z: z0 - 1.6 }
}

/**
 * CG CONCEPT: Procedural water in a fragment shader.
 * Two crossing sine waves (in world-space x/z) blend a deep and a lighter blue; a third wave field, bent by a
 * slower one, adds thin wavy glints where it peaks. No textures: everything is computed per pixel from position and time. Three's
 * fog chunks are included so the water fades into the horizon like the rest of the campus.
 */
function waterMaterial () {
  return new ShaderMaterial({
    fog: true,
    uniforms: UniformsUtils.merge([UniformsLib.fog, {
      time: { value: 0 },
      deep: { value: new Color(0x06203f) },
      shallow: { value: new Color(0x0f4a86) },
      glint: { value: new Color(0x6fb6ff) }
    }]),
    vertexShader: /* glsl */`
      #include <fog_pars_vertex>
      varying vec2 vP;
      void main () {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vP = world.xz;
        vec4 mvPosition = viewMatrix * world;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <fog_pars_fragment>
      uniform float time;
      uniform vec3 deep;
      uniform vec3 shallow;
      uniform vec3 glint;
      varying vec2 vP;
      void main () {
        float w = 0.5 + 0.25 * sin(vP.x * 0.55 + time * 0.6) + 0.25 * sin(vP.y * 0.8 - time * 0.45 + vP.x * 0.2);
        // Glints: thin wavy lines (a wave field bent by a slower wave), like moonlight on small chop.
        float r = sin(vP.x * 1.1 + 2.2 * sin(vP.y * 0.6 + time * 0.5) + time * 1.3);
        vec3 col = mix(deep, shallow, w) + glint * smoothstep(0.93, 1.0, r) * 0.22 * (0.6 + 0.4 * sin(vP.y * 0.9 - time));
        gl_FragColor = vec4(col, 1.0);
        #include <fog_fragment>
      }`
  })
}
