import { DogAnimator } from './DogAnimator.js'
import { DogController } from './DogController.js'
import { DogModel } from './DogModel.js'

/**
 * The dog companion: DogController (behavior) + DogModel (rendering) + DogAnimator (animation),
 * mirroring the Player's separation of concerns. Registered after the player so it reacts to the
 * player's position from the same frame.
 */
export class Companion {
  /**
   * @param {object} opts
   * @param {import('three').Scene} opts.scene
   * @param {typeof import('../config.js').config.companion} opts.config
   * @param {import('../player/PlayerController.js').PlayerController} opts.target player to follow
   * @param {import('../physics/CollisionWorld.js').CollisionWorld} [opts.collision]
   * @param {import('three').Texture|null} [opts.envMap] reflections for the metal collar
   */
  constructor ({ scene, config, target, collision = null, envMap = null }) {
    this.config = config
    this.controller = new DogController({ target, config, collision })
    this.model = new DogModel({ config, envMap })
    this.animator = new DogAnimator({ model: this.model, config })
    scene.add(this.model.root)
    this._motion = { speed: 0, sitting: false, lookYaw: 0 }
    this._sync()
  }

  get object3D () {
    return this.model.root
  }

  /** Level complete (Phase 10): spin, hop, wag. @param {boolean} [spin] false with reduced motion */
  celebrate (spin = true) {
    this.animator.celebrate(spin)
  }

  /** @param {number} dt */
  update (dt) {
    const c = this.controller
    c.update(dt)
    this._sync()
    this._motion.speed = c.speed
    this._motion.sitting = c.sitting
    this._motion.lookYaw = c.lookYaw
    this.animator.update(dt, this._motion)
  }

  /** @param {import('../core/Debug.js').Debug} debug */
  addDebugControls (debug) {
    const folder = debug.addFolder(`Companion (${this.config.name})`)
    folder.add(this.config, 'followDistance', 0.6, 4, 0.05).name('follow distance (m)')
    folder.add(this.config, 'sideOffset', 0, 2, 0.05).name('side offset (m)')
    folder.add(this.config, 'runSpeed', 2, 12, 0.1).name('run speed (m/s)')
    folder.add(this.config, 'sitAfter', 0.5, 10, 0.5).name('sit after (s)')
    folder.add(this.controller, 'speed').name('speed (m/s)').listen().disable()
    folder.add(this.controller, 'sitting').listen().disable()
    folder.close()
  }

  dispose () {
    this.model.dispose()
  }

  /** @private */
  _sync () {
    this.model.root.position.copy(this.controller.position)
    this.model.root.quaternion.copy(this.controller.orientation)
  }
}
