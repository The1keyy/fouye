import {
  AdditiveBlending, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, DataTexture, FogExp2,
  IcosahedronGeometry, Mesh, MeshStandardMaterial, PlaneGeometry, Points, RepeatWrapping, RGBAFormat, ShaderMaterial,
  SphereGeometry, SRGBColorSpace
} from 'three'
import { PALETTE } from './materials.js'

/**
 * The world's backdrop: sky dome, fog, the floating campus platform (tiled floor, glowing edge,
 * rocky underside) and drifting "data dust".
 *
 * CG CONCEPT: Custom shaders (GLSL).
 * The sky and the dust use ShaderMaterial: we write the vertex shader (where each vertex goes) and
 * fragment shader (what color each pixel is) ourselves.
 *  - Sky: the fragment shader blends three colors by the view direction's height (a gradient), and
 *    hashes the direction into a grid to sprinkle stars without any texture.
 *  - Dust: positions animate in the *vertex* shader from a `time` uniform, so 700 particles move
 *    with zero CPU work per frame and one draw call.
 *
 * CG CONCEPT: Exponential fog.
 * Fog blends each pixel toward a fog color by `1 − e^(−(density·distance)²)`. Distant geometry fades
 * into the horizon color, which hides the world edge and adds depth.
 */
export class Environment {
  /**
   * @param {object} opts
   * @param {import('three').Scene} opts.scene
   * @param {typeof import('../config.js').config.world} opts.config
   * @param {import('./StaticBatch.js').StaticBatch} opts.batch static parts are added here
   */
  constructor ({ scene, config, batch }) {
    this.scene = scene
    this.config = config
    this.objects = []
    const c = config

    scene.fog = new FogExp2(c.fogColor, c.fogDensity)
    scene.background = new Color(c.fogColor)

    this.sky = this._add(createSky(c))
    this.floor = this._add(createFloor(c))
    this.dust = this._add(createDust(c))
    this._addPlatformEdge(batch)
  }

  /** Draws only the first `count` dust particles (graphics presets); no reallocation. */
  setDustCount (count) {
    this.dust.geometry.setDrawRange(0, Math.min(count, this.config.dustCount))
  }

  /** @param {number} dt @param {number} elapsed */
  update (dt, elapsed) {
    this.dust.material.uniforms.time.value = elapsed
  }

  dispose () {
    for (const o of this.objects) {
      o.removeFromParent()
      o.geometry?.dispose()
      o.material?.map?.dispose()
      o.material?.dispose()
    }
    this.scene.fog = null
    this.scene.background = null
  }

  /** @private */
  _add (object) {
    this.scene.add(object)
    this.objects.push(object)
    return object
  }

  /** Glowing trim along the platform edge + a tapered rocky underside with floating debris. @private */
  _addPlatformEdge (batch) {
    const h = this.config.platformSize / 2
    const t = 0.25
    for (const [x, z, w, d] of [[0, -h, h * 2, t], [0, h, h * 2, t], [-h, 0, t, h * 2], [h, 0, t, h * 2]]) {
      batch.add('structure', new BoxGeometry(w + t, 0.6, d + t), PALETTE.trim, [x, -0.3, z])
      batch.add('glowCompute', new BoxGeometry(w + t * 1.2, 0.06, d + t * 1.2), null, [x, -0.05, z])
    }
    // Underside: an inverted square frustum (a 4-sided cylinder rotated 45°) of dark rock, plus layers.
    batch.add('structure', new CylinderGeometry(h * Math.SQRT2, h * 0.55, 14, 4, 1), PALETTE.rock, [0, -7.6, 0], [0, Math.PI / 4, 0])
    batch.add('structure', new CylinderGeometry(h * 0.55, h * 0.12, 16, 6, 1), PALETTE.rockLight, [0, -22.5, 0], [0, 0.3, 0])
    const debris = [[-70, -9, 20, 4], [75, -14, -30, 6], [30, -20, 78, 3.5], [-40, -26, -75, 5], [80, -6, 55, 2.5], [-85, -18, -10, 3]]
    for (const [x, y, z, r] of debris) batch.add('structure', new IcosahedronGeometry(r, 0), PALETTE.rockLight, [x, y, z], [0.4, x, 0.2], [1, 0.7, 1])
  }
}

/* ---------------- sky ---------------- */

