import { PerspectiveCamera, Scene, Vector3 } from 'three'
import { EventBus } from './core/EventBus.js'
import { Loop } from './core/Loop.js'
import { Renderer } from './core/Renderer.js'
import { InputManager } from './core/InputManager.js'
import { CollisionWorld } from './physics/CollisionWorld.js'
import { createReflectionMap } from './world/reflectionMap.js'
import { Player } from './player/Player.js'
import { Companion } from './companion/Companion.js'
import { ThirdPersonCamera } from './player/ThirdPersonCamera.js'
import { CameraModes } from './player/CameraModes.js'
import { StuckWatch } from './player/StuckWatch.js'
import { HUD } from './ui/HUD.js'
import { Settings } from './core/Settings.js'
import { Storage } from './utils/storage.js'
import { createSettingsPanel } from './ui/panels/SettingsPanel.js'
import { World } from './world/World.js'
import { ZONE_COLORS } from './world/materials.js'
import { InteractionSystem } from './interaction/InteractionSystem.js'
import { createTerminalInteractables } from './interaction/worldInteractables.js'
import { TERMINALS } from './content/terminals.js'
import { Progress } from './core/Progress.js'
import { TerminalReader } from './interaction/TerminalReader.js'
import { InfrastructureController } from './interaction/InfrastructureController.js'
import { PacketRenderer } from './visuals/PacketRenderer.js'
import { TrafficController } from './interaction/TrafficController.js'
import { FreeRoamMode } from './modes/FreeRoamMode.js'
import { FirewallController } from './interaction/FirewallController.js'
import { FirewallGateFX } from './visuals/FirewallGateFX.js'
import { IAMController } from './interaction/IAMController.js'
import { NpcCrowd } from './visuals/NpcCrowd.js'
import { VaultDoorFX } from './visuals/VaultDoorFX.js'
import { SignRenderer } from './visuals/SignRenderer.js'
import { SIGNS } from './content/signage.js'
import { NavigationSystem } from './navigation/NavigationSystem.js'
import { LocationHud } from './ui/LocationHud.js'
import { CameraHud } from './ui/CameraHud.js'
import { Minimap } from './ui/Minimap.js'
import { createCampusMapPanel } from './ui/panels/CampusMapPanel.js'
import { Tutorial } from './modes/Tutorial.js'
import { TutorialCard } from './ui/TutorialCard.js'
import { KeyHelp } from './modes/KeyHelp.js'
import { createNavigatePanel } from './ui/panels/NavigatePanel.js'
import { NavigationVisuals } from './visuals/NavigationVisuals.js'
import { WaypointMarker } from './ui/WaypointMarker.js'
import { PRINCIPALS } from './content/iam.js'
import { applySettings, GameFlow } from './modes/GameFlow.js'
import { ChallengeMode } from './modes/ChallengeMode.js'
import { createAudio } from './audio/setupAudio.js'
import { SoundStatus } from './ui/SoundStatus.js'

/**
 * Update order (Loop `order` values; lower runs first). Input first so every system sees the same
 * frame of input; the camera after the player so it frames the player's *new* position (otherwise
 * the camera lags one frame and the character appears to jitter).
 */
/**
 * Debug mode (`?debug`: stats, lil-gui, `window.FOUYE`) exists in development and local builds, where the browser
 * test suites use it. The public site is built with `VITE_DEBUG=off` (GitHub Pages workflow, 13.9): the condition is
 * then the constant `false`, so the Debug chunk is not even emitted and `?debug` does nothing.
 */
const DEBUG_ALLOWED = import.meta.env.VITE_DEBUG !== 'off'

const ORDER = { input: -100, flow: -90, player: 0, companion: 5, interaction: 8, camera: 10, world: 20, debug: 1000 }

/**
 * Composition root: creates every shared service, wires them into the `ctx` object, registers
 * systems with the loop, and owns teardown. Systems receive what they need from `ctx` instead
 * of importing singletons (see ARCHITECTURE.md §2).
 */
export class Game {
  /**
   * @param {object} opts
   * @param {HTMLElement} opts.container canvas host (#app)
   * @param {HTMLElement} opts.uiRoot HTML overlay root (#ui-root)
   * @param {typeof import('./config.js').config} opts.config
   */
  constructor ({ container, uiRoot, config }) {
    this.container = container
    this.uiRoot = uiRoot
    this.config = config
    /** @type {GameContext | null} */
    this.ctx = null
    this.systems = []
  }

