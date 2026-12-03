import {
  AdditiveBlending, Color, CylinderGeometry, DoubleSide, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, Object3D, ShaderMaterial, Shape, ShapeGeometry
} from 'three'
import { sampleAlong } from '../navigation/pathfinding.js'

const _dummy = new Object3D()
const _color = new Color()
const _base = new Color()
const ROUTE = { max: 24, spacing: 1.6, start: 1.4, fadeIn: 2.4, reach: 26, speed: 1.1, size: 0.9, y: 0.035, intensity: 1.25 }
const PATHS = { spacing: 3, size: 0.6, y: 0.03, intensity: 0.55 }
const BEACON = { height: 26, radius: 0.55, nearHide: [4, 11], pulse: 0.6 }
/** Hub paths (start → end, zone): the permanent markings point away from the plaza toward each district. */
const HUB_PATHS = [
  [[-12.5, 0], [-21, 0], 'compute'], [[12.5, 0], [21, 0], 'security'], [[0, -12.5], [0, -21], 'identity'], [[0, 24], [0, 41], 'gateway']
]

/**
 * 3D navigation aids (Phase 11C), three draw calls in total:
 *  - route chevrons: an instanced row of floor arrows along the current route, drifting slowly toward the
 *    destination (static when the player prefers reduced motion) — the shape gives the direction, the
 *    color only says which zone it leads to;
 *  - path chevrons: permanent, dimmer arrows on the four hub paths (environment: visible at every level);
 *  - destination beacon: a soft light pillar over the target, faded out as you get close; it pulses
 *    outward when you arrive.
 *
 * CG CONCEPT: Instancing + additive blending for "light" decals.
 * Each chevron is one instance (a 4×4 matrix + a color) of a single flat geometry, so a whole row of arrows
 * is one draw call; per frame only their matrices change. Additive blending (src + dst) with depth writes
 * off makes them read as light on the floor; fading is done by scaling the instance color toward black.
 */
export class NavigationVisuals {
  /**
   * @param {object} opts
   * @param {import('three').Scene} opts.scene
   * @param {import('../core/EventBus.js').EventBus} opts.events
   * @param {{ position: { x: number, z: number } }} opts.player the PlayerController
   * @param {Record<string, number>} opts.colors zone → color
   * @param {() => 'full'|'minimal'|'off'} opts.getAssist
   * @param {() => boolean} [opts.reducedMotion]
   */
  constructor ({ scene, events, player, colors, getAssist, reducedMotion = () => false }) {
    this.player = player
    this.colors = colors
    this.getAssist = getAssist
    this.reducedMotion = reducedMotion
    this.route = null
    this._points = []
    this._time = 0

    const chevron = chevronGeometry()
    const material = () => new MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    this.routeMesh = new InstancedMesh(chevron, material(), ROUTE.max)
    this.routeMesh.name = 'nav-route-chevrons'
    this.routeMesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.routeMesh.frustumCulled = false
    this.routeMesh.count = 0
    this.routeMesh.setColorAt(0, _color.set(0xffffff))
    scene.add(this.routeMesh)

    this.pathMesh = buildPathChevrons(chevron, material(), colors)
    scene.add(this.pathMesh)

    this.beacon = new InstancedMesh(new CylinderGeometry(BEACON.radius * 0.6, BEACON.radius, BEACON.height, 18, 1, true), beaconMaterial(), 1)
    this.beacon.name = 'nav-beacon'
    this.beacon.frustumCulled = false
    this.beacon.visible = false
    scene.add(this.beacon)
    this._pulse = 0

    this._offs = [
      events.on('nav:route', (r) => this.setRoute(r)),
      events.on('nav:arrived', () => { this._pulse = BEACON.pulse }),
      events.on('state:changed', ({ to }) => { if (to === 'MENU') this.setRoute(null) })
    ]
  }

  /** @param {{ points: number[][], target: number[], zone: string } | null} r */
  setRoute (r) {
    this.route = r
    if (r) {
      this.beacon.material.uniforms.color.value.set(this.colors[r.zone] ?? 0xffffff)
      this._pulse = 0
    }
  }

  /** @param {number} dt */
  update (dt) {
    this._time += dt
    const assist = this.getAssist()
    const r = this.route
    this._updateChevrons(r && assist === 'full' ? r : null)
    this._updateBeacon(dt, r && assist !== 'off' ? r : null)
  }

  dispose () {
    this._offs.forEach((off) => off())
    for (const m of [this.routeMesh, this.pathMesh, this.beacon]) {
      m.removeFromParent()
      m.material.dispose()
      m.dispose()
    }
    this.routeMesh.geometry.dispose()
    this.beacon.geometry.dispose()
  }

