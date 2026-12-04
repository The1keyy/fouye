import { Color, DynamicDrawUsage, InstancedMesh, MeshBasicMaterial, Object3D, OctahedronGeometry, Vector3 } from 'three'
import { packetColor } from './statusColors.js'

/**
 * Packet colors (sRGB) and HDR gains by type. Color carries meaning (GAME_DESIGN §8); shape and size
 * back it up: test requests are larger, dropped packets burst.
 */
export const PACKET_LOOK = {
  request: { color: 0xbff4ff, gain: 1.35, size: 1 }, // incoming user request
  response: { color: 0x39f5b0, gain: 1.5, size: 1 }, // successful reply
  data: { color: 0x4d8bff, gain: 1.6, size: 0.8 }, // server ↔ database / storage / replica
  error: { color: 0xff8a3d, gain: 1.6, size: 1 }, // reply that carries an error (a backend was down)
  dropped: { color: 0xff3b30, gain: 2, size: 1 }, // blocked: hit something offline / overloaded
  probe: { color: 0xffd21a, gain: 1.35, size: 1.9 }, // the player's test request (F)
  // Traffic at the firewall gate (Phase 8; colors from GAME_DESIGN Level 2). Attacks are slightly larger.
  https: { color: 0x5fe8ff, gain: 1.4, size: 1 },
  ssh: { color: 0x46f08c, gain: 1.5, size: 1 },
  scan: { color: 0xff7a14, gain: 1.6, size: 1.25 },
  brute: { color: 0xff2d78, gain: 1.6, size: 1.25 }, // crimson-pink: distinct from the red 'blocked' burst
  dbprobe: { color: 0xc77dff, gain: 1.7, size: 1.25 }
}

const _dummy = new Object3D()
const _p = new Vector3()
const _color = new Color()

/**
 * Draws every packet of the traffic simulation with ONE InstancedMesh (one draw call; pooled: the
 * buffers are allocated once for `capacity` packets and only the first `count` are drawn).
 *
 * CG CONCEPT: Moving along a curve at constant speed (arc-length parameterization).
 * A Catmull-Rom spline is defined by a parameter u ∈ [0, 1], but equal steps of u are NOT equal
 * distances: points bunch up where control points are close. `curve.getPointAt(s)` first maps the
 * fraction of the curve's LENGTH s to the matching u (using a cached table of arc lengths), so packets
 * moving s += speed·dt / length travel at a steady speed in meters per second. The cables are built
 * from the same curves, so packets follow them exactly.
 *
 * CG CONCEPT: Instancing, again. 300 packets = 300 per-instance matrices + colors, 1 draw call.
 * `mesh.count` limits drawing to the live packets, and the matrix/color buffers are re-uploaded each
 * frame (DynamicDrawUsage tells the driver to expect that).
 */
export class PacketRenderer {
  /**
   * @param {object} opts
   * @param {import('three').Scene} opts.scene
   * @param {Map<string, import('three').Curve<Vector3>>} opts.curves link id → curve (cable centerline)
   * @param {{ capacity: number, size: number, lift: number }} opts.config
   */
  constructor ({ scene, curves, config }) {
    this.curves = curves
    this.config = config
    this.material = new MeshBasicMaterial({ color: 0xffffff, fog: true })
    this.mesh = new InstancedMesh(new OctahedronGeometry(config.size, 0), this.material, config.capacity)
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage)
    this.mesh.setColorAt(0, _color.setRGB(1, 1, 1)) // creates the instanceColor buffer
    this.mesh.instanceColor.setUsage(DynamicDrawUsage)
    this.mesh.count = 0
    this.mesh.frustumCulled = false // instances span the campus; the base geometry's bounds don't
    this.mesh.name = 'packets'
    scene.add(this.mesh)
    this.scene = scene
    /** Distance from `nearPoint` to the closest moving packet this frame (m), for the pendant. */
    this.nearestDistance = Infinity
  }

  /**
   * Position of a point `s` (fraction of length) along a link, in the direction of travel.
   * @param {Vector3} out
   */
  pointOn (linkId, s, dir, out) {
    return this.curves.get(linkId).getPointAt(dir > 0 ? s : 1 - s, out)
  }

  /**
   * Draws the current packets.
   * @param {Iterable<{ linkId: string, dir: 1|-1, s: number, type: string, state: string, fade: number, seed: number }>} packets
   * @param {number} elapsed seconds (spin)
   * @param {{ x: number, z: number } | null} [nearPoint] measure the nearest moving packet to this point
   */
  update (packets, elapsed, nearPoint = null) {
    const { lift, capacity } = this.config
    let n = 0
    let nearest = Infinity
    for (const pk of packets) {
      if (n >= capacity) break
      this.pointOn(pk.linkId, pk.s, pk.dir, _p)
      const look = PACKET_LOOK[pk.state === 'dropped' ? 'dropped' : pk.type]
      let scale = look.size
      let gain = look.gain
      if (pk.state === 'dropped') {
        // Burst: swell quickly, then shrink away while fading (fade goes 1 → 0).
        scale *= 1 + 1.4 * Math.sin(Math.min(1, (1 - pk.fade) * 2) * Math.PI * 0.5)
        scale *= pk.fade
        gain *= 0.4 + 0.6 * pk.fade
      } else if (pk.state === 'arrived') {
        scale *= pk.fade // quick shrink into the destination
      }
      _dummy.position.set(_p.x, _p.y + lift, _p.z)
      _dummy.rotation.set(0, elapsed * 3 + pk.seed * 6.28, 0.6)
      _dummy.scale.setScalar(Math.max(scale, 0.001))
      _dummy.updateMatrix()
      this.mesh.setMatrixAt(n, _dummy.matrix)
      this.mesh.setColorAt(n, _color.setHex(packetColor(pk.state === 'dropped' ? 'dropped' : pk.type, look.color)).multiplyScalar(gain))
      if (nearPoint && pk.state === 'moving') {
        const d = Math.hypot(_p.x - nearPoint.x, _p.z - nearPoint.z)
        if (d < nearest) nearest = d
      }
      n++
    }
    this.mesh.count = n
    this.nearestDistance = nearest
    if (n > 0) {
      this.mesh.instanceMatrix.needsUpdate = true
      this.mesh.instanceColor.needsUpdate = true
    }
  }

  dispose () {
    this.mesh.removeFromParent()
    this.mesh.geometry.dispose()
    this.material.dispose()
    this.mesh.dispose()
  }
}
