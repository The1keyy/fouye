/**
 * Shared pictograms (Phase 11C): one source for the 3D signs (drawn on canvas with Path2D) and the HTML
 * HUD (inline SVG). Each icon is SVG path data on a 24 × 24 grid, drawn as a 2-unit round stroke, so a
 * sign, the zone banner and a waypoint marker show the SAME shape for the same thing (consistency;
 * meaning never relies on color alone, DESIGN_SYSTEM §2.1). All drawn for FOUYE: no icon font or library.
 */
export const ICONS = {
  hub: 'M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.1 4.5 4.5 0 0 0 7 18z',
  plaza: 'M12 2.5l2 3.5h-4zM10 6h4l1.2 14H8.8zM5.5 20.5h13M4 8l2.5 1M20 8l-2.5 1M5 4l2.5 2M19 4l-2.5 2',
  compute: 'M7 7h10v10H7zM10 10h4v4h-4zM9.5 3v4M14.5 3v4M9.5 17v4M14.5 17v4M3 9.5h4M3 14.5h4M17 9.5h4M17 14.5h4',
  security: 'M12 3l8 3v6c0 4.6-3.4 8-8 9-4.6-1-8-4.4-8-9V6z',
  identity: 'M14.5 3.5a5.5 5.5 0 1 1-4.7 8.4L3.5 18.2V21h3v-2h2v-2h2l1.3-1.3a5.5 5.5 0 0 1 2.7-12.2zM16.2 7.8h.01',
  gateway: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.4 2.6 3.7 5.6 3.7 9s-1.3 6.4-3.7 9c-2.4-2.6-3.7-5.6-3.7-9s1.3-6.4 3.7-9z',
  server: 'M4 4h16v6H4zM4 14h16v6H4zM7.5 7h.01M7.5 17h.01M11 7h5M11 17h5',
  loadBalancer: 'M12 3v6M12 9l-6.5 6v5M12 9l6.5 6v5M12 9v11M9.5 5.5L12 3l2.5 2.5',
  database: 'M5 6c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3zM5 6v12c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3',
  storage: 'M4 7.5l8-4 8 4v9l-8 4-8-4zM4 7.5l8 4 8-4M12 11.5v9',
  publicSubnet: 'M10 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M3 19a2 2 0 1 0 4 0 2 2 0 1 0-4 0M17 19a2 2 0 1 0 4 0 2 2 0 1 0-4 0M12 7v5M12 12l-6 5.3M12 12l6 5.3',
  privateSubnet: 'M6 11h12v9.5H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2.5',
  firewall: 'M3 5h18v14H3zM3 9.7h18M3 14.3h18M9 5v4.7M15 5v4.7M6 9.7v4.6M12 9.7v4.6M18 9.7v4.6M9 14.3V19M15 14.3V19',
  iam: 'M5 4h14v17H5zM9.5 4V2.5h5V4M9.8 10a2.2 2.2 0 1 0 4.4 0 2.2 2.2 0 1 0-4.4 0M8 17.5c.7-2 2.2-3 4-3s3.3 1 4 3',
  app: 'M3 5h18v14H3zM3 9h18M6 7h.01M9 7h.01',
  terminal: 'M4 4h16v11H4zM9 20.5h6M12 15v5.5M7.5 8l2.5 2-2.5 2M12 12h4',
  arrow: 'M12 20V5M5.5 11.5L12 5l6.5 6.5',
  pin: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11zM9.5 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
  flag: 'M5 21V4M5 4h11.5l-2.2 4 2.2 4H5',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  soundOff: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4zM16 9.5l5 5M21 9.5l-5 5', // Phase 12: muted (speaker + cross)
  wave: 'M3 9.5c2.2 0 2.2-2.5 4.5-2.5S9.8 9.5 12 9.5s2.2-2.5 4.5-2.5S18.8 9.5 21 9.5M3 16c2.2 0 2.2-2.5 4.5-2.5S9.8 16 12 16s2.2-2.5 4.5-2.5S18.8 16 21 16'
}

/**
 * Inline SVG element for an icon (HTML HUD). Decorative: hidden from assistive tech, the text beside it
 * carries the meaning.
 * @param {keyof ICONS} name
 * @param {string} [className]
 */
export function iconSvg (name, className = 'fy-icon') {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('class', className)
  svg.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS(ns, 'path')
  path.setAttribute('d', ICONS[name] ?? ICONS.pin)
  svg.append(path)
  return svg
}

/**
 * Draws an icon on a 2D canvas context (3D signs).
 * @param {CanvasRenderingContext2D} ctx
 * @param {keyof ICONS} name
 * @param {number} x left (px)
 * @param {number} y top (px)
 * @param {number} size edge length (px)
 * @param {string} color stroke color
 * @param {number} [rotation] radians, about the icon center (arrows)
 */
export function drawIcon (ctx, name, x, y, size, color, rotation = 0) {
  ctx.save()
  ctx.translate(x + size / 2, y + size / 2)
  if (rotation) ctx.rotate(rotation)
  ctx.scale(size / 24, size / 24)
  ctx.translate(-12, -12)
  ctx.strokeStyle = color
  ctx.lineWidth = 2.1
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke(new Path2D(ICONS[name] ?? ICONS.pin))
  ctx.restore()
}
