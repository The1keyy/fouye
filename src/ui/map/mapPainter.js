import { drawIcon } from '../icons.js'

/** Map palette (matches the zone colors; status meaning always has a shape too). */
export const MAP_COLORS = {
  ground: '#141c2c', edge: '#2c3a55', plaza: '#24304a', band: '#1a2336', path: 'rgba(214, 228, 255, 0.28)',
  building: '#3a4661', hall: '#4a5a7c', prop: 'rgba(150, 170, 210, 0.45)', water: '#0f3d73', label: '#e6eefa',
  hub: '#39f5b0', compute: '#3ee6ff', security: '#ff6b5e', identity: '#c18bff', gateway: '#ffc24a', beacon: '#4d8dff'
}
const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif'

/**
 * Draws the static layers of the campus (Phase 11F) onto a 2D canvas: platform, districts, plaza, walkable
 * paths, water, buildings and props, the Beacon; optionally district names and destination pictograms.
 * Called once per map size (the minimap blits from that cached layer; the full map redraws on pan/zoom).
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<import('./mapModel.js').buildMapModel>} m
 * @param {ReturnType<import('./mapModel.js').mapTransform>} T
 * @param {{ labels?: boolean, destinations?: boolean, terminals?: boolean, iconScale?: number }} [opts]
 */
export function drawStatic (ctx, m, T, { labels = false, destinations = true, terminals = false, iconScale = 1 } = {}) {
  const s = T.scale
  const rect = (x0, z0, x1, z1) => { const [a, b] = T.toPx(x0, z0); return [a, b, (x1 - x0) * s, (z1 - z0) * s] }
  ctx.fillStyle = '#05070d'
  ctx.fillRect(0, 0, T.w, T.h)
  ctx.fillStyle = MAP_COLORS.ground
  ctx.fillRect(...rect(-m.half, -m.half, m.half, m.half))
  ctx.strokeStyle = MAP_COLORS.edge
  ctx.lineWidth = Math.max(1, s * 0.4)
  ctx.strokeRect(...rect(-m.half, -m.half, m.half, m.half))
  // Districts: a tinted fill + a zone-colored outline (the same colors as the floor borders in the world).
  for (const d of m.districts) {
    ctx.fillStyle = tint(MAP_COLORS[d.zone], 0.1)
    ctx.fillRect(...rect(d.x0, d.z0, d.x1, d.z1))
    ctx.strokeStyle = tint(MAP_COLORS[d.zone], 0.7)
    ctx.lineWidth = Math.max(1, s * 0.25)
    ctx.strokeRect(...rect(d.x0, d.z0, d.x1, d.z1))
  }
  // Plaza.
  const [px, pz] = T.toPx(m.plaza.x, m.plaza.z)
  disc(ctx, px, pz, m.plaza.r * s, MAP_COLORS.plaza)
  disc(ctx, px, pz, 9.6 * s, MAP_COLORS.band)
  // Water.
  ctx.fillStyle = MAP_COLORS.water
  ctx.fillRect(...rect(m.water.x0, m.water.z0, m.water.x1, m.water.z1))
  // Walkable paths (the waypoint graph the arrows follow).
  ctx.strokeStyle = MAP_COLORS.path
  ctx.lineWidth = Math.max(1.5, s * 1.1)
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (const [a, b] of m.paths) { ctx.moveTo(...T.toPx(a[0], a[1])); ctx.lineTo(...T.toPx(b[0], b[1])) }
  ctx.stroke()
  // Solids: small props faint, buildings solid, the academic halls a shade lighter.
  ctx.fillStyle = MAP_COLORS.prop
  for (const b of m.props) ctx.fillRect(...rect(b.minX, b.minZ, b.maxX, b.maxZ))
  ctx.fillStyle = MAP_COLORS.building
  for (const b of m.buildings) ctx.fillRect(...rect(b.minX, b.minZ, b.maxX, b.maxZ))
  ctx.fillStyle = MAP_COLORS.hall
  for (const h of m.halls) ctx.fillRect(...rect(h.x0, h.z0, h.x1, h.z1))
  // The Beacon: a blue octagon at the hub's heart (the landmark), with its pictogram.
  const br = Math.max(4, m.beacon.r * s)
  ctx.fillStyle = MAP_COLORS.beacon
  octagon(ctx, px, pz, br)
  drawIcon(ctx, 'plaza', px - br * 0.75, pz - br * 0.75, br * 1.5, '#ffffff')
  if (terminals) {
    for (const t of m.terminals) {
      const [tx, tz] = T.toPx(t.x, t.z)
      ctx.fillStyle = MAP_COLORS[t.zone] ?? MAP_COLORS.label
      ctx.fillRect(tx - 2.5 * iconScale, tz - 2.5 * iconScale, 5 * iconScale, 5 * iconScale) // squares = terminals
    }
  }
  if (destinations) {
    for (const d of m.destinations) {
      if (d.id === 'hub') continue
      const [dx, dz] = T.toPx(d.x, d.z)
      const r = 7 * iconScale
      disc(ctx, dx, dz, r, 'rgba(5, 7, 13, 0.85)')
      drawIcon(ctx, d.icon, dx - r * 0.75, dz - r * 0.75, r * 1.5, MAP_COLORS[d.zone] ?? MAP_COLORS.label)
    }
  }
  if (labels) {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const fs = Math.max(11, Math.min(18, s * 3.2))
    ctx.font = `700 ${fs}px ${FONT}`
    // Names sit along each district's outer edge, clear of the machines in the middle (and of the spawn).
    for (const d of m.districts) {
      const lz = d.zone === 'gateway' ? d.z1 - 6 : d.zone === 'identity' ? d.z0 + 3 : d.z0 + 3
      const [lx, ly] = T.toPx((d.x0 + d.x1) / 2, lz)
      label(ctx, d.name, lx, ly, MAP_COLORS[d.zone])
    }
    label(ctx, 'UMass Boston Plaza', px, pz - m.plaza.r * s - fs * 0.7, MAP_COLORS.hub)
    ctx.font = `600 ${Math.max(10, fs * 0.8)}px ${FONT}`
    const [wx, wz] = T.toPx((m.water.x0 + m.water.x1) / 2, (m.water.z0 + m.water.z1) / 2)
    label(ctx, 'Harborwalk', wx, wz, '#9fc8ff')
  }
}

