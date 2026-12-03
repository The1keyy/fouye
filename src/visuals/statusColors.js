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

/** Live colors (read every frame by the effects). */
export const STATUS_COLORS = { allow: new Color(PALETTES.standard.allow), deny: new Color(PALETTES.standard.deny) }

/**
 * Switches the in-world status palette.
 * @param {'standard'|'safe'} mode
 */
export function setStatusPalette (mode) {
  const p = PALETTES[mode] ?? PALETTES.standard
  STATUS_COLORS.allow.setHex(p.allow)
  STATUS_COLORS.deny.setHex(p.deny)
}