  /**
   * Builds the context and the initial scene. Async because debug tooling is loaded on demand and
   * because it pauses between build steps so the loading screen can show progress.
   * @param {object} [opts]
   * @param {(fraction: number, label: string) => (Promise<void>|void)} [opts.onProgress] awaited after
   *   each step (the loading screen uses it to repaint before the next synchronous step)
   * @throws {Error} if WebGL 2 is unavailable (the Renderer can't create a context)
   */
  async init ({ onProgress = () => {} } = {}) {
    const { config } = this
    await onProgress(0.05, 'Starting the renderer…')
    const events = new EventBus()

    // CG CONCEPT: Perspective camera and the view frustum.
    // The camera defines a frustum: a pyramid with its tip cut off, set by the vertical field of view,
    // aspect ratio, and near/far clipping planes. Only geometry inside it is drawn. The projection matrix
    // maps this volume into a cube (clip space) and divides by depth, so distant objects appear smaller.
    // near/far should be as tight as possible: depth-buffer precision is spread across that range.
    const c = config.camera
    // Aspect is set by Renderer.resize(); position/orientation by ThirdPersonCamera.
    const camera = new PerspectiveCamera(c.fov, 1, c.near, c.far)

    const renderer = new Renderer({ container: this.container, camera, config: config.renderer, events })

    // CG CONCEPT: Scene graph.
    // The Scene is the root of a tree of Object3Ds. Each node stores a transform (position, rotation,
    // scale) relative to its parent. The renderer walks the tree, multiplying parent × child matrices
    // to get each object's world matrix. Moving a parent moves all of its children.
    const scene = new Scene()

    const loop = new Loop({
      setAnimationLoop: (callback) => renderer.webgl.setAnimationLoop(callback),
      render: () => renderer.render(scene),
      maxDelta: config.loop.maxDelta
    })

    const input = new InputManager({ element: renderer.canvas, config: config.input, events })

    // Static box colliders with an implicit floor at y = 0 (world zones register their boxes here).
    const collision = new CollisionWorld({ floorY: 0, scene })

    // Pre-filtered studio reflections for metals (gold chain/pendant, dog chain). Per-material for now.
    const reflections = createReflectionMap(renderer.webgl)
    this._own(reflections)

    /** @type {GameContext} */
    const ctx = { config, events, camera, renderer, scene, loop, input, collision, uiRoot: this.uiRoot, debug: null }
    this.ctx = ctx

    if (DEBUG_ALLOWED && isDebugEnabled(config.debug.queryFlag)) {
      const { Debug } = await import('./core/Debug.js') // separate chunk; never loaded otherwise
      ctx.debug = new Debug({ ctx, config: config.debug })
      this._register(ctx.debug, ORDER.debug)
    }

    this._register(input, ORDER.input)
    await onProgress(0.2, 'Building the Cloud Campus…')

    // The Cloud Campus: lighting, backdrop, zones, colliders. Built first so the spawn point and
    // colliders exist before the player and camera are placed. The same prefiltered environment
    // that makes gold reflect also lights every PBR surface softly (image-based ambient).
    const world = new World({ scene, collision, config, environment: reflections.texture })
    ctx.world = world
    const spawn = world.anchors.spots.spawn
    config.player.spawn.x = spawn.x
    config.player.spawn.z = spawn.z

    await onProgress(0.55, 'Waking up the engineer and Byte…')

    // Campus signage (Phase 11C): every sign's text on one canvas atlas, one merged mesh, one draw call.
    ctx.signs = this._own(new SignRenderer({
      scene, signs: SIGNS, colors: ZONE_COLORS, anisotropy: Math.min(8, renderer.webgl.capabilities.getMaxAnisotropy())
    }))

    // Network packets (Phase 7): one InstancedMesh riding the world's cable curves.
    ctx.packets = this._own(new PacketRenderer({ scene, curves: world.network.curves, config: config.network.packets }))

    // Bloom post-processing: HDR glow around the neon (>1.0 emissive colors).
    renderer.enableBloom(scene, config.renderer.bloom)

    // The player needs the camera's yaw (camera-relative movement) and the camera needs the player
    // (follow target). A closure breaks the cycle: the yaw is read at update time, after both exist.
    let cameraRig = null
    const player = new Player({ scene, input, config, collision, events, envMap: reflections.texture, getCameraYaw: () => cameraRig.yaw })
    cameraRig = new ThirdPersonCamera({
      camera, input, collision, target: player.object3D, config: config.thirdPerson, inputConfig: config.input
    })
    ctx.player = player
    ctx.cameraRig = cameraRig
    // Camera views (Phase 11D): Close / Standard / Wide presets and the V overview; runs just before the rig.
    ctx.cameraModes = new CameraModes({ rig: cameraRig, input, events, config: config.thirdPerson })
    if (config.companion.enabled) {
      ctx.companion = new Companion({ scene, collision, envMap: reflections.texture, config: config.companion, target: player.controller })
    }
    world.followTarget = player.object3D // shadow area follows the player

    // Save data (localStorage, key fouye:v1): settings + learning progress share one store.
    const storage = new Storage()
    ctx.progress = new Progress({ storage, terminals: TERMINALS, events })

    // Game flow (BOOT → MENU ⇄ FREE_ROAM ⇄ PAUSED): menus, pause, what runs when.
    const flow = new GameFlow({ ctx })
    ctx.flow = flow
    this._register(flow, ORDER.flow)

    // Settings (persisted in localStorage): applied now and on every change.
    const settings = new Settings({ storage, events })
    ctx.settings = settings
    applySettings(settings, ctx)
    ctx.cameraModes.setPreset(settings.get('cameraView'), { distance: settings.get('cameraDistance'), animate: false })
    events.on('settings:changed', ({ key }) => {
      // Choosing a camera view sets its distance too (the slider can then fine-tune it).
      if (key === 'cameraView' || key === '*') {
        const view = settings.get('cameraView')
        ctx.cameraModes.setPreset(view, { animate: false })
        if (key === 'cameraView') return settings.set('cameraDistance', config.thirdPerson.presets[view].distance)
      }
      applySettings(settings, ctx)
      // Live preview of the camera settings behind the (paused) Settings panel; in the overview they apply on exit.
      if ((key === 'cameraDistance' || key === '*') && !ctx.cameraModes.overview) {
        cameraRig.targetDistance = cameraRig.defaultView.distance
        cameraRig.pitch = cameraRig.defaultView.pitch
        cameraRig.pitchGoal = null
        cameraRig.snap()
      }
    })
    flow.setSettingsPanel(createSettingsPanel(flow.ui, settings, { bindings: config.input.bindings }))
    const living = () => flow.living // MENU + FREE_ROAM: frozen while PAUSED
    const gameplay = () => flow.gameplay // FREE_ROAM only
    this._register(player, ORDER.player, living)
    this._register(ctx.cameraModes, ORDER.camera - 1, gameplay)
    // Stuck hint (Phase 11D): trying to move without getting anywhere → offer Reset position.
    this._register(new StuckWatch({ input, player: player.controller, events, config: config.player }), ORDER.player + 1, gameplay)
    events.on('player:stuck', () => events.emit('hud:toast', { title: 'Stuck?', text: 'Esc → Reset position moves you to the nearest open spot.', kind: 'warning', duration: 6 }))
    this._register(cameraRig, ORDER.camera, gameplay)
    if (ctx.companion) this._register(ctx.companion, ORDER.companion, living)
    this._register(world, ORDER.world, living)
    this._register(collision, ORDER.world) // per-frame: only keeps debug wireframes in sync

    // HUD: prompts, toasts, crosshair, objectives (shown only while playing). Toast timers age with
    // the frame dt, so they freeze while paused like everything else.
    ctx.hud = this._register(new HUD({ root: this.uiRoot, events, bindings: config.input.bindings, config: config.hud }), ORDER.world, living)

    // Interaction (Phase 6): nearest object in front of the player → highlight, prompts, E/W/D events.
    // After the player (uses this frame's position) and before the camera (inspect framing).
    const interaction = new InteractionSystem({
      scene, input, events, hud: ctx.hud, ui: flow.ui, player: player.controller, cameraRig,
      config: config.interaction, bindings: config.input.bindings, colors: ZONE_COLORS,
      onTry: () => ctx.traffic?.sendProbe() // inspect card "Try it" (Phase 11F)
    })
    createTerminalInteractables(world.anchors.terminals, TERMINALS).forEach((it) => interaction.add(it))
    ctx.interaction = this._register(interaction, ORDER.interaction, gameplay)
    // Info terminals: E reads one (panel + discovery); the HUD counter shows n/16 and persists.
    ctx.terminals = this._own(new TerminalReader({
      events, ui: flow.ui, progress: ctx.progress, content: TERMINALS, interaction, bindings: config.input.bindings
    }))
    ctx.hud.setDiscovery(ctx.progress.count, ctx.progress.total)
    // Interactive infrastructure (6.4): gateway → load balancer → servers → database/storage, with states,
    // status lights and the live resource card (D). Animates in the menu too (living).
    ctx.infrastructure = this._register(new InfrastructureController({
      scene, events, interaction, hud: ctx.hud, player: player.controller, anchors: world.anchors,
      rackColor: ZONE_COLORS.compute, bindings: config.input.bindings, config: config.interaction.resourceCard
    }), ORDER.world, living)
    // Network traffic (7.3): packets follow the infrastructure's state; F sends a test request.
    ctx.traffic = this._register(new TrafficController({
      events, input, infra: ctx.infrastructure.model, renderer: ctx.packets, lengths: world.network.lengths,
      player: player.controller, isPlaying: gameplay, config: config.network
    }), ORDER.world, living)
    // Firewall (Phase 8): rules judge packets at the security gate; S / E at the gate opens the console.
    const gate = world.network.nodes.firewall
    const gatePoint = new Vector3(gate.x, gate.y + config.network.packets.lift, gate.z)
    ctx.firewall = this._register(new FirewallController({
      events, input, ui: flow.ui, interaction, traffic: ctx.traffic, storage, progress: ctx.progress, gatePoint, player: player.controller,
      isPlaying: gameplay, bindings: config.input.bindings, config: config.firewall,
      fx: new FirewallGateFX({ scene, field: world.kit.objects.find((o) => o.name === 'firewall-field') ?? null, gate: { x: gate.x, z: gate.z, yaw: Math.PI / 2 }, config: config.firewall.fx })
    }), ORDER.world, living)

    // Identity & access (Phase 9): the team walks to the vault doors; IAM decides each attempt; the console's
    // second tab edits who has which policy.
    ctx.iam = this._register(new IAMController({
      events, storage, progress: ctx.progress, player: player.controller, isPlaying: gameplay,
      isConsoleOpen: () => flow.ui.isShowing(ctx.firewall.console.id), random: ctx.traffic.sim.random, config: config.iam,
      tagView: { parent: ctx.hud.el, camera, viewport: renderer.canvas },
      interaction,
      openIdentity: (doorId) => { ctx.firewall.openConsole(); ctx.firewall.console.showTab('iam'); ctx.firewall.console.iamTab.setTestDoor(doorId) },
      crowd: new NpcCrowd({ scene, people: PRINCIPALS }),
      doors: new VaultDoorFX({ scene, doors: world.anchors.doors, baseColor: ZONE_COLORS.identity })
    }), ORDER.world, living)
    ctx.iam.view = ctx.firewall.console.attachIam(ctx.iam.iam, (who, action, door) => ctx.iam.test(who, action, door))
    ctx.firewall.console.showTab('firewall')

    // Free Roam (7.4): network view (A), first-steps checklist; runs only while playing.
    ctx.freeRoam = this._register(new FreeRoamMode({
      events, input, hud: ctx.hud, progress: ctx.progress, camera, viewport: renderer.canvas,
      infrastructure: ctx.infrastructure, firewall: ctx.firewall, bindings: config.input.bindings, config: config.network.overlay,
      // Active OR about to start: on the first Free Roam the checklist must not announce a step (and trigger
      // its guidance toast) in the frame before the tutorial starts (Phase 11G, G1).
      isTutorialActive: () => (ctx.tutorial?.active || ctx.tutorial?.due || ctx.challenge?.active) ?? false
    }), ORDER.world, gameplay)

    // Navigation (Phase 11C): district tracking (zone banner + "You are here"), destinations chosen in the
    // Navigate panel (pause menu, or E at a hub directory) or suggested by the first-steps checklist.
    ctx.locationHud = this._register(new LocationHud({ hud: ctx.hud, events }), ORDER.world, gameplay)
    const navPanel = { panel: null }
    ctx.nav = this._register(new NavigationSystem({
      events, player: player.controller, collision, terminals: world.anchors.terminals, progress: ctx.progress,
      interaction, directories: SIGNS.filter((s) => s.front.interactive), openPicker: () => flow.ui.open(navPanel.panel),
      getAssist: () => settings.get('navAssist') // Settings → Navigation help (Full / Minimal / Off)
    }), ORDER.world, gameplay)
    navPanel.panel = createNavigatePanel(flow.ui, {
      nav: ctx.nav,
      onChoose: (id) => { ctx.nav.setDestination(id); flow.returnToPlay() },
      onStop: () => { ctx.nav.clearDestination(true); flow.returnToPlay() },
      onSettings: () => flow.panels.settings && flow.ui.open(flow.panels.settings)
    })
    flow.setNavigatePanel(navPanel.panel)
    // Guidance visuals: route + path chevrons and the destination beacon (3 draw calls), screen waypoint.
    const getAssist = () => ctx.nav.getAssist()
    const reducedMotion = () => ctx.reducedMotion ?? false // Settings → Reduce camera motion, or the OS setting
    ctx.navVisuals = this._register(new NavigationVisuals({ scene, events, player: player.controller, colors: ZONE_COLORS, getAssist, reducedMotion }), ORDER.world, gameplay)
    ctx.waypoint = this._register(new WaypointMarker({ hud: ctx.hud, events, camera, viewport: renderer.canvas, getAssist }), ORDER.camera + 1, gameplay)
    // Camera feedback (Phase 11D): overview indicator, district labels and the "You" marker.
    ctx.cameraHud = this._register(new CameraHud({ hud: ctx.hud, events, camera, viewport: renderer.canvas, player: player.controller, bindings: config.input.bindings, progress: ctx.progress, isTutorialActive: () => ctx.tutorial?.active ?? false }), ORDER.camera + 1, gameplay)
    cameraRig.onLimit = (kind) => events.emit('camera:limit', { kind, mode: ctx.cameraModes.mode })
    // Minimap (Phase 11F): 2D canvas from the world/nav data, top of the status column.
    ctx.minimap = this._register(new Minimap({
      hud: ctx.hud, events, player: player.controller, collision, terminals: world.anchors.terminals,
      platformSize: config.world.platformSize, isVisible: () => settings.get('showMinimap')
    }), ORDER.camera + 1, gameplay)
    // Full campus map (Phase 11F): N in play (or Esc → Campus map), same model as the minimap.
    const mapPanel = createCampusMapPanel(flow.ui, {
      nav: ctx.nav, model: ctx.minimap.model, player: player.controller, bindings: config.input.bindings, onGuide: () => flow.returnToPlay()
    })
    flow.setMapPanel(mapPanel)
    this._register({ update: () => { if (input.wasActionPressed('campusMap')) flow.ui.open(mapPanel) }, dispose: () => mapPanel.dispose() }, ORDER.flow + 1, gameplay)
    // First-time tutorial (Phase 11F): starts on the first Free Roam; Esc → Replay / Skip tutorial.
    ctx.tutorial = this._register(new Tutorial({
      events, input, player: player.controller, cameraRig, nav: ctx.nav, progress: ctx.progress, hintsOn: () => settings.get('tutorialHints'),
      isBlocked: () => ctx.challenge?.active ?? false
    }), ORDER.flow + 2, gameplay)
    this._own(new TutorialCard({ hud: ctx.hud, events, tutorial: ctx.tutorial, bindings: config.input.bindings }))
    // Contextual key help (Phase 11F.6): W A S D pressed to walk → 'Move with the arrow keys'. After interaction.
    this._register(new KeyHelp({
      input, events, player: player.controller, getTarget: () => ctx.interaction.target, bindings: config.input.bindings, isTutorialActive: () => ctx.tutorial.active
    }), ORDER.interaction + 1, gameplay)

    // Challenge Mode (Phase 10): three missions in the same campus, on top of Free Roam (main menu → Challenges).
    ctx.challenge = this._register(new ChallengeMode({ ctx }), ORDER.flow + 3, gameplay)
    // Audio (Phase 12): reacts to events only; runs in every state (menus have music, pause ducks it).
    ctx.audio = this._register(createAudio(ctx), ORDER.world + 1)
    this._own(new SoundStatus({ hud: ctx.hud, events, settings, bindings: config.input.bindings })) // visible mute state

    // CG CONCEPT: Shader warm-up (pre-compilation).
    // WebGL compiles each material's GLSL program the first time it is drawn, which stalls that frame
    // (a visible hitch). Compiling every material up front, while the loading screen is still showing,
    // moves the cost to boot. compileAsync uses KHR_parallel_shader_compile where available, so the
    // driver compiles in the background and the page stays responsive. Without the extension (Firefox, 13.7) the
    // same work runs synchronously: three's compileAsync would only add a console warning there.
    await onProgress(0.8, 'Compiling shaders…')
    if (renderer.webgl.extensions.has('KHR_parallel_shader_compile')) await renderer.webgl.compileAsync(scene, camera)
    else renderer.webgl.compile(scene, camera)
  }

