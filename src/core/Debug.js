import { AxesHelper, GridHelper } from 'three'
import Stats from 'three/addons/libs/stats.module.js'
import GUI from 'three/addons/libs/lil-gui.module.min.js'

/**
 * Developer tooling, active only when the URL contains `?debug`.
 *
 * This module is loaded with a dynamic `import()` from Game.js, so Vite splits it (and Stats +
 * lil-gui) into a separate chunk that normal players never download or execute.
 *
 * Provides:
 * - FPS / frame-time / memory panel (click it to cycle)
 * - lil-gui panel; other systems add folders through `ctx.debug?.addFolder(name)`
 * - live `renderer.info` readout (draw calls, triangles, GPU resources) for the performance budget
 * - world axes (X red, Y green, Z blue) and a 1 m ground grid
 * - `window.FOUYE` = the shared context, for poking at systems from the browser console
 *
 * Register it last in the Loop so it observes the frame after every other system has updated.
 */
export class Debug {
  /**
   * @param {object} opts
   * @param {object} opts.ctx shared game context (renderer, scene, camera, loop, events, config)
   * @param {typeof import('../config.js').config.debug} opts.config
   */
  constructor ({ ctx, config }) {
    this.ctx = ctx

    this.stats = new Stats()
    this.stats.dom.classList.add('debug-stats')
    document.body.appendChild(this.stats.dom)

    this.gui = new GUI({ title: 'FOUYE debug' })

    // Helpers are only visual references; they add draw calls, so they can be toggled off when
    // measuring the real scene's cost.
    this.helpers = [new AxesHelper(config.axesSize), new GridHelper(config.gridSize, config.gridSize, 0x335577, 0x1c2a3d)]
    // Small vertical offsets avoid z-fighting: when two surfaces share a depth, the depth test
    // can't decide which is in front, and they flicker. Axes sit above the grid, and the grid above the ground.
    this.helpers[0].position.y = 0.01
    this.helpers[1].position.y = 0.002
    this.helpers.forEach((h) => ctx.scene.add(h))

    this._buildRendererFolder()

    window.FOUYE = ctx
    console.info('[Debug] enabled; window.FOUYE holds the game context')
  }

  /**
   * Creates a lil-gui folder for a system's tweakables.
   * @param {string} name
   * @returns {GUI}
   */
  addFolder (name) {
    return this.gui.addFolder(name)
  }

  /** Called every frame by the Loop. */
  update () {
    this.stats.update()
    const { render, memory, programs } = this.ctx.renderer.webgl.info
    // renderer.info is reset at the start of each render, so these are the previous frame's numbers.
    this.info.drawCalls = render.calls
    this.info.triangles = render.triangles
    this.info.geometries = memory.geometries
    this.info.textures = memory.textures
    this.info.programs = programs?.length ?? 0
    this.info.fps = this.ctx.loop.delta > 0 ? Math.round(1 / this.ctx.loop.delta) : 0
  }

  /** Removes every debug artifact from the page and scene. */
  dispose () {
    this.stats.dom.remove()
    this.gui.destroy()
    this.helpers.forEach((h) => {
      h.removeFromParent()
      h.dispose()
    })
    if (window.FOUYE === this.ctx) delete window.FOUYE
  }

  /** @private */
  _buildRendererFolder () {
    const { renderer } = this.ctx
    const rendererConfig = this.ctx.config.renderer

    this.info = { fps: 0, drawCalls: 0, triangles: 0, geometries: 0, textures: 0, programs: 0 }
    const perf = this.gui.addFolder('Performance (renderer.info)')
    for (const key of Object.keys(this.info)) perf.add(this.info, key).listen().disable()

    const view = this.gui.addFolder('Renderer')
    view.add(rendererConfig, 'toneMappingExposure', 0, 3, 0.01).name('exposure')
      .onChange((v) => { renderer.webgl.toneMappingExposure = v })
    view.add(rendererConfig, 'maxPixelRatio', 0.5, 3, 0.25).name('max pixel ratio')
      .onChange(() => renderer.resize())
    view.add({ helpers: true }, 'helpers').name('axes + grid')
      .onChange((v) => this.helpers.forEach((h) => { h.visible = v }))
  }
}
