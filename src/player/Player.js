import { Vector3 } from 'three'
import { angleDelta } from '../utils/math.js'
import { CharacterAnimator } from './CharacterAnimator.js'
import { CharacterModel } from './CharacterModel.js'
import { PlayerController } from './PlayerController.js'
import { PENDANT_STATES } from './SecurityPendant.js'

const _forward = new Vector3()

/**
 * The player = four separate pieces wired together:
 *   InputManager (shared)  → what the player wants        (core/InputManager.js)
 *   PlayerController       → movement, collision, gravity (logic only, unit-tested)
 *   CharacterModel         → meshes and bones             (rendering only)
 *   CharacterAnimator      → joint poses from motion      (animation only)
 * NPCs (Phase 9) can reuse the model + animator with different logic.
 *
 * Emits 'player:jumped' and 'player:landed' { speed } (for audio in Phase 11).
 *
 * Listens to 'security:indicator' { state: 'idle'|'secure'|'traffic'|'threat', duration? } and
 * shows it on the signature pendant. The simulation engine (Phases 7–9) emits these; see
 * ARCHITECTURE.md §5.3c for the event → state mapping.
 */
export class Player {
  /**
   * @param {object} opts
   * @param {import('three').Scene} opts.scene
   * @param {import('../core/InputManager.js').InputManager} opts.input
   * @param {typeof import('../config.js').config} opts.config full config (player + character sections)
   * @param {() => number} opts.getCameraYaw
   * @param {import('../physics/CollisionWorld.js').CollisionWorld} [opts.collision]
   * @param {import('../core/EventBus.js').EventBus} [opts.events]
   * @param {import('three').Texture|null} [opts.envMap] reflections for the gold chain/pendant
   */
  constructor ({ scene, input, config, getCameraYaw, collision = null, events = null, envMap = null }) {
    this.config = config
    this.events = events
    const playerConfig = config.player
    this.controller = new PlayerController({ input, getCameraYaw, config: playerConfig, collision })
    this.model = new CharacterModel({ config: config.character, envMap })
    this.animator = new CharacterAnimator({
      model: this.model,
      config: config.character,
      // Getters, so live debug tweaks of walk/sprint speed also resize the stride.
      speeds: { get walk () { return playerConfig.walkSpeed }, get sprint () { return playerConfig.sprintSpeed } }
    })
    scene.add(this.model.root)
    this._motion = { speed: 0, grounded: true, verticalVelocity: 0, jumpSpeed: 1, justLanded: false, landingSpeed: 0, turnRate: 0 }
    this._prevYaw = null
    this._offSecurity = events?.on('security:indicator', ({ state, duration }) => this.model.pendant.setState(state, { duration }))
    this._sync()
  }

  /** The visible root object (the camera follows this). */
  get object3D () {
    return this.model.root
  }

  get position () {
    return this.model.root.position
  }

  /** @param {number} dt seconds */
  update (dt) {
    const c = this.controller
    c.update(dt)
    this._sync()

    const m = this._motion
    m.speed = c.speed
    m.grounded = c.grounded
    m.verticalVelocity = c.velocity.y
    m.jumpSpeed = c.jumpSpeed
    m.justLanded = c.justLanded
    m.landingSpeed = c.landingSpeed
    // Turn rate (rad/s) of the facing direction: drives the pendant's sideways swing.
    _forward.set(0, 0, -1).applyQuaternion(c.orientation)
    const yaw = Math.atan2(-_forward.x, -_forward.z)
    m.turnRate = this._prevYaw === null || dt <= 0 ? 0 : angleDelta(this._prevYaw, yaw) / dt
    this._prevYaw = yaw
    this.animator.update(dt, m)
    this.model.pendant.update(dt)

    if (this.events) {
      if (c.justJumped) this.events.emit('player:jumped')
      if (c.justLanded) this.events.emit('player:landed', { speed: c.landingSpeed })
    }
  }

  /** @param {import('../core/Debug.js').Debug} debug */
  addDebugControls (debug) {
    const p = this.config.player
    const folder = debug.addFolder('Player')
    folder.add(p, 'walkSpeed', 0.5, 8, 0.1).name('walk speed (m/s)')
    folder.add(p, 'sprintSpeed', 1, 12, 0.1).name('sprint speed (m/s)')
    folder.add(p, 'acceleration', 1, 30, 0.5)
    folder.add(p, 'deceleration', 1, 30, 0.5)
    folder.add(p, 'turnSharpness', 1, 30, 0.5).name('turn sharpness')
    folder.add(p, 'jumpHeight', 0.2, 3, 0.05).name('jump height (m)')
    folder.add(p, 'gravity', 5, 50, 0.5).name('gravity (m/s²)')
    folder.add(p, 'airControl', 0, 1, 0.05).name('air control')
    folder.add(this.controller, 'speed').name('speed (m/s)').listen().disable()
    folder.add(this.controller, 'grounded').listen().disable()
    folder.add(this.controller.position, 'y').name('feet y (m)').listen().disable()

    const g = this.config.character.gait
    const anim = debug.addFolder('Character animation')
    anim.add(g, 'walkStrideAngle', 0.1, 0.9, 0.01).name('walk stride (rad)')
    anim.add(g, 'sprintStrideAngle', 0.1, 1.0, 0.01).name('sprint stride (rad)')
    anim.add(g, 'stepHeight', 0, 0.4, 0.01).name('step height (m)')
    anim.add(g, 'sprintStepHeight', 0, 0.5, 0.01).name('sprint step height (m)')
    anim.add(g, 'armSwing', 0, 2, 0.05).name('arm swing')
    anim.add(g, 'lean', 0, 0.5, 0.01)
    anim.add(g, 'twist', 0, 0.8, 0.01)
    const j = this.config.character.jump
    anim.add(j, 'tuckLift', 0, 0.6, 0.01).name('jump tuck (m)')
    anim.add(j, 'landDip', 0, 0.3, 0.01).name('landing dip (m)')
    anim.close()

    const pendant = debug.addFolder('Security pendant')
    const preview = { state: 'idle' }
    pendant.add(preview, 'state', Object.keys(PENDANT_STATES)).name('state').onChange((v) => this.model.pendant.setState(v))
    for (const state of ['secure', 'traffic', 'threat']) {
      preview[`flash_${state}`] = () => this.events?.emit('security:indicator', { state, duration: 2 })
      pendant.add(preview, `flash_${state}`).name(`event: ${state} (2 s)`)
    }
    pendant.add(this.config.character.pendant, 'glow', 0, 6, 0.1).name('glow strength')
  }

  dispose () {
    this._offSecurity?.()
    this.model.dispose()
  }

  /** @private Copies the logical transform onto the visible model. */
  _sync () {
    this.model.root.position.copy(this.controller.position)
    this.model.root.quaternion.copy(this.controller.orientation)
  }
}
