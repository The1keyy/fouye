import { CharacterModel } from './CharacterModel.js'
import { PlayerController } from './PlayerController.js'

/**
 * The player: a PlayerController (logic: position, velocity, facing) driving a CharacterModel
 * (visuals: mesh hierarchy + procedural animation). Keeping them separate means the logic is
 * unit-testable without rendering, and NPCs (Phase 9) can reuse the model with different logic.
 */
export class Player {
  /**
   * @param {object} opts
   * @param {import('three').Scene} opts.scene
   * @param {import('../core/InputManager.js').InputManager} opts.input
   * @param {typeof import('../config.js').config} opts.config full config (player + character sections)
   * @param {() => number} opts.getCameraYaw
   */
  constructor ({ scene, input, config, getCameraYaw }) {
    this.config = config
    const playerConfig = config.player
    this.controller = new PlayerController({ input, getCameraYaw, config: playerConfig })
    this.model = new CharacterModel({
      config: config.character,
      // Getters, so live debug tweaks of walk/sprint speed also resize the stride.
      speeds: { get walk () { return playerConfig.walkSpeed }, get sprint () { return playerConfig.sprintSpeed } }
    })
    scene.add(this.model.root)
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
    this.controller.update(dt)
    this._sync()
    this.model.animate(dt, this.controller.speed)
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
    folder.add(this.controller, 'speed').name('speed (m/s)').listen().disable()
    folder.add(this.controller, 'sprinting').listen().disable()

    const g = this.config.character.gait
    const anim = debug.addFolder('Character animation')
    anim.add(g, 'walkStrideAngle', 0.1, 0.9, 0.01).name('walk stride (rad)')
    anim.add(g, 'sprintStrideAngle', 0.1, 1.0, 0.01).name('sprint stride (rad)')
    anim.add(g, 'stepHeight', 0, 0.4, 0.01).name('step height (m)')
    anim.add(g, 'sprintStepHeight', 0, 0.5, 0.01).name('sprint step height (m)')
    anim.add(g, 'armSwing', 0, 2, 0.05).name('arm swing')
    anim.add(g, 'lean', 0, 0.5, 0.01)
    anim.add(g, 'twist', 0, 0.8, 0.01)
    const look = { accent: this.config.character.accentColor }
    anim.addColor(look, 'accent').name('accent color').onChange((v) => this.model.setAccentColor(v))
    anim.close()
  }

  dispose () {
    this.model.dispose()
  }

  /** @private Copies the logical transform onto the visible model. */
  _sync () {
    this.model.root.position.copy(this.controller.position)
    this.model.root.quaternion.copy(this.controller.orientation)
  }
}
