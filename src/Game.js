import { PerspectiveCamera, Scene } from 'three'
import { EventBus } from './core/EventBus.js'
import { Loop } from './core/Loop.js'
import { Renderer } from './core/Renderer.js'
import { InputManager } from './core/InputManager.js'
import { CollisionWorld } from './physics/CollisionWorld.js'
import { createReflectionMap } from './world/reflectionMap.js'
import { Player } from './player/Player.js'
import { Companion } from './companion/Companion.js'
import { ThirdPersonCamera } from './player/ThirdPersonCamera.js'
import { ControlsHint } from './ui/ControlsHint.js'
import { World } from './world/World.js'

/**
 * Update order (Loop `order` values; lower runs first). Input first so every system sees the same
 * frame of input; the camera after the player so it frames the player's *new* position (otherwise
 * the camera lags one frame and the character appears to jitter).
 */
const ORDER = { input: -100, player: 0, companion: 5, camera: 10, world: 20, debug: 1000 }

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
   * Builds the context and the initial scene. Async because debug tooling is loaded on demand.
   * @throws {Error} if WebGL 2 is unavailable (the Renderer can't create a context)
   */
  async init () {
    const { config } = this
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

    if (isDebugEnabled(config.debug.queryFlag)) {
      const { Debug } = await import('./core/Debug.js') // separate chunk; never loaded otherwise
      ctx.debug = new Debug({ ctx, config: config.debug })
      this._register(ctx.debug, ORDER.debug)
    }

    this._register(input, ORDER.input)

    // The Cloud Campus: lighting, backdrop, zones, colliders. Built first so the spawn point and
    // colliders exist before the player and camera are placed. The same prefiltered environment
    // that makes gold reflect also lights every PBR surface softly (image-based ambient).
    const world = new World({ scene, collision, config, environment: reflections.texture })
    ctx.world = world
    const spawn = world.anchors.spots.spawn
    config.player.spawn.x = spawn.x
    config.player.spawn.z = spawn.z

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
    this._register(player, ORDER.player)
    this._register(cameraRig, ORDER.camera)

    if (config.companion.enabled) {
      ctx.companion = this._register(new Companion({ scene, collision, envMap: reflections.texture, config: config.companion, target: player.controller }), ORDER.companion)
    }

    world.followTarget = player.object3D // shadow area follows the player
    this._register(world, ORDER.world)
    this._register(collision, ORDER.world) // per-frame: only keeps debug wireframes in sync

    this._register(new ControlsHint({ root: this.uiRoot, events, input }), ORDER.world)
  }

  /** Starts the frame loop. */
  start () {
    this.ctx.loop.start()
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
   * @private
   */
  _register (system, order) {
    this.systems.push(system)
    this.ctx.loop.add(system, order)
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
 * @property {Companion} [companion]
 * @property {World} [world]
 * @property {HTMLElement} uiRoot
 * @property {import('./core/Debug.js').Debug | null} debug
 */
