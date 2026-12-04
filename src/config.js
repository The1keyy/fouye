/**
 * FOUYE central configuration — every tunable number lives here.
 *
 * Deliberately NOT frozen: in debug mode (`?debug`) lil-gui edits these values live,
 * and systems read them every frame where that makes sense.
 *
 * Units: 1 unit = 1 meter, angles in radians, times in seconds, colors as hex.
 */
/** Results screen star reveal (13.4): seconds after the screen opens, and between stars. Shared by the star pop
 *  animation and the star chimes so you hear each star as it appears. */
const STAR_REVEAL = { delay: 0.45, step: 0.32 }

export const config = {
  renderer: {
    antialias: true,
    /** Cap for devicePixelRatio. Retina/4K screens at DPR 3 would render 9× the pixels of DPR 1. */
    maxPixelRatio: 2,
    clearColor: 0x05070d,
    /** Brightness multiplier applied before tone mapping. */
    toneMappingExposure: 1.0,
    shadows: true,
    /** Bloom post-processing (Phase 4.7, Should tier). Off on Low quality (Phase 5 presets). */
    bloom: { enabled: true, strength: 0.24, radius: 0.35, threshold: 0.72, smoothWidth: 0.6 } // soft knee (Phase 6 fix: no bloom flashing)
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
    minDistance: 2.2, // closest zoom: the character's shoulders fill the view, the camera never enters it
    maxDistance: 16, // farthest normal zoom: whole zones in view (V gives the elevated overview)
    zoomPerPixel: 0.0015, // relative zoom per wheel pixel (exponential): one 100-px notch ≈ 14 %
    keyZoomRate: 1.1, // Z/X held: distance changes by e^(1.1·t) → ×3 per second (Phase 11D)
    keyTiltSpeed: 1.1, // T/G held: top tilt rate (rad/s), eased like Q/R (Phase 11D)
    /** Camera views (Phase 11D): Settings → Camera view; C returns to the chosen one. */
    presets: {
      close: { distance: 3.2, pitch: 0.2 },
      standard: { distance: 5.5, pitch: 0.32 },
      wide: { distance: 10, pitch: 0.46 }
    },
    /** Overview (V): elevated view of the surroundings; its own zoom/tilt range, no camera collision (above everything). */
    overview: { distance: 44, pitch: 1.12, minDistance: 20, maxDistance: 60, minPitch: 0.75, maxPitch: 1.35 },
    transitionSharpness: 7, // damping λ for view changes (preset, overview in/out): ~0.4 s
    reducedTransitionSharpness: 40, // with "Reduce camera motion": ~0.08 s, no glide
    spawnIntro: { distanceScale: 1.8, pitchOffset: 0.16, sharpness: 3.2 }, // 13.4: menu → play glides in (~1 s) from wider and higher
    /** Collision lift: when an obstacle pulls the camera in closer than this fraction of the wanted distance, it rises over it. */
    liftThreshold: 0.6,
    maxLift: 0.55, // rad of extra pitch at most
    liftSharpness: 6,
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
    resetSharpness: 9,
    /** Camera collision (Phase 3): stay this far in front of obstacles, never closer than the minimum. */
    collisionPadding: 0.25,
    minCollisionDistance: 0.6,
    bodyProbeDrop: 0.6, // 2nd collision ray this far below the pivot (waist): a sign the head ray clears can't hide the body (11G.10)
    collisionRecoverSharpness: 6, // ease back out after the obstruction is gone
    /** Inspect framing (W, Phase 6): over-the-shoulder view that frames the player and the object. */
    focusDistance: 4.2,
    focusPitch: 0.2,
    focusBlend: 0.5, // pivot moves this fraction of the way from the player's head to the object
    focusYawOffset: 0.35, // rad: look past the player's shoulder instead of through their head
    focusSharpness: 5
  },

  /** Interaction (Phase 6): what counts as "near and in front of" an object, and the highlight. */
  interaction: {
    range: 1.6, // m from the object's edge
    minFacingDot: 0.3, // cos(≈72°): the object must be roughly in front of the player
    centerWeight: 0.6, // prefer objects straight ahead over ones at the edge of view
    stickiness: 0.35, // m of hysteresis so the highlight doesn't flicker between neighbors
    highlight: { intensity: 1.6, ringPadding: 0.35, fadeSharpness: 12 },
    resourceCard: { range: 14, refreshHz: 5 } // D card: nearest resource within 14 m; DOM refresh rate
  },

  /** Network traffic (Phase 7). */
  network: {
    packets: { capacity: 400, size: 0.13, lift: 0.17 }, // pooled instances; octahedron radius; height above the cable
    traffic: { speed: 9, requestsPerPacket: 150, processDelay: 0.25, fadeTime: 0.5 },
    prewarmSeconds: 25, // simulate this much traffic at boot so packets fill every cable immediately
    pendantRange: 3.5, // packets this close to the player make the pendant glow blue ("traffic")
    overlay: { maxDistance: 75, refreshHz: 4 }
  },

  /** Firewall sandbox (Phase 8). */
  firewall: {
    feedbackRange: 30, // pendant/toast feedback only within this distance of the gate (or with the console open)
    refreshHz: 4, // console counters
    fx: { maxShards: 384, maxRings: 16, shardLife: 0.9, ringLife: 0.8 }
  },

  /** Identity & access sandbox (Phase 9). */
  iam: {
    feedbackRange: 22, // pendant feedback only within this distance of the vault doors (or with the console open)
    tags: { maxDistance: 28, statusTime: 3 } // name tags above the team: visible range, result shown for 3 s
  },

  /** Challenge Mode (Phase 10): thresholds and timings per level. Percentages are 0–100. */
  /**
   * Audio (Phase 12). Every sound is synthesized with the Web Audio API (no audio files). Levels are bus gains
   * before the player's volume sliders; times are seconds; distances meters.
   */
  audio: {
    makeup: 3, // fixed gain between master and limiter: recipes are written quiet (peaks ≤ 0.2) and lifted here
    rampTime: 0.08, // s: smooth gain changes (volume sliders, mute) without clicks
    duck: { paused: 0.35, menuAmbience: 0.25 }, // bus factors in the pause menu / main menu
    mix: { music: 0.55, ambience: 0.7, sfx: 0.9 }, // internal bus levels (the mix), times the sliders
    maxVoices: 14, // simultaneous one-shot sounds; more are skipped (low priority first)
    listenerHz: 10, // how often the listener follows the player (positional audio)
    toastDedupe: 0.3, // s: a toast's generic sound is skipped if a specific sound just played
    positional: { refDistance: 3, maxDistance: 34, rolloff: 1 }, // one-shots in the world (gate, doors, dog)
    // Footsteps (12.6): one sound per foot plant (gait phase 0 and 0.5) while grounded and faster than minSpeed;
    // above runSpeed the run variant. Landings softer than minLanding m/s (step-downs) are silent.
    steps: { minSpeed: 0.4, runSpeed: 4.7, walkGain: 0.8, runGain: 1, pawGain: 0.55, minLanding: 2.5, hardLanding: 9 },
    // Byte (12.6): a bark at most every barkCooldown s, only on some arrivals; a few pants after running a while.
    dog: { barkCooldown: 45, barkChance: 0.5, pantAfterRun: 3, runSpeed: 3.6, pantCount: 4, pantGap: 0.34, pantCooldown: 20, happyCooldown: 4 },
    // District beds (12.3): one quiet positional loop per district; linear falloff → silent beyond `reach` (m), so
    // at most two are ever heard together. Beds beyond reach + cullMargin are disconnected (no processing).
    beds: {
      hub: { at: [0, 0], reach: 16, level: 0.22 },
      compute: { at: [-38, 0], reach: 24, level: 0.5 },
      security: { at: [30, 0], reach: 22, level: 0.4 },
      identity: { at: [0, -40], reach: 22, level: 0.45 },
      harborwalk: { at: [44, 33], reach: 20, level: 0.5 }
    },
    cullMargin: 3,
    // Event wiring (12.4): minimum seconds between two plays of the same sound group, the packet tick rate and
    // the door timing (VaultDoorFX: open 2.2 s, eased close 0.5 s).
    events: {
      cooldown: { ui: 0.05, arrive: 1.5, objective: 0.6, rules: 0.15, pendant: 1.5, breach: 1.5, warn: 3, infra: 0.25, request: 0.2, iam: 0.3, preview: 0.15, toast: 0.4 },
      packetGap: 0.16, // s between two packet ticks of the same kind (a busy wave is a calm, steady pattern)
      packetGain: 0.8,
      doorClose: 1.7,
      starDelay: STAR_REVEAL.delay, starStep: STAR_REVEAL.step // after the results screen opens (challenge:results)
    },
    equipTick: { every: [3, 9], gain: 0.5 }, // s between soft equipment ticks near the servers
    // Music (12.3): one generative pad; a chord every `chordTime` s, a soft pluck every `pluck` s (by mood).
    music: {
      chordTime: 9, glide: 2.5, fadeIn: 4,
      moods: {
        menu: { level: 1, cutoff: 1400, pluck: [3, 6] },
        play: { level: 0.7, cutoff: 900, pluck: [7, 13] },
        focus: { level: 0.75, cutoff: 1150, pluck: [4, 7] }
      }
    }
  },
  challenges: {
    starReveal: STAR_REVEAL,
    helpAfter: 45, // s on one objective before Tab also shows the more detailed help
    nudgeAfter: 60, // s on one objective before a one-time "Hold Tab for a hint" reminder
    // demand: this level's traffic profile (CloudInfrastructure.demandCurve shape), 1030–1250 req/s: the 3
    // servers asked for (3 × 420 = 1260) are never overloaded, while 2 cannot keep up (≈ 78 % answered if the
    // failure is ignored → not a pass; fixed within ~20 s → ≥ 90 %; a 4th server online beforehand → 100 %).
    bringItOnline: { serversNeeded: 3, watchTime: 60, failAt: 8, failServer: 'web1', passService: 80, goodService: 90, demand: { mean: 1140, slow: 80, fast: 30 } },
    holdTheLine: { waves: 3, passPct: 90, maxStrikes: 3, leanRules: 4, settle: 4.5 },
    leastPrivilege: { maxStrikes: 3, walkSpeed: 2.6 }
  },

  /** HUD (Phase 5). */
  hud: { maxToasts: 2, toastDuration: 3.5 }, // Notification v2: at most 2 on screen (DESIGN_SYSTEM §4)

  /** Main-menu attract camera: slow orbit around the hub's cloud core. */
  menuCamera: { radius: 27, height: 11, speed: 0.05, lookHeight: 2.5 },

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
      zoomIn: ['KeyZ'], // held                              Phase 11D (approved 2026-12-02)
      zoomOut: ['KeyX'], // held                             Phase 11D
      tiltUp: ['KeyT'], // held                              Phase 11D
      tiltDown: ['KeyG'], // held                            Phase 11D
      overview: ['KeyV'], // press                           Phase 11D
      campusMap: ['KeyN'], // press: reserved                Phase 11F (full campus map)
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
      mute: ['KeyM'], // press                               Phase 12 (audio)
      confirm: ['Enter'], // press: next tutorial step         Phase 11F (gameplay never used Enter)
      back: ['Backspace'] // press: previous tutorial step     Phase 11F
    },
    /** Optional mouse look: click the canvas to capture the mouse and orbit with it. */
    mouseLook: true,
    mouseSensitivity: 0.0022, // radians of rotation per pixel of mouse movement
    invertY: false,
    /** Mouse samples larger than this (px) are treated as glitches and dropped. */
    maxMouseDelta: 300
  },

  player: {
    spawn: { x: 0, z: 18 }, // overwritten by the world's spawn anchor
    walkSpeed: 3.2, // m/s
    sprintSpeed: 6.2, // m/s (hold Shift)
    // Phase 11D tuning (measured): 90 % of sprint speed in 0.18 s (was 0.23), stop from a sprint in 0.34 m
    // (was 0.47), turn around in 0.17 s (was 0.20). Snappy but still eased (no instant starts or stops).
    acceleration: 13, // damping λ toward the target velocity while a key is held
    deceleration: 16, // damping λ toward zero when no key is held
    turnSharpness: 15, // damping λ for the slerp toward the movement direction
    // Body (collision capsule seen as a circle from above) — Phase 3
    radius: 0.35, // m
    height: 1.8, // m
    stepHeight: 0.3, // ledges up to this height are walked onto instead of blocking
    // Gravity and jumping — Phase 3
    gravity: 22, // m/s² (stronger than Earth's 9.81 for a snappy, game-like arc)
    jumpHeight: 1.2, // m apex height; the launch speed is derived from it
    maxFallSpeed: 30, // m/s terminal velocity
    airControl: 0.3, // fraction of ground acceleration available while airborne
    coyoteTime: 0.1, // s after walking off a ledge during which a jump still works
    jumpBufferTime: 0.12, // s a jump press is remembered before landing
    fallResetY: -15, // safety net: below this height the player is returned to the spawn point
    /** Stuck hint (Phase 11D): moving keys held this long while covering less than `stuckDistance` → offer a reset. */
    stuckTime: 2.5,
    stuckDistance: 0.4,
    stuckHintCooldown: 25
  },

  character: {
    /**
     * Premium streetwear palette (sRGB hex). Skin is a rich deep brown; tattoo ink is near-black with
     * red accents that echo the bandana and sneakers.
     */
    palette: {
      skin: 0x6f4128,
      ink: 0x17100d, // tattoo line work
      inkAccent: 0x9e1c24, // red tattoo accents
      lips: 0x4b2a22,
      mouthLine: 0x2a1511,
      brow: 0x120d0b,
      lash: 0x0e0a09,
      eyeWhite: 0xf2ede6,
      iris: 0x3b2112,
      pupil: 0x0a0706,
      hair: 0x18120f, // barrel twists, scalp
      bandana: 0xc0141f, // red bandana
      bandanaPattern: 0xf3e7d3, // paisley
      bandanaDark: 0x5e0a10,
      gold: 0xe3b14a, // Cuban chain, bracelet, buckle (metallic)
      pants: 0x16171b, // black cargo
      pocket: 0x202127,
      waistband: 0xc8202a, // red boxer waistband (shows above the sagging pants); left wrist band
      waistbandStripe: 0x101012,
      belt: 0x0c0c0e,
      shoe: 0x141418, // black upper
      shoeRed: 0xd11f2a, // red midsole, heel, side panel, laces
      sole: 0x0e0e10
    },
    /** Signature cloud/shield/keyhole pendant (SecurityPendant + swing in CharacterAnimator). */
    pendant: {
      size: 1.15, // ≈ 12.5 cm wide: chunky and readable at gameplay distance
      goldColor: 0xe3b14a,
      roughness: 0.22,
      envMapIntensity: 1.4,
      glow: 1.5, // emissive strength in active states (higher saturates toward white after ACES tone mapping)
      swing: {
        stiffness: 42, // 1/s² (pendulum spring)
        damping: 4.2, // 1/s: low = more swing
        accelGain: 0.05, // rad per m/s² of forward acceleration (lags behind)
        runBounce: 0.07, // rad bounce with the stride
        turnGain: 0.06, // rad per (rad/s · m/s) sideways swing when turning
        airFloat: 0.45, // rad lift while falling
        landKick: 2.6, // rad/s impulse on landing
        maxForward: 0.9, // rad (away from the chest)
        maxBack: 0.05 // rad (toward the chest: it rests on it)
      }
    },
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
    },
    jump: {
      airBlendSharpness: 12, // ground ↔ airborne pose blend speed (λ)
      tuckLift: 0.36, // lead ankle lift at takeoff (m)
      fallLift: 0.08, // lead ankle lift while falling: legs reach for the ground (m)
      legForward: 0.16, // lead foot forward offset in the air (m)
      armRaise: 0.6, // forward arm raise at takeoff (rad)
      armSpread: 0.45, // extra outward arm angle in the air (rad)
      landDip: 0.14, // max hip drop on a hard landing (m)
      landDuration: 0.28, // dip down-and-up time (s)
      hardLandingSpeed: 12 // landing speed (m/s) that produces the full dip
    },
    /** Secondary motion of the locs (damped spring on the `hair` bone). */
    hair: {
      stiffness: 55, // spring constant (1/s²): higher = snappier
      damping: 7, // 1/s: lower = more bounce
      runTrail: 0.32, // rad the locs trail back at full sprint
      airLift: 0.25, // rad the locs float when falling / drag when rising
      landKick: 2.2 // rad/s impulse on a hard landing
    },
    blink: { interval: 3.8, duration: 0.13 } // seconds (interval is randomized ±40%)
  },

  /** Dog companion (Phase 3.9). Name is a placeholder the user may change. */
  companion: {
    name: 'Byte',
    enabled: true,
    palette: {
      coat: 0x7a4f30, // warm brown
      coatDark: 0x4f3220, // ears, brows, lower jaw, back paws
      white: 0xece4d6, // chest blaze, muzzle, front socks
      nose: 0x181314,
      eye: 0x1c120b,
      tongue: 0xd8697a,
      chain: 0xa08f6c, // vintage brass-steel (metallic, slightly worn: roughness 0.42)
    },
    accentColor: 0x3ee6ff, // collar tag glow (matches the player's accent)
    accentIntensity: 1.6,
    // Body for collision (the dog walks around obstacles; it doesn't jump)
    radius: 0.28,
    height: 0.6,
    stepHeight: 0.3,
    // Following
    followDistance: 1.5, // m behind the player
    sideOffset: 0.85, // m to the player's side
    arriveRadius: 0.25, // m: inside this the dog is "there"
    arriveGain: 2.4, // desired speed per meter of remaining distance (1/s)
    runSpeed: 7.0, // m/s cap (faster than the player's sprint, so it keeps up)
    acceleration: 7, // damping λ toward the desired velocity
    turnSharpness: 9, // λ while moving
    idleTurnSharpness: 3, // λ turning to face the player while standing
    personalSpace: 0.9, // m: closer than this, the dog steps away
    separationGain: 4,
    pathClearAhead: 3.5, // m: in front of a moving player, the dog steps out of the path…
    pathClearWidth: 1.1, // m: …if it's within this distance of the path line
    pathClearGain: 6,
    pathClearMinSpeed: 2, // m/s minimum sidestep while in the path
    sitAfter: 3, // s of stillness before sitting
    stuckDistance: 2.5, // m from its slot…
    stuckSpeed: 0.4, // …while moving slower than this (m/s)…
    stuckTimeout: 1.5, // …for this long (s) → recover by reappearing in its slot
    lagDistance: 6, // m behind the player…
    lagClosingSpeed: 0.5, // …and closing the gap slower than this (m/s) also counts as stuck (Phase 11G.4)
    lagSmoothing: 4, // λ smoothing the closing speed
    teleportDistance: 16, // m: farther than this, it catches up instantly
    anim: {
      walkSwing: 0.42, // trot leg swing amplitude (rad)
      runSwing: 0.85, // gallop leg swing
      gallopFrom: 3.6, // m/s where the trot starts turning into a gallop
      gallopFull: 5.4, // m/s of full gallop
      gallopStride: 1.5, // m per gallop cycle
      gallopFlex: 0.13, // spine flex / body pitch at a gallop (rad)
      gallopBob: 0.05, // m
      bob: 0.025, // body bounce (m)
      sitPitch: 0.45, // chest-up angle when sitting (rad)
      sitDrop: 0.1, // hips down (m)
      sitHindFold: 1.25, // back legs fold forward (rad)
      celebrateTime: 1.4, // s: level-complete celebration (Phase 10, 10.7): one spin, two hops, fast wag
      celebrateHop: 0.14, // m
      wagSpeedIdle: 9, // rad/s of wag phase
      wagSpeedMove: 16,
      wagAmountIdle: 0.35, // rad
      wagAmountMove: 0.6
    }
  },

  loop: {
    /** Largest frame delta (s) the simulation will accept. Prevents huge jumps after a tab switch. */
    maxDelta: 0.1
  },

  /** The Cloud Campus (Phase 4): backdrop and platform. */
  world: {
    platformSize: 120, // m (square, centered on the origin)
    tileSize: 4, // m per floor tile
    fogColor: 0x0b1424, // horizon color = fog color, so distant geometry dissolves into the sky
    fogDensity: 0.0105,
    skyTop: 0x03050c,
    skyBottom: 0x07060e,
    skyRadius: 400,
    starDensity: 0.03, // fraction of sky grid cells holding a star
    dustCount: 700,
    dustColor: 0x5fd6ff,
    dustSize: 0.45,
    glowPulse: 0.12 // ± fraction of glow brightness ("breathing" lights)
  },

  /** Lighting rig (Phase 4). Night campus: cool moon key, neon accents. */
  lighting: {
    hemisphere: { sky: 0x5b6fa6, ground: 0x15101f, intensity: 0.55 },
    key: {
      color: 0xc6d6ff,
      intensity: 1.7,
      direction: [16, 30, 11], // from the target toward the light
      distance: 40, // m from the focus point
      shadowMapSize: 2048,
      shadowRadius: 3,
      shadowBias: -0.0005,
      shadowNormalBias: 0.045, // offset along the surface normal: removes acne on grazing faces
      shadowExtent: 18 // half-size of the shadow area around the player (m) → texel ≈ 1.8 cm
    },
    fill: { color: 0x9fb4ff, intensity: 0.45 },
    environmentIntensity: 0.3, // image-based ambient + reflections on every PBR surface
    landmarkIntensity: 5, // point lights at landmarks (candela, decay 2)
    landmarkDistance: 18
  },

  debug: {
    /** Enabled by adding `?debug` to the URL. */
    queryFlag: 'debug',
    gridSize: 30,
    axesSize: 2
  }
}
