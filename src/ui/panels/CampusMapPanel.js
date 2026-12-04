import { Vector3 } from 'three'
import { keyCapsFor, button } from '../components.js'
import { iconSvg } from '../icons.js'
import { mapTransform } from '../map/mapModel.js'
import { drawDynamic, drawStatic, MAP_COLORS } from '../map/mapPainter.js'
import { el, Panel } from './Panel.js'

const _f = new Vector3()
const ZOOMS = [1, 1.5, 2.25, 3.4] // × "whole campus fits"
const PAN_STEP = 0.12 // fraction of the visible width per arrow press

/**
 * Full campus map (Phase 11F, key N): the same layers as the minimap at full size, with labels, terminals and
 * every destination; the player's position and facing; the current route.
 *
 * Use it with the keyboard (focus is on the map): arrows pan, Z/X (or + / −) zoom, C recenters on you, Enter
 * marks the point under the center crosshair; or the mouse: drag to pan, wheel to zoom, click to mark a point.
 * The side panel lists the destinations with their walking distance (the 11C A* routes); choosing one or a
 * marked point shows its route and distance; "Guide me" starts the guidance and returns to play. Marked points
 * snap to walkable ground (never inside buildings or water). N or Esc closes.
 *
 * @param {import('../UIManager.js').UIManager} ui
 * @param {{ nav: import('../../navigation/NavigationSystem.js').NavigationSystem, model: object, player: { position: Vector3, orientation: import('three').Quaternion }, bindings: Record<string, string[]>, onGuide: () => void }} opts
 */