  /** Starts the frame loop and opens the main menu. */
  start () {
    this.ctx.loop.start()
    this.ctx.flow.start()
    this.ctx.events.emit('game:started')
  }

  /** Stops everything and frees all GPU and DOM resources, in reverse creation order. */
  dispose () {
    if (!this.ctx) return
    const { loop, renderer, events } = this.ctx
    loop.dispose()
    for (const system of [...this.systems].reverse()) system.dispose?.()
    this.systems = []
    renderer.dispose()
    events.clear()
    this.ctx = null
  }

  /**
   * Adds a system to the loop and to teardown. In debug mode, systems that implement
   * `addDebugControls(debug)` get to build their own lil-gui folder.
   * @param {object} system
   * @param {number} order
   * @param {() => boolean} [when] if given, the system only updates while this returns true
   *   (e.g. gameplay systems freeze in PAUSED)
   * @private
   */
  _register (system, order, when = null) {
    this.systems.push(system)
    this.ctx.loop.add(when ? { update: (dt, elapsed) => { if (when()) system.update(dt, elapsed) } } : system, order)
    if (this.ctx.debug && system !== this.ctx.debug) system.addDebugControls?.(this.ctx.debug)
    return system
  }

  /**
   * Tracks an object that needs `dispose()` at teardown but has no per-frame update (e.g. UI).
   * @private
   */
  _own (disposable) {
    this.systems.push(disposable)
    return disposable
  }
}