  /** Floor arrows from just ahead of the player along the route (the first leg starts at the player NOW). @private */
  _updateChevrons (r) {
    if (!r) { this.routeMesh.count = 0; this.routeMesh.visible = false; return }
    const pts = this._points
    pts.length = 0
    pts.push([this.player.position.x, this.player.position.z])
    for (let i = 1; i < r.points.length; i++) pts.push(r.points[i])
    const offset = this.reducedMotion() ? 0 : (this._time * ROUTE.speed) % ROUTE.spacing
    const samples = sampleAlong(pts, { start: ROUTE.start, end: ROUTE.reach, spacing: ROUTE.spacing, offset })
    _base.set(this.colors[r.zone] ?? 0xffffff).lerp(WHITE, 0.25)
    const n = Math.min(samples.length, ROUTE.max)
    for (let i = 0; i < n; i++) {
      const s = samples[i]
      _dummy.position.set(s.x, ROUTE.y, s.z)
      _dummy.rotation.set(0, Math.atan2(s.dx, s.dz), 0)
      _dummy.scale.setScalar(ROUTE.size)
      _dummy.updateMatrix()
      this.routeMesh.setMatrixAt(i, _dummy.matrix)
      // Fade in just ahead of the player and out toward the far end of the visible stretch.
      const fade = Math.min(1, (s.s - ROUTE.start + 0.2) / ROUTE.fadeIn) * Math.min(1, (ROUTE.reach - s.s) / 6)
      this.routeMesh.setColorAt(i, _color.copy(_base).multiplyScalar(ROUTE.intensity * Math.max(0, fade)))
    }
    this.routeMesh.count = n
    this.routeMesh.visible = n > 0 // an empty instanced mesh would still cost a draw call
    this.routeMesh.instanceMatrix.needsUpdate = true
    if (this.routeMesh.instanceColor) this.routeMesh.instanceColor.needsUpdate = true
  }

  /** @private */
  _updateBeacon (dt, r) {
    const u = this.beacon.material.uniforms
    if (this._pulse > 0) {
      // Arrival: the pillar widens and fades (feedback at the spot you reached).
      this._pulse -= dt
      const t = 1 - Math.max(0, this._pulse) / BEACON.pulse
      this._setBeacon(this._lastTarget, 1 + t * 1.6, 1 - t)
      if (this._pulse <= 0) this.beacon.visible = false
      return
    }
    if (!r) { this.beacon.visible = false; return }
    this._lastTarget = r.target
    const d = Math.hypot(r.target[0] - this.player.position.x, r.target[1] - this.player.position.z)
    const [near, far] = BEACON.nearHide
    const alpha = Math.min(1, Math.max(0, (d - near) / (far - near)))
    if (!this.reducedMotion()) u.time.value = this._time // reduced motion: a steady pillar, no shimmer
    this._setBeacon(r.target, 1, alpha)
  }

  /** @private */
  _setBeacon (target, scale, alpha) {
    if (!target) return
    this.beacon.visible = alpha > 0.01
    _dummy.position.set(target[0], BEACON.height / 2, target[1])
    _dummy.rotation.set(0, 0, 0)
    _dummy.scale.set(scale, 1, scale)
    _dummy.updateMatrix()
    this.beacon.setMatrixAt(0, _dummy.matrix)
    this.beacon.instanceMatrix.needsUpdate = true
    this.beacon.material.uniforms.alpha.value = alpha
  }
}

const WHITE = new Color(0xffffff)

/** A flat chevron ("^" pointing toward +Z) lying on the floor, 1 m wide. */
function chevronGeometry () {
  const s = new Shape()
  s.moveTo(0, 0.42)
  s.lineTo(0.5, -0.08)
  s.lineTo(0.5, -0.36)
  s.lineTo(0, 0.14)
  s.lineTo(-0.5, -0.36)
  s.lineTo(-0.5, -0.08)
  s.closePath()
  const g = new ShapeGeometry(s)
  g.rotateX(-Math.PI / 2) // shape's +Y → world −Z…
  g.rotateY(Math.PI) // …turned so the tip points toward +Z (rotation.y = atan2(dx, dz) then aims it)
  return g
}

/** Permanent, dimmer chevrons along the four hub paths, pointing toward each district. */
function buildPathChevrons (geometry, material, colors) {
  const items = []
  for (const [a, b, zone] of HUB_PATHS) {
    for (const s of sampleAlong([a, b], { spacing: PATHS.spacing })) items.push({ s, zone })
  }
  const mesh = new InstancedMesh(geometry, material, items.length)
  mesh.name = 'nav-path-chevrons'
  items.forEach(({ s, zone }, i) => {
    _dummy.position.set(s.x, PATHS.y, s.z)
    _dummy.rotation.set(0, Math.atan2(s.dx, s.dz), 0)
    _dummy.scale.setScalar(PATHS.size)
    _dummy.updateMatrix()
    mesh.setMatrixAt(i, _dummy.matrix)
    mesh.setColorAt(i, _color.set(colors[zone]).multiplyScalar(PATHS.intensity))
  })
  mesh.computeBoundingSphere()
  return mesh
}

/** Soft vertical light pillar: bright at the bottom, fading upward, gently pulsing. */
function beaconMaterial () {
  return new ShaderMaterial({
    uniforms: { color: { value: new Color(0xffffff) }, alpha: { value: 1 }, time: { value: 0 } },
    vertexShader: /* glsl */`
      varying float vH;
      void main () {
        vH = uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 color;
      uniform float alpha;
      uniform float time;
      varying float vH;
      void main () {
        float fade = pow(1.0 - vH, 1.6);
        float pulse = 0.85 + 0.15 * sin(time * 3.0 - vH * 12.0);
        gl_FragColor = vec4(color * fade * pulse * alpha * 0.9, 1.0);
      }`,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide // the open tube is seen from inside too
  })
}