/**
 * Draws the moving parts: the route, the destination flag, the player arrow (facing), on top of the static layer.
 * @param {CanvasRenderingContext2D} ctx
 * @param {ReturnType<import('./mapModel.js').mapTransform>} T
 * @param {{ player: { x: number, z: number, heading: number }, route?: number[][] | null, target?: number[] | null, zone?: string, scale?: number }} st
 *   heading: radians, 0 = facing north (−z), positive = clockwise
 */
export function drawDynamic (ctx, T, { player, route = null, target = null, zone = 'hub', scale = 1 }) {
  if (route && route.length > 1) {
    ctx.strokeStyle = tint(MAP_COLORS[zone] ?? MAP_COLORS.hub, 0.95)
    ctx.lineWidth = 3 * scale
    ctx.setLineDash([6 * scale, 5 * scale])
    ctx.beginPath()
    ctx.moveTo(...T.toPx(player.x, player.z))
    for (let i = 1; i < route.length; i++) ctx.lineTo(...T.toPx(route[i][0], route[i][1]))
    ctx.stroke()
    ctx.setLineDash([])
  }
  if (target) {
    const [fx, fz] = T.toPx(target[0], target[1])
    const r = 9 * scale
    disc(ctx, fx, fz, r, 'rgba(5, 7, 13, 0.9)')
    ctx.strokeStyle = MAP_COLORS[zone] ?? MAP_COLORS.hub
    ctx.lineWidth = 2 * scale
    ctx.beginPath(); ctx.arc(fx, fz, r, 0, Math.PI * 2); ctx.stroke()
    drawIcon(ctx, 'flag', fx - r * 0.7, fz - r * 0.75, r * 1.4, '#ffffff')
  }
  // The player: a white arrowhead pointing where they face, with a dark outline (distinct from every marker).
  const [x, z] = T.toPx(player.x, player.z)
  const r = 8 * scale
  ctx.save()
  ctx.translate(x, z)
  ctx.rotate(player.heading)
  ctx.beginPath()
  ctx.moveTo(0, -r * 1.25)
  ctx.lineTo(r * 0.85, r * 0.9)
  ctx.lineTo(0, r * 0.4)
  ctx.lineTo(-r * 0.85, r * 0.9)
  ctx.closePath()
  ctx.fillStyle = '#ffffff'
  ctx.strokeStyle = '#04121a'
  ctx.lineWidth = 2.5 * scale
  ctx.stroke()
  ctx.fill()
  ctx.restore()
}

function disc (ctx, x, y, r, fill) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
}

function octagon (ctx, x, y, r) {
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i * Math.PI) / 4
    ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r)
  }
  ctx.closePath()
  ctx.fill()
}

function label (ctx, text, x, y, color) {
  ctx.lineWidth = 4
  ctx.strokeStyle = 'rgba(5, 7, 13, 0.9)'
  ctx.strokeText(text, x, y)
  ctx.fillStyle = color
  ctx.fillText(text, x, y)
}

/** Hex color with alpha. */
function tint (hex, a) {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}
