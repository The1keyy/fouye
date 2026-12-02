import { Vector3 } from 'three'

const _target = new Vector3()

/**
 * Attract-mode camera behind the main menu: a slow cinematic orbit around the hub's cloud core,
 * high enough to show the zones. Runs only in the MENU state; the third-person camera takes over
 * when play starts.
 */
export class MenuMode {
  /**
   * @param {object} opts
   * @param {import('three').PerspectiveCamera} opts.camera
   * @param {{ x: number, y: number, z: number }} opts.focus point to orbit (the cloud core)
   * @param {{ radius: number, height: number, speed: number, lookHeight: number }} opts.config
   */
  constructor ({ camera, focus, config }) {
    this.camera = camera
    this.focus = focus
    this.config = config
    this.angle = 0.9
  }

  /** @param {number} dt */
  update (dt) {
    const c = this.config
    this.angle += dt * c.speed
    // A gentle vertical drift keeps the shot from feeling mechanical.
    const height = c.height + Math.sin(this.angle * 1.7) * 1.2
    this.camera.position.set(this.focus.x + Math.sin(this.angle) * c.radius, height, this.focus.z + Math.cos(this.angle) * c.radius)
    this.camera.lookAt(_target.set(this.focus.x, c.lookHeight, this.focus.z))
  }
}
