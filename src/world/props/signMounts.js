import { BoxGeometry } from 'three'
import { glowKey, PALETTE } from '../materials.js'

/** Housing depth per mount (m): the text faces sit just in front of / behind it. */
export const HOUSING_DEPTH = { kiosk: 0.3, default: 0.14 }
const POST = 0.28 // post cross-section (m)

/**
 * Builds the physical part of every sign (Phase 11C): housings, posts, kiosks and gantries go into the
 * static batch (no extra draw calls) and register colliders like every other prop. The text faces are
 * drawn separately by visuals/SignRenderer.js (one canvas atlas, one draw call).
 *
 * Mounts: `kiosk` (a slab from the floor to the panel top), `pylon` (a post at each panel end), `gantry` (two
 * posts `span` apart and a beam: an arch over the path), `posts` (two short posts under the panel ends),
 * `none` (fixed to an existing object: housing only).
 *
 * @param {import('./WorldKit.js').WorldKit} kit
 * @param {typeof import('../../content/signage.js').SIGNS} signs
 */
export function buildSignMounts (kit, signs) {
  for (const s of signs) {
    const [x, y, z] = s.at
    const [w, h] = s.size
    const zone = s.front.zone
    const ax = Math.cos(s.yaw) // panel's local x axis on the floor (face normal = (sin yaw, cos yaw))
    const az = -Math.sin(s.yaw)
    const top = y + h / 2
    const bottom = y - h / 2
    const depth = s.mount === 'kiosk' ? HOUSING_DEPTH.kiosk : HOUSING_DEPTH.default
    const rot = [0, s.yaw, 0]

    if (s.mount === 'kiosk') {
      // A free-standing slab (axis-aligned yaw only, so its collider matches).
      kit.batch.add('structure', new BoxGeometry(w + 0.24, top + 0.12, depth), PALETTE.panel, [x, (top + 0.12) / 2, z], rot)
      kit.batch.add('metal', new BoxGeometry(w + 0.5, 0.18, depth + 0.3), PALETTE.metal, [x, 0.09, z], rot)
      const hw = Math.abs(ax) * (w / 2 + 0.25) + Math.abs(az) * (depth / 2 + 0.15)
      const hd = Math.abs(az) * (w / 2 + 0.25) + Math.abs(ax) * (depth / 2 + 0.15)
      kit.solid(x - hw, 0, z - hd, x + hw, top + 0.12, z + hd)
    } else {
      kit.batch.add('structure', new BoxGeometry(w + 0.12, h + 0.12, depth), PALETTE.trim, [x, y, z], rot)
      // A back face across a thick object (the gateway lintel, the firewall crossbar) gets its own housing.
      if (s.back && s.depthOffset) {
        const nx = Math.sin(s.yaw)
        const nz = Math.cos(s.yaw)
        kit.batch.add('structure', new BoxGeometry(w + 0.12, h + 0.12, depth), PALETTE.trim, [x - nx * s.depthOffset, y, z - nz * s.depthOffset], rot)
      }
    }
    if (s.mount === 'pylon') {
      // Two slim posts at the panel ends (a center post would cut through the text on two-sided panels).
      for (const k of [-1, 1]) post(kit, x + ax * (w / 2 + 0.1) * k, z + az * (w / 2 + 0.1) * k, top + 0.15, 0.18)
    }
    // Solid panels (axis-aligned yaws): eye-level pylon signs (nobody walks through a sign) and every overhead
    // panel (bottom ≥ 2 m), so the third-person camera stops in front of it instead of looking through it from
    // behind (11C acceptance finding). Walking under them is unaffected (player 1.8 m). Plates fixed to a
    // machine at head height stay non-solid: the machine's own collider already keeps you clear.
    if (s.mount === 'pylon' || (s.mount !== 'kiosk' && bottom >= 2)) {
      panelSolid(kit, x, z, bottom, top, w, depth, ax, az)
      if (s.back && s.depthOffset) panelSolid(kit, x - Math.sin(s.yaw) * s.depthOffset, z - Math.cos(s.yaw) * s.depthOffset, bottom, top, w, depth, ax, az)
    }
    if (s.mount === 'gantry') {
      const half = s.span / 2
      for (const k of [-1, 1]) post(kit, x + ax * half * k, z + az * half * k, top + 0.3)
      kit.batch.add('metal', new BoxGeometry(s.span + POST, 0.22, POST), PALETTE.metal, [x, top + 0.2, z], rot)
    }
    if (s.mount === 'posts') {
      for (const k of [-1, 1]) post(kit, x + ax * (w / 2 - 0.25) * k, z + az * (w / 2 - 0.25) * k, bottom)
    }
    // Zone-colored light strip along the top edge: districts read from far away (and match the floor paths).
    kit.batch.add(glowKey(zone), new BoxGeometry(w + 0.14, 0.05, depth + 0.02), null, [x, top + 0.085, z], rot)
  }
}

function panelSolid (kit, x, z, bottom, top, w, depth, ax, az) {
  const hw = Math.abs(ax) * (w / 2 + 0.06) + Math.abs(az) * (depth / 2)
  const hd = Math.abs(az) * (w / 2 + 0.06) + Math.abs(ax) * (depth / 2)
  kit.solid(x - hw, bottom - 0.06, z - hd, x + hw, top + 0.06, z + hd)
}

function post (kit, x, z, height, size = POST) {
  kit.batch.add('metal', new BoxGeometry(size, height, size), PALETTE.metal, [x, height / 2, z])
  kit.solid(x - size / 2, 0, z - size / 2, x + size / 2, height, z + size / 2)
}
