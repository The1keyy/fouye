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
    far: 500
  },

  /** Third-person orbit camera (Phase 2). Angles in radians. */
  thirdPerson: {
    pivotHeight: 1.45, // orbit around a point at chest/head height, not the feet
    distance: 5.5,
    minDistance: 2.5,
    maxDistance: 9,
    zoomPerPixel: 0.004, // meters of zoom per wheel pixel
    startYaw: 0, // 0 = camera behind the player, looking toward −Z
    startPitch: 0.32, // ~18° above the horizon
    minPitch: -0.52, // −30° (camera below the pivot, looking up)
    maxPitch: 1.05, // +60° (looking down)
    followSharpness: 14, // damping λ for the pivot following the player
    zoomSharpness: 10, // damping λ for distance changes
    minHeight: 0.3, // keep the camera above the ground plane
    /** Keyboard rotation (Q/R): top turn rate and how quickly it ramps up/down. */
    keyTurnSpeed: 2.2, // rad/s (~126°/s)
    keyTurnSharpness: 8, // damping λ: ~0.3 s to reach full speed, eases to a stop on release
    /** Reset (C): how quickly the camera swings back behind the player. */
    resetSharpness: 9
  },

  input: {
    /**
     * Keyboard-first, two-handed layout: right hand on the arrows (movement), left hand on
     * Q W E R / A S D F (camera + actions). Values are KeyboardEvent.code (physical key positions).
     * This is the ONLY place key codes appear; systems use the action names.
     * Phase column = when the action's behavior is implemented (bound now, ignored until then).
     */
    bindings: {
      // Movement (held)                                     implemented in
      moveForward: ['ArrowUp'], //                           Phase 2
      moveBack: ['ArrowDown'], //                            Phase 2
      moveLeft: ['ArrowLeft'], //                            Phase 2
      moveRight: ['ArrowRight'], //                          Phase 2
      sprint: ['ShiftLeft', 'ShiftRight'], //                Phase 2
      jump: ['Space'], //                                    Phase 3 (3.4)
      // Camera
      cameraLeft: ['KeyQ'], // held                          Phase 2
      cameraRight: ['KeyR'], // held                         Phase 2
      cameraReset: ['KeyC'], // press                        Phase 2
      // Actions (single press)
      inspect: ['KeyW'], //                                  Phase 6 (6.1)
      interact: ['KeyE'], //                                 Phase 6 (6.1)
      toggleNetworkView: ['KeyA'], //                        Phase 7 (7.4)
      openSecurity: ['KeyS'], //                             Phase 8 (8.2) / Phase 9 (9.2)
      resourceInfo: ['KeyD'], //                             Phase 6 (6.4)
      execute: ['KeyF'], //                                  Phase 7 (7.3) / Phase 8 / Phase 10
      // Interface
      objectives: ['Tab'], // held to show                   Phase 10 (10.1)
      pause: ['Escape'], // press                            Phase 5 (5.4)
      mute: ['KeyM'] // press                                Phase 11 (11.1)
    },
    /** Optional mouse look: click the canvas to capture the mouse and orbit with it. */
    mouseLook: true,
    mouseSensitivity: 0.0022, // radians of rotation per pixel of mouse movement
    invertY: false,
    /** Mouse samples larger than this (px) are treated as glitches and dropped. */
    maxMouseDelta: 300
  },

  player: {
    spawn: { x: 0, z: 6 },
    walkSpeed: 3.2, // m/s
    sprintSpeed: 6.2, // m/s (hold Shift)
    acceleration: 10, // damping λ toward the target velocity while a key is held
    deceleration: 12, // damping λ toward zero when no key is held
    turnSharpness: 12 // damping λ for the slerp toward the movement direction
  },

  character: {
    suitColor: 0x4b5875,
    panelColor: 0x93a3c4,
    darkColor: 0x262d3d,
    accentColor: 0x3ee6ff, // visor + light strips; zones will recolor this later
    accentIntensity: 1.6, // emissive multiplier (>1 reads as "neon" after tone mapping)
    gait: {
      minSpeed: 0.15, // below this the character counts as standing still
      walkStrideAngle: 0.42, // hip swing amplitude at walk speed (rad)
      sprintStrideAngle: 0.68, // at sprint speed
      stepHeight: 0.11, // peak ankle lift during the swing phase at walk speed (m)
      sprintStepHeight: 0.22, // at sprint speed
      armSwing: 0.85, // arm swing relative to leg swing
      lean: 0.16, // forward torso lean at full sprint (rad)
      twist: 0.22, // torso counter-rotation relative to hip swing
      blendSharpness: 8 // idle ↔ walk blend speed (λ)
    }
  },

  loop: {
    /** Largest frame delta (s) the simulation will accept. Prevents huge jumps after a tab switch. */
    maxDelta: 0.1
  },

  /** Temporary test scene (Phases 1–3). Replaced by the real world in Phase 4. */
  testScene: {
    groundSize: 60,
    gridColor: 0x4a5b7a,
    pillars: { count: 10, ringRadius: 14, color: 0x5a6784 },
    groundColor: 0x34425e,
    cubeSize: 1.5,
    cubeColor: 0x3ee6ff,
    cubeSpinSpeed: 0.8, // radians per second (frame-rate independent)
    hemisphere: { skyColor: 0x9fc4ff, groundColor: 0x2a2238, intensity: 1.0 },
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
