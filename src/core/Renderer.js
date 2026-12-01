import { ACESFilmicToneMapping, PCFShadowMap, SRGBColorSpace, WebGLRenderer } from 'three'

/**
 * Owns the WebGLRenderer and its canvas. Responsibilities:
 * - color management (sRGB output) and tone mapping
 * - shadow map configuration
 * - keeping the drawing buffer and camera aspect in sync with the container size
 * - capping the pixel ratio for performance
 * - WebGL context loss and cleanup
 *
 * The camera is passed in so resizing can update its aspect ratio. The renderer never creates scene content.
 */
export class Renderer {
  /**
   * @param {object} opts
   * @param {HTMLElement} opts.container element the canvas is appended to; its size drives the canvas size
   * @param {import('three').PerspectiveCamera} opts.camera camera whose aspect ratio follows the container
   * @param {typeof import('../config.js').config.renderer} opts.config renderer settings
   * @param {import('./EventBus.js').EventBus} [opts.events] optional bus; emits 'renderer:resize'
   * @throws {Error} if a WebGL 2 context cannot be created
   */
  constructor ({ container, camera, config, events = null }) {
    this.container = container
    this.camera = camera
    this.config = config
    this.events = events
    this.width = 0
    this.height = 0
    this.contextLost = false

    this.webgl = new WebGLRenderer({
      antialias: config.antialias, // MSAA on the default framebuffer: smooths polygon edges
      powerPreference: 'high-performance' // ask laptops with two GPUs for the discrete one
    })

    // CG CONCEPT: Color spaces.
    // Lighting math must happen in *linear* space, where doubling a value doubles the light energy.
    // Monitors expect *sRGB*-encoded values, a non-linear curve that gives more precision to dark
    // tones. three.js shades in linear space and converts to sRGB as the last step of each fragment
    // shader, so colors look correct and gradients don't look washed out.
    this.webgl.outputColorSpace = SRGBColorSpace

    // CG CONCEPT: Tone mapping.
    // Lit surfaces (especially emissive "neon" ones) can produce values above 1.0 (HDR).
    // Clamping them would flatten highlights to pure white. ACES Filmic is a film-like curve
    // that compresses highlights smoothly, keeps detail, and gives a cinematic contrast.
    // Exposure scales the scene's brightness before the curve is applied.
    this.webgl.toneMapping = ACESFilmicToneMapping
    this.webgl.toneMappingExposure = config.toneMappingExposure

    // CG CONCEPT: Shadow mapping (setup).
    // Shadows are a two-pass technique. First the scene is rendered from the light's point of view
    // into a depth texture (the shadow map). Then, while shading each pixel, its depth from the light
    // is compared with the stored depth: if something closer blocked the light, the pixel is in shadow.
    // PCF (percentage-closer filtering) takes several samples of that comparison and averages them,
    // which produces soft edges instead of jagged stair-steps. In three r0.187, PCFShadowMap does the
    // soft filtering itself, with the blur set by `light.shadow.radius`
    // (PCFSoftShadowMap was removed).
    this.webgl.shadowMap.enabled = config.shadows
    this.webgl.shadowMap.type = PCFShadowMap

    this.webgl.setClearColor(config.clearColor, 1)

    this.canvas = this.webgl.domElement
    this.canvas.setAttribute('aria-label', 'FOUYE 3D view')
    container.appendChild(this.canvas)

    this._onContextLost = (event) => {
      event.preventDefault() // tells the browser we want the context restored
      this.contextLost = true
      console.warn('[Renderer] WebGL context lost; waiting for restore…')
    }
    this._onContextRestored = () => {
      this.contextLost = false
      console.info('[Renderer] WebGL context restored')
    }
    this.canvas.addEventListener('webglcontextlost', this._onContextLost)
    this.canvas.addEventListener('webglcontextrestored', this._onContextRestored)

    // ResizeObserver follows the container itself, not just the window, so a layout change
    // that resizes #app is handled too.
    this._resizeObserver = new ResizeObserver(() => this.resize())
    this._resizeObserver.observe(container)
    this._watchPixelRatio()

    this.resize()
  }

  /** Effective pixel ratio: the device's ratio, capped by config for performance. */
  get pixelRatio () {
    return Math.min(window.devicePixelRatio || 1, this.config.maxPixelRatio)
  }

  /**
   * Matches the drawing buffer and the camera projection to the container's current CSS size.
   * Safe to call at any time; does nothing while the container has zero size (e.g. hidden).
   */
  resize () {
    const width = this.container.clientWidth
    const height = this.container.clientHeight
    if (width === 0 || height === 0) return

    // CG CONCEPT: Drawing buffer vs. CSS size.
    // The canvas has two sizes: its CSS size (how big it looks) and its drawing-buffer size
    // (how many pixels the GPU shades). On a high-DPI screen the buffer must be CSS × pixelRatio,
    // or the image is upscaled and blurry. `updateStyle = false` because CSS already makes the
    // canvas fill the container.
    this.webgl.setPixelRatio(this.pixelRatio)
    this.webgl.setSize(width, height, false)

    // CG CONCEPT: Projection matrix and aspect ratio.
    // A perspective camera maps a view frustum (a truncated pyramid) to clip space using its
    // projection matrix. That matrix depends on aspect = width / height. If the aspect isn't
    // updated, a resized window stretches every object. The matrix is cached, so it must be
    // recomputed explicitly.
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()

    this.width = width
    this.height = height
    this.events?.emit('renderer:resize', { width, height, pixelRatio: this.pixelRatio })
  }

  /**
   * Draws one frame.
   * @param {import('three').Scene} scene
   */
  render (scene) {
    if (this.contextLost) return
    this.webgl.render(scene, this.camera)
  }

  /** Releases GPU resources, listeners, and removes the canvas from the page. */
  dispose () {
    this._resizeObserver.disconnect()
    this._unwatchPixelRatio?.()
    this.canvas.removeEventListener('webglcontextlost', this._onContextLost)
    this.canvas.removeEventListener('webglcontextrestored', this._onContextRestored)
    this.webgl.dispose()
    this.canvas.remove()
  }

  /**
   * devicePixelRatio changes when the window moves to a monitor with a different density,
   * or when the browser zoom changes. Neither always fires a resize event, so a media query is used
   * that matches only the *current* ratio. When it stops matching, resize and re-arm with the new ratio.
   * @private
   */
  _watchPixelRatio () {
    const query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    const onChange = () => {
      this.resize()
      this._watchPixelRatio()
    }
    query.addEventListener('change', onChange, { once: true })
    this._unwatchPixelRatio = () => query.removeEventListener('change', onChange)
  }
}
