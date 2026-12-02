import { CameraHelper, DirectionalLight, HemisphereLight, Matrix4, PointLight, Quaternion, Vector3 } from 'three'

const _focus = new Vector3()
const _local = new Vector3()

/**
 * The campus lighting rig: hemisphere fill, a shadow-casting moonlight key, a shadowless fill from
 * the other side, image-based ambient (scene.environment), and colored landmark point lights.
 *
 * CG CONCEPT: Key / fill / ambient lighting.
 * Like a photo studio: the KEY light defines shape and casts shadows; the FILL lifts the dark side
 * so faces stay readable; the AMBIENT (hemisphere sky/ground colors + a blurred environment map)
 * gives every surface soft bounce light and subtle reflections. Point lights add local color pools at
 * landmarks (falling off with distance², physically based `decay = 2`).
 *
 * CG CONCEPT: Shadow-map texel snapping.
 * The shadow camera follows the player so the 2048² map always covers the nearby area (sharp
 * shadows). But if it slides by fractions of a texel, every shadow edge is re-rasterized slightly
 * differently each frame and *shimmers*. Fix: move the shadow camera only in whole-texel steps,
 * measured in the LIGHT's own coordinate frame (the frame in which the shadow map is a grid):
 * rotate the focus point into light space, round x/y to multiples of the texel size, rotate back.
 */
export class Lighting {
  /**
   * @param {object} opts
   * @param {import('three').Scene} opts.scene
   * @param {typeof import('../config.js').config.lighting} opts.config
   * @param {import('three').Object3D} [opts.followTarget] shadow area follows this (the player)
   * @param {import('three').Texture|null} [opts.environment] prefiltered environment for ambient IBL
   */
  constructor ({ scene, config, followTarget = null, environment = null }) {
    this.scene = scene
    this.config = config
    this.followTarget = followTarget
    this.objects = []
    const c = config

    this.hemisphere = this._add(new HemisphereLight(c.hemisphere.sky, c.hemisphere.ground, c.hemisphere.intensity))

    const key = new DirectionalLight(c.key.color, c.key.intensity)
    this._keyOffset = new Vector3(...c.key.direction).normalize().multiplyScalar(c.key.distance)
    key.castShadow = true
    key.shadow.mapSize.set(c.key.shadowMapSize, c.key.shadowMapSize)
    key.shadow.radius = c.key.shadowRadius
    key.shadow.bias = c.key.shadowBias
    key.shadow.normalBias = c.key.shadowNormalBias
    const cam = key.shadow.camera
    cam.left = cam.bottom = -c.key.shadowExtent
    cam.right = cam.top = c.key.shadowExtent
    cam.near = 1
    cam.far = c.key.distance * 2
    cam.updateProjectionMatrix()
    this.key = this._add(key)
    this._add(key.target)
    /** World size of one shadow-map texel (m). */
    this.texelSize = (2 * c.key.shadowExtent) / c.key.shadowMapSize
    // Orientation of the light's view (it looks from +offset toward the origin), for texel snapping.
    this._lightRotation = lightRotation(this._keyOffset)
    this._lightRotationInverse = this._lightRotation.clone().invert()

    const fill = new DirectionalLight(c.fill.color, c.fill.intensity)
    fill.position.set(-this._keyOffset.x, this._keyOffset.y * 0.5, -this._keyOffset.z)
    this.fill = this._add(fill)

    if (environment) {
      scene.environment = environment
      scene.environmentIntensity = c.environmentIntensity
    }
    this.points = []
    this.followFocus(new Vector3(0, 0, 0))
  }

  /**
   * Adds a colored landmark light (no shadows: point-light shadows cost 6 extra renders each).
   * @returns {PointLight}
   */
  addPointLight (x, y, z, color, intensity = this.config.landmarkIntensity, distance = this.config.landmarkDistance) {
    const light = new PointLight(color, intensity, distance, 2)
    light.position.set(x, y, z)
    this.points.push(light)
    return this._add(light)
  }

  /**
   * Changes shadow quality at runtime (graphics presets). The shadow map render target is freed and
   * rebuilt at the new size on the next frame.
   */
  setShadowQuality (mapSize, radius) {
    const shadow = this.key.shadow
    if (shadow.mapSize.x !== mapSize) {
      shadow.mapSize.set(mapSize, mapSize)
      shadow.map?.dispose()
      shadow.map = null
      this.texelSize = (2 * this.config.key.shadowExtent) / mapSize
    }
    shadow.radius = radius
  }

  /** Keeps the shadow-casting area centered on the target, snapped to whole texels. */
  update () {
    if (this.followTarget) this.followFocus(this.followTarget.position)
  }

  /** @param {Vector3} point world position to center the shadow map on */
  followFocus (point) {
    snapToTexelGrid(point, this._lightRotation, this._lightRotationInverse, this.texelSize, _focus)
    this.key.target.position.copy(_focus)
    this.key.position.copy(_focus).add(this._keyOffset)
  }

  /** @param {import('../core/Debug.js').Debug} debug */
  addDebugControls (debug) {
    const f = debug.addFolder('Lighting')
    f.add(this.key, 'intensity', 0, 5, 0.05).name('key (moon)')
    f.add(this.fill, 'intensity', 0, 3, 0.05).name('fill')
    f.add(this.hemisphere, 'intensity', 0, 3, 0.05).name('hemisphere')
    f.add(this.scene, 'environmentIntensity', 0, 2, 0.05).name('environment (IBL)')
    f.add(this.key.shadow, 'radius', 0, 8, 0.5).name('shadow softness')
    f.add(this.key.shadow, 'bias', -0.003, 0.003, 0.0001).name('shadow bias')
    const helper = new CameraHelper(this.key.shadow.camera)
    helper.visible = false
    this._add(helper)
    f.add(helper, 'visible').name('show shadow frustum')
    f.close()
  }

  dispose () {
    for (const o of this.objects) {
      o.removeFromParent()
      o.dispose?.()
    }
    this.scene.environment = null
    this.objects = []
  }

  /** @private */
  _add (object) {
    this.scene.add(object)
    this.objects.push(object)
    return object
  }
}

/**
 * Rounds a world point to the shadow map's texel grid, measured in light space.
 * @param {Vector3} point
 * @param {Quaternion} rotation light-view → world
 * @param {Quaternion} inverse world → light-view
 * @param {number} texel texel size in meters
 * @param {Vector3} out
 */
export function snapToTexelGrid (point, rotation, inverse, texel, out) {
  _local.copy(point).applyQuaternion(inverse) // into light space
  _local.x = Math.round(_local.x / texel) * texel
  _local.y = Math.round(_local.y / texel) * texel // (z = depth along the light: no snapping needed)
  return out.copy(_local).applyQuaternion(rotation)
}

/**
 * Quaternion that rotates light-view space into world space, built exactly like the shadow camera's
 * own orientation (lookAt from +offset toward the target, up = +Y), so the snapping grid and the
 * shadow map's texel grid have the same axes (no roll mismatch).
 */
function lightRotation (offset) {
  return new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(offset, new Vector3(0, 0, 0), new Vector3(0, 1, 0)))
}