/** True when the URL contains the debug flag, e.g. `?debug`. */
function isDebugEnabled (flag) {
  return new URLSearchParams(window.location.search).has(flag)
}

/**
 * @typedef {object} GameContext
 * @property {typeof import('./config.js').config} config
 * @property {EventBus} events
 * @property {PerspectiveCamera} camera
 * @property {Renderer} renderer
 * @property {Scene} scene
 * @property {Loop} loop
 * @property {InputManager} input
 * @property {CollisionWorld} collision
 * @property {Player} [player]
 * @property {ThirdPersonCamera} [cameraRig]
 * @property {CameraModes} [cameraModes]
 * @property {Companion} [companion]
 * @property {World} [world]
 * @property {SignRenderer} [signs]
 * @property {GameFlow} [flow]
 * @property {HUD} [hud]
 * @property {Settings} [settings]
 * @property {InteractionSystem} [interaction]
 * @property {Progress} [progress]
 * @property {TerminalReader} [terminals]
 * @property {InfrastructureController} [infrastructure]
 * @property {PacketRenderer} [packets]
 * @property {TrafficController} [traffic]
 * @property {FreeRoamMode} [freeRoam]
 * @property {FirewallController} [firewall]
 * @property {IAMController} [iam]
 * @property {NavigationSystem} [nav]
 * @property {LocationHud} [locationHud]
 * @property {NavigationVisuals} [navVisuals]
 * @property {WaypointMarker} [waypoint]
 * @property {CameraHud} [cameraHud]
 * @property {Minimap} [minimap]
 * @property {Tutorial} [tutorial]
 * @property {ChallengeMode} [challenge]
 * @property {import('./audio/AudioManager.js').AudioManager} [audio]
 * @property {HTMLElement} uiRoot
 * @property {import('./core/Debug.js').Debug | null} debug
 */