function createSky (c) {
  const material = new ShaderMaterial({
    side: BackSide, // we're inside the sphere
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new Color(c.skyTop) },
      horizonColor: { value: new Color(c.fogColor) },
      bottomColor: { value: new Color(c.skyBottom) },
      starDensity: { value: c.starDensity }
    },
    vertexShader: /* glsl */`
      varying vec3 vDirection;
      void main () {
        vDirection = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww; // depth = 1: always behind everything else
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 bottomColor;
      uniform float starDensity;
      varying vec3 vDirection;
      float hash (vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      void main () {
        float h = vDirection.y;
        vec3 color = mix(horizonColor, topColor, smoothstep(0.0, 0.55, h));
        color = mix(color, bottomColor, smoothstep(0.0, -0.4, h));
        // Stars: quantize the direction into a 3D grid; a few cells (by hash) hold a star, drawn as a
        // small round dot at the cell center (distance to the center), not as the whole cell.
        vec3 g = vDirection * 300.0;
        vec3 cell = floor(g);
        float d = length(fract(g) - 0.5);
        float star = step(1.0 - starDensity, hash(cell)) * smoothstep(0.32, 0.0, d);
        float twinkle = 0.5 + 0.5 * hash(cell + 7.0);
        color += vec3(star * twinkle * smoothstep(0.05, 0.4, h));
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const sky = new Mesh(new SphereGeometry(c.skyRadius, 32, 16), material)
  sky.name = 'sky'
  sky.frustumCulled = false
  sky.renderOrder = -1
  return sky
}

/* ---------------- floor ---------------- */

/**
 * CG CONCEPT: Repeating textures, mipmaps and anisotropic filtering.
 * One small tile texture (generated in code) is repeated across the 120 m floor via UV repeat.
 * Seen at grazing angles, a textured floor shimmers unless the GPU samples pre-shrunk copies
 * (mipmaps) and stretches its sampling along the viewing direction (anisotropic filtering).
 */
function createFloor (c) {
  const size = 128
  const data = new Uint8Array(size * size * 4)
  const base = hex(PALETTE.slab)
  const line = hex(PALETTE.panel)
  const dot = hex(0x3c6a8f)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      const edge = x < 2 || y < 2
      const inset = (x === 10 || x === size - 10 || y === 10 || y === size - 10) && x >= 10 && y >= 10 && x <= size - 10 && y <= size - 10
      const corner = Math.hypot(x - 6, y - 6) < 2.2
      const rgb = corner ? dot : edge ? line : inset ? mix(base, line, 0.45) : base
      data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = 255
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat)
  texture.colorSpace = SRGBColorSpace
  texture.wrapS = texture.wrapT = RepeatWrapping
  texture.repeat.set(c.platformSize / c.tileSize, c.platformSize / c.tileSize)
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true

  const floor = new Mesh(new PlaneGeometry(c.platformSize, c.platformSize), new MeshStandardMaterial({ map: texture, roughness: 0.82, metalness: 0.15 }))
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  floor.name = 'floor'
  return floor
}

/* ---------------- data dust ---------------- */

function createDust (c) {
  const n = c.dustCount
  const positions = new Float32Array(n * 3)
  const seeds = new Float32Array(n)
  let s = 1
  const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647 } // deterministic
  for (let i = 0; i < n; i++) {
    positions[i * 3] = (rand() - 0.5) * c.platformSize * 1.3
    positions[i * 3 + 1] = 0.5 + rand() * 18
    positions[i * 3 + 2] = (rand() - 0.5) * c.platformSize * 1.3
    seeds[i] = rand()
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('seed', new BufferAttribute(seeds, 1))
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { time: { value: 0 }, color: { value: new Color(c.dustColor) }, size: { value: c.dustSize } },
    vertexShader: /* glsl */`
      attribute float seed;
      uniform float time;
      uniform float size;
      varying float vAlpha;
      void main () {
        vec3 p = position;
        // Slow drift + bob, unique per particle (seed), computed on the GPU.
        p.y += sin(time * (0.2 + seed * 0.4) + seed * 40.0) * 0.8 + mod(time * 0.15 * (0.5 + seed), 6.0);
        p.x += sin(time * 0.1 + seed * 12.0) * 1.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = size * (0.6 + seed) * (300.0 / -mv.z); // perspective size attenuation
        // Fade out very close to the camera (no blobs in your face) and far away.
        vAlpha = (0.3 + 0.5 * abs(sin(time * (0.5 + seed) + seed * 9.0))) * smoothstep(1.5, 6.0, -mv.z) * clamp(60.0 / -mv.z, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 color;
      varying float vAlpha;
      void main () {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vAlpha; // soft round sprite
        gl_FragColor = vec4(color * a, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const points = new Points(geometry, material)
  points.frustumCulled = false
  points.name = 'data-dust'
  return points
}

function hex (h) { return [(h >> 16) & 255, (h >> 8) & 255, h & 255] }
function mix (a, b, t) { return a.map((v, i) => Math.round(v + (b[i] - v) * t)) }
