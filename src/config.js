/**
 * FOUYE central configuration — every tunable number lives here.
 *
 * Deliberately NOT frozen: in debug mode (`?debug`) lil-gui edits these values live,
 * and systems read them every frame where that makes sense.
 *
 * Units: 1 unit = 1 meter, angles in radians, times in seconds, colors as hex.
 */
export const config = {
  renderer: {
    antialias: true,
    /** Cap for devicePixelRatio. Retina/4K screens at DPR 3 would render 9× the pixels of DPR 1. */
    maxPixelRatio: 2,
    clearColor: 0x05070d,
    /** Brightness multiplier applied before tone mapping. */
    toneMappingExposure: 1.0,
    shadows: true
  },

  camera: {
    fov: 60, // vertical field of view, degrees
    near: 0.1,
    far: 500,
    position: { x: 7, y: 5, z: 9 },
    target: { x: 0, y: 0.5, z: 0 }
  },

  loop: {
    /** Largest frame delta (s) the simulation will accept. Prevents huge jumps after a tab switch. */
    maxDelta: 0.1
  },

  /** Temporary Phase 1 test scene. Replaced by the real world in Phase 4. */
  testScene: {
    groundSize: 30,
    groundColor: 0x34425e,
    cubeSize: 1.5,
    cubeColor: 0x3ee6ff,
    cubeSpinSpeed: 0.8, // radians per second (frame-rate independent)
    hemisphere: { skyColor: 0x9fc4ff, groundColor: 0x1a1426, intensity: 0.6 },
    sun: {
      color: 0xdfe9ff,
      intensity: 2.2,
      position: { x: 6, y: 12, z: 5 },
      shadowMapSize: 2048,
      shadowRadius: 3, // PCF filter radius in shadow-map texels (soft edge width)
      shadowBias: -0.0005,
      shadowNormalBias: 0.02,
      shadowExtent: 12 // half-size of the orthographic shadow frustum, meters
    }
  },

  debug: {
    /** Enabled by adding `?debug` to the URL. */
    queryFlag: 'debug',
    gridSize: 30,
    axesSize: 2
  }
}
