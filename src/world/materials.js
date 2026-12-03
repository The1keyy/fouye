import { Color, MeshBasicMaterial, MeshStandardMaterial } from 'three'

/**
 * Zone accent colors (sRGB). Color always carries meaning in FOUYE (GAME_DESIGN §8).
 */
export const ZONE_COLORS = {
  hub: 0x39f5b0, // green-cyan
  compute: 0x3ee6ff, // cyan
  security: 0xff4a3d, // red-orange
  identity: 0xb26bff, // purple
  gateway: 0xffc24a, // amber
  neutral: 0xd8e6ff, // cool white
  beacon: 0x2f7bff // campus blue (Phase 11E Beacon monument; FOUYE's own blue, not an official brand color)
}

/** Surface palette for vertex-colored structure (sRGB). */
export const PALETTE = {
  slab: 0x232b3c,
  panel: 0x34405a,
  panelLight: 0x4d5d7e,
  trim: 0x161b26,
  rock: 0x1d1a26,
  rockLight: 0x2c2838,
  metalDark: 0x2a2f3a,
  metal: 0x5a6378,
  rack: 0x2a3247,
  glass: 0x7fa6d9,
  beaconBlue: 0x1f56c4, // monument fins and lantern crown (Phase 11E)
  beaconDeep: 0x173b7d // monument pedestal
}

/**
 * Shared world materials. Every static mesh uses one of these, so the renderer compiles few
 * shader programs and the static batch can merge all geometry per material.
 *
 * CG CONCEPT: Material sharing and emissive "neon".
 *  - `structure` / `metal`: PBR (MeshStandardMaterial), flat-shaded low-poly, per-vertex colors so
 *    one material covers every shade of panel.
 *  - `glow*`: unlit MeshBasicMaterial whose color is scaled ABOVE 1.0 (HDR). Tone mapping keeps it
 *    from clipping, and the bloom pass (4.7) picks up those >1 values as glowing halos. Their
 *    intensity is animated per frame for slow "breathing" lights.
 *
 * @returns {{ materials: Record<string, import('three').Material>, glow: Record<string, { material: MeshBasicMaterial, base: Color, intensity: number }> }}
 */
export function createWorldMaterials () {
  const materials = {
    structure: new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.74, metalness: 0.12 }),
    metal: new MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.36, metalness: 0.8 }),
    // Instanced server racks (InstancedMesh: no vertex colors needed, one shared color).
    rack: new MeshStandardMaterial({ color: PALETTE.rack, flatShading: true, roughness: 0.45, metalness: 0.65 })
  }
  const glow = {}
  for (const [zone, hex] of Object.entries(ZONE_COLORS)) {
    const key = glowKey(zone)
    // Just above 1.0: bloom picks it up without washing out. Amber reads brighter to the eye, so it's lower.
    const intensity = zone === 'neutral' ? 1.1 : zone === 'gateway' ? 0.95 : 1.35
    const material = new MeshBasicMaterial({ color: new Color(hex).multiplyScalar(intensity) })
    materials[key] = material
    glow[key] = { material, base: new Color(hex), intensity }
  }
  // Server-rack light strips: white HDR base, tinted per instance (instanceColor), so each rack light can
  // show a status color (cyan = serving, dim = idle/off, red = failed) in one draw call. Breathes like the rest.
  const rackLight = new MeshBasicMaterial({ color: new Color(0xffffff).multiplyScalar(1.35) })
  materials.rackLight = rackLight
  glow.rackLight = { material: rackLight, base: new Color(0xffffff), intensity: 1.35 }
  return { materials, glow }
}

/** Material key for a zone's glow material, e.g. glowKey('compute') → 'glowCompute'. */
export function glowKey (zone) {
  return 'glow' + zone[0].toUpperCase() + zone.slice(1)
}