export function createCampusMapPanel (ui, { nav, model, player, bindings, onGuide }) {
  const panel = new Panel({ id: 'campus-map', title: 'Campus map', subtitle: 'Find a place, see the walking distance, and let the arrows guide you.', variant: 'map' })
  panel.closeOnKeys(ui, bindings.campusMap ?? ['KeyN'])
  const wrap = el('div', 'campus-map')
  const stage = el('div', 'campus-map__stage')
  const canvas = document.createElement('canvas')
  canvas.className = 'campus-map__canvas'
  canvas.tabIndex = 0
  canvas.dataset.nav = ''
  canvas.setAttribute('role', 'application')
  canvas.setAttribute('aria-label', 'Campus map. Arrow keys pan, Z and X zoom, C centers on you, Enter marks the point under the crosshair.')
  const cross = el('div', 'campus-map__cross')
  cross.setAttribute('aria-hidden', 'true')
  const zoomBar = el('div', 'campus-map__zoom')
  zoomBar.append(
    button('+', () => zoom(1), { size: 'sm', ariaLabel: 'Zoom in' }),
    button('−', () => zoom(-1), { size: 'sm', ariaLabel: 'Zoom out' }),
    button('Center on me', () => recenter(), { size: 'sm', keys: keyCapsFor(bindings, 'cameraReset').map((k) => k.textContent) })
  )
  stage.append(canvas, cross, zoomBar)

  const side = el('aside', 'campus-map__side')
  const sel = el('section', 'campus-map__selection')
  sel.setAttribute('aria-live', 'polite')
  const list = el('div', 'campus-map__list')
  const legend = el('dl', 'campus-map__legend')
  for (const [mark, text] of [['▲', 'You (white arrow)'], ['⚑', 'Destination'], ['■', 'Info terminal'], ['- -', 'Route the arrows follow'], ['━', 'Walkable path']]) {
    legend.append(el('dt', '', mark), el('dd', '', text))
  }
  side.append(sel, el('h2', 'fy-caption', 'Places'), list, el('h2', 'fy-caption', 'Legend'), legend)
  wrap.append(stage, side)
  panel.body.append(wrap)
  panel.addButton('Back to the game', () => ui.close(panel), { hint: 'N / Esc', parent: panel.footer })

  const st = { cx: 0, cz: 0, zoom: 0, pick: null, layer: null, layerKey: '', dragging: null }
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1)

  const heading = () => { _f.set(0, 0, -1).applyQuaternion(player.orientation); return Math.atan2(_f.x, -_f.z) }
  const fitScale = () => Math.min(canvas.width, canvas.height) / (model.half * 2 + 6)
  const T = () => mapTransform({ cx: st.cx, cz: st.cz, scale: fitScale() * ZOOMS[st.zoom], w: canvas.width, h: canvas.height })

  function render () {
    if (!canvas.width || !canvas.height) return // not laid out (closed before its first frame)
    const t = T()
    const key = `${canvas.width}x${canvas.height}|${st.cx.toFixed(2)}|${st.cz.toFixed(2)}|${st.zoom}`
    if (key !== st.layerKey) { // static layers only redraw when the view changes
      st.layer ??= document.createElement('canvas')
      st.layer.width = canvas.width
      st.layer.height = canvas.height
      drawStatic(st.layer.getContext('2d'), model, t, { labels: true, terminals: true, iconScale: dpr * 1.2 })
      st.layerKey = key
    }
    const c = canvas.getContext('2d')
    c.drawImage(st.layer, 0, 0)
    const p = player.position
    const shown = st.pick ?? (nav.destination ? { target: nav.destination.target, route: nav.route?.points, zone: nav.destination.zone } : null)
    drawDynamic(c, t, { player: { x: p.x, z: p.z, heading: heading() }, route: shown?.route ?? null, target: shown?.target ?? null, zone: shown?.zone, scale: dpr * 1.3 })
  }

  function zoom (dir) {
    st.zoom = Math.max(0, Math.min(ZOOMS.length - 1, st.zoom + dir))
    clampPan()
    render()
  }
  function recenter () {
    if (st.zoom === 0) st.zoom = 1 // at "whole campus" there is nothing to center: zoom in one step
    st.cx = player.position.x
    st.cz = player.position.z
    clampPan()
    render()
  }
  function clampPan () {
    const lim = model.half * (1 - 1 / ZOOMS[st.zoom])
    st.cx = Math.max(-lim, Math.min(lim, st.cx))
    st.cz = Math.max(-lim, Math.min(lim, st.cz))
  }

  /** Shows a destination or a marked point: its route from you and the walking distance. */
  function select (dest, point = null) {
    const target = dest ? dest.target : nav.snap(point)
    if (!target) {
      st.pick = null
      showSelection({ name: 'No walkable ground there', text: 'Choose a spot on a path or open ground.' }, null)
      render()
      return
    }
    const r = nav.preview(target)
    st.pick = { id: dest?.id ?? 'custom', name: dest?.name ?? 'Marked spot', target, route: r.points, zone: dest?.zone ?? 'hub', length: r.length, dest, point: target }
    showSelection({ name: st.pick.name, text: `${Math.round(r.length)} m walk${dest ? ' · ' + dest.purpose : ''}` }, st.pick)
    render()
  }

  function showSelection (info, pick) {
    sel.replaceChildren(el('h2', 'fy-caption', 'Selected'), el('strong', 'campus-map__sel-name', info.name), el('p', 'campus-map__sel-text', info.text))
    const row = el('div', 'campus-map__sel-actions')
    if (pick && nav.enabled) row.append(button('Guide me', () => guide(pick), { variant: 'primary' }))
    if (!nav.enabled && pick) row.append(el('p', 'campus-map__sel-text', 'Navigation help is off (Settings).'))
    if (nav.destination) row.append(button('Remove waypoint', () => { nav.clearDestination(true); st.pick = null; refreshSelection(); render() }, { variant: 'ghost' }))
    sel.append(row)
  }

  function refreshSelection () {
    if (nav.destination) {
      const d = nav.destination
      showSelection({ name: `Guiding you to: ${d.name}`, text: `${Math.round(nav.route?.length ?? 0)} m walk` }, null)
    } else {
      showSelection({ name: 'Nothing selected', text: 'Choose a place, or click the map / press Enter to mark a spot.' }, null)
    }
  }

  function guide (pick) {
    if (pick.dest) nav.setDestination(pick.dest.id)
    else nav.setCustomDestination(pick.point)
    st.pick = null
    onGuide()
  }

  function buildList () {
    list.replaceChildren()
    const p = [player.position.x, player.position.z]
    for (const d of nav.destinations) {
      const b = el('button', 'campus-map__place')
      b.type = 'button'
      b.dataset.nav = ''
      b.dataset.zone = d.zone
      const dist = Math.round(nav.graph.route(p, d.target).length)
      b.append(iconSvg(d.icon, 'fy-icon'), el('span', 'campus-map__place-name', d.name), el('span', 'campus-map__place-dist', `${dist} m`))
      b.addEventListener('click', () => select(d))
      b.addEventListener('focus', () => { st.cx = d.target[0]; st.cz = d.target[1]; clampPan(); render() })
      list.append(b)
    }
  }

  // Keyboard on the map canvas (arrows here pan instead of moving focus).
  canvas.addEventListener('keydown', (e) => {
    const span = (canvas.width / (fitScale() * ZOOMS[st.zoom])) * PAN_STEP
    const k = e.code
    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') {
      st.cx += k === 'ArrowLeft' ? -span : k === 'ArrowRight' ? span : 0
      st.cz += k === 'ArrowUp' ? -span : k === 'ArrowDown' ? span : 0
      clampPan(); render()
    } else if ((bindings.zoomIn ?? []).includes(k) || e.key === '+' || e.key === '=') zoom(1)
    else if ((bindings.zoomOut ?? []).includes(k) || e.key === '-') zoom(-1)
    else if ((bindings.cameraReset ?? []).includes(k)) recenter()
    else if (k === 'Enter') select(null, [st.cx, st.cz])
    else return
    e.preventDefault()
    e.stopPropagation()
  })
  // Mouse: drag to pan, wheel to zoom, click to mark.
  canvas.addEventListener('pointerdown', (e) => { st.dragging = { x: e.clientX, y: e.clientY, cx: st.cx, cz: st.cz, moved: false }; canvas.setPointerCapture(e.pointerId) })
  canvas.addEventListener('pointermove', (e) => {
    const d = st.dragging
    if (!d) return
    const s = fitScale() * ZOOMS[st.zoom] / dpr
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) d.moved = true
    st.cx = d.cx - (e.clientX - d.x) / s
    st.cz = d.cz - (e.clientY - d.y) / s
    clampPan(); render()
  })
  canvas.addEventListener('pointerup', (e) => {
    const d = st.dragging
    st.dragging = null
    if (d && !d.moved) {
      const r = canvas.getBoundingClientRect()
      select(null, T().toWorld((e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr))
    }
  })
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY < 0 ? 1 : -1) }, { passive: false })

  const show = panel.show.bind(panel)
  panel.show = () => {
    show()
    requestAnimationFrame(() => {
      const r = stage.getBoundingClientRect()
      if (!r.width || !r.height) return // closed again within the same frame (N pressed twice quickly, 11G.6)
      canvas.width = Math.round(r.width * dpr)
      canvas.height = Math.round(r.height * dpr)
      st.zoom = 1
      st.pick = null
      recenter()
      buildList()
      refreshSelection()
      canvas.focus({ preventScroll: true })
    })
  }
  panel.state = st // for tests
  panel.colors = MAP_COLORS
  return panel
}
