import { Color } from 'three'

/**
 * In-world status colors shared by the firewall gate and the vault doors (Phase 11F). One mutable pair of
 * `Color`s, so Settings → Colour vision can switch every effect at once without touching materials.
 * Status is never color alone: allowed packets pass through rings, denied ones shatter; granted doors slide
 * open, denied doors shake under a padlock.
 */
const PALETTES = {
  standard: { allow: 0x39f5b0, deny: 0xff2a1a }, // green / red
  safe: { allow: 0x56b4e9, deny: 0xe69f00 } // Okabe–Ito sky blue / orange: distinct under red-green deficiencies
}

/**
 * Packet colors that change with the palette (11G.6): in the standard colors a successful response (green) and
 * an error response (orange) differ by color alone, and look alike under red-green deficiencies. The safe
 * palette gives them the same sky blue / orange pair as allow / deny, and moves server ↔ database packets to a
 * darker blue so they stay distinct from responses.
 */
const PACKET_SAFE = { response: 0x56b4e9, error: 0xe69f00, data: 0x0072b2 }
let mode = 'standard'

/**
 * A packet type's color in the current palette.
 * @param {string} type PACKET_LOOK key
 * @param {number} base its standard color
 */
export function packetColor (type, base) {
  return mode === 'safe' ? PACKET_SAFE[type] ?? base : base
}

/** The active palette ('standard' | 'safe'), e.g. for HTML legends that must follow it. */
export function paletteMode () {
  return mode
}

/** Live colors (read every frame by the effects). */
export const STATUS_COLORS = { allow: new Color(PALETTES.standard.allow), deny: new Color(PALETTES.standard.deny) }

/**
 * Switches the in-world status palette.
 * @param {'standard'|'safe'} m
 */
export function setStatusPalette (m) {
  const p = PALETTES[m] ?? PALETTES.standard
  mode = PALETTES[m] ? m : 'standard'
  STATUS_COLORS.allow.setHex(p.allow)
  STATUS_COLORS.deny.setHex(p.deny)
}
