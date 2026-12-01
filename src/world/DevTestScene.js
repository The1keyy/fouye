import {
  BoxGeometry, CameraHelper, CylinderGeometry, DirectionalLight, GridHelper, HemisphereLight, InstancedMesh,
  Box3, Mesh, MeshStandardMaterial, Object3D, PlaneGeometry, Vector3
} from 'three'

const COLLIDER_TAG = 'dev-scene'

/**
 * TEMPORARY test scene (Phases 1–3): ground, grid, a spinning cube, a ring of pillars, jump-test
 * blocks, invisible boundary walls, and two lights. It verifies the renderer, loop, lighting and
 * shadows, gives the player landmarks (Phase 2), and registers colliders (Phase 3). Phase 4 replaces it with the real world (`World.js`, `Environment.js`,
 * `Lighting.js`), so it's self-contained and fully disposable.
 */
export class DevTestScene {
  /**
   * @param {object} opts
   * @param {import('three').Scene} opts.scene
   * @param {typeof import('../config.js').config.testScene} opts.config
   * @param {import('../core/Debug.js').Debug | null} [opts.debug]
   * @param {import('three').Object3D} [opts.followTarget] the sun's shadow area follows this object
   * @param {import('../physics/CollisionWorld.js').CollisionWorld} [opts.collision] receives the scene's colliders
   */
  constructor ({ scene, config, debug = null, followTarget = null, collision = null }) {
    this.scene = scene
    this.config = config
    this.followTarget = followTarget
    this.collision = collision
    this.objects = []

    this._createGround()
    this._createCube()
    this._createPillars()
    this._createBlocks()
    this._createLights()
    if (collision) this._createBounds()
    if (debug) this._createDebugControls(debug)
  }

  /** Spins the cube; keeps the shadow-casting area centered on the player. */
  update (dt) {
    this.cube.rotation.y += this.config.cubeSpinSpeed * dt

    // CG CONCEPT: Following shadow frustum.
    // A shadow map covers a fixed area (here 24 × 24 m). Rather than stretching it over the whole
    // level (blurry), the light and its target move with the player, so the area near the camera
    // always gets the full resolution. Phase 4 adds texel snapping to stop the slight edge
    // "shimmer" this can cause while moving.
    if (this.followTarget) {
      const p = this.followTarget.position
      this.sun.target.position.set(p.x, 0, p.z)
      this.sun.position.copy(this.sun.target.position).add(this._sunOffset)
    }
  }

  /** Removes everything from the scene and the collision world, and frees GPU memory. */
  dispose () {
    this.collision?.removeByTag(COLLIDER_TAG)
    for (const object of this.objects) {
      object.removeFromParent()
      object.geometry?.dispose()
      object.material?.dispose()
      object.dispose?.() // lights free their shadow-map render target; helpers free their buffers
    }
    this.objects = []
  }

  /** @private */
  _add (object) {
    this.scene.add(object)
    this.objects.push(object)
    return object
  }

  /** @private */
  _createGround () {
    const { groundSize, groundColor } = this.config
    const ground = new Mesh(
      new PlaneGeometry(groundSize, groundSize),
      new MeshStandardMaterial({ color: groundColor, roughness: 0.95, metalness: 0 })
    )
    // PlaneGeometry is created in the XY plane facing +Z. Rotating -90° about X lays it flat, facing +Y (up).
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    ground.name = 'dev-ground'
    this._add(ground)

    // 1 m floor grid so movement speed is easy to judge.
    const grid = new GridHelper(groundSize, groundSize, this.config.gridColor, this.config.gridColor)
    grid.material.transparent = true
    grid.material.opacity = 0.35
    grid.position.y = 0.003 // just above the floor to avoid z-fighting
    this._add(grid)
  }

  /**
   * A ring of hexagonal pillars as landmarks.
   * CG CONCEPT: GPU instancing. One InstancedMesh draws all pillars in a single draw call: the
   * geometry is uploaded once, and each instance only adds a 4×4 transform matrix.
   * @private
   */
  _createPillars () {
    const { count, ringRadius, color } = this.config.pillars
    const geometry = new CylinderGeometry(0.55, 0.65, 1, 6)
    geometry.translate(0, 0.5, 0) // base at y = 0, so scale.y = height
    const material = new MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.1, flatShading: true })
    const pillars = new InstancedMesh(geometry, material, count)
    const dummy = new Object3D()
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2
      dummy.position.set(Math.cos(angle) * ringRadius, 0, Math.sin(angle) * ringRadius)
      dummy.scale.set(1, 1.5 + 2.5 * Math.abs(Math.sin(i * 1.7)), 1) // deterministic varied heights
      dummy.rotation.y = angle
      dummy.updateMatrix()
      pillars.setMatrixAt(i, dummy.matrix)
      // Hexagonal pillar → square collider slightly inside the hexagon's corners.
      const h = 0.6
      this._collide(new Box3(new Vector3(dummy.position.x - h, 0, dummy.position.z - h), new Vector3(dummy.position.x + h, dummy.scale.y, dummy.position.z + h)))
    }
    pillars.castShadow = true
    pillars.receiveShadow = true
    pillars.name = 'dev-pillars'
    this._add(pillars)
  }

  /** @private */
  _createCube () {
    const { cubeSize, cubeColor } = this.config
    // CG CONCEPT: Physically based rendering (PBR).
    // MeshStandardMaterial approximates how real surfaces reflect light, using two intuitive inputs:
    // roughness (how blurry reflections are) and metalness (whether it reflects like metal or like
    // plastic/stone). The same material looks consistent under any lighting setup.
    // CG CONCEPT: Flat shading.
    // With flatShading, each triangle uses its own face normal, so every face is a single solid tone.
    // This is the crisp "low-poly" look of FOUYE. Smooth shading would interpolate vertex normals
    // and hide the facets.
    const cube = new Mesh(
      new BoxGeometry(cubeSize, cubeSize, cubeSize),
      new MeshStandardMaterial({
        color: cubeColor, roughness: 0.35, metalness: 0.1, flatShading: true,
        emissive: cubeColor, emissiveIntensity: 0.08 // faint self-glow; "neon" accents use more later
      })
    )
    cube.position.y = cubeSize / 2 + 0.6 // floats above the ground so the shadow is clearly separate
    cube.castShadow = true
    cube.receiveShadow = true
    cube.name = 'dev-cube'
    this.cube = this._add(cube)

    // The cube spins, so its AABB changes every frame. A static collider that covers every
    // rotation (half-width = half-diagonal of the square face) is simpler and good enough.
    const half = (cubeSize / 2) * Math.SQRT2
    this._collide(new Box3(new Vector3(-half, cube.position.y - cubeSize / 2, -half), new Vector3(half, cube.position.y + cubeSize / 2, half)))
  }

  /**
   * Jump-test blocks near the spawn: a walkable step, a crate and a platform (one InstancedMesh).
   * @private
   */
  _createBlocks () {
    const blocks = this.config.blocks
    const geometry = new BoxGeometry(1, 1, 1)
    geometry.translate(0, 0.5, 0) // base at y = 0
    const material = new MeshStandardMaterial({ color: this.config.blockColor, roughness: 0.6, metalness: 0.05, flatShading: true })
    const mesh = new InstancedMesh(geometry, material, blocks.length)
    const dummy = new Object3D()
    blocks.forEach((b, i) => {
      dummy.position.set(b.x, 0, b.z)
      dummy.scale.set(b.w, b.h, b.d)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
      this._collide(new Box3(new Vector3(b.x - b.w / 2, 0, b.z - b.d / 2), new Vector3(b.x + b.w / 2, b.h, b.z + b.d / 2)))
    })
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.name = 'dev-blocks'
    this._add(mesh)
  }

  /**
   * Invisible walls around the floor's edge so the player can't fall off (Task 3.6).
   * `blocksCamera: false`: the camera may look past an invisible wall.
   * @private
   */
  _createBounds () {
    const half = this.config.groundSize / 2
    const t = 1 // wall thickness
    const H = 20
    const walls = [
      [-half - t, half + t, -half - t, -half], // north (−Z)
      [-half - t, half + t, half, half + t], // south (+Z)
      [-half - t, -half, -half, half], // west (−X)
      [half, half + t, -half, half] // east (+X)
    ]
    for (const [x0, x1, z0, z1] of walls) {
      this.collision.addBox(new Box3(new Vector3(x0, -1, z0), new Vector3(x1, H, z1)), { tag: COLLIDER_TAG, blocksCamera: false })
    }
  }

  /** @private */
  _collide (box) {
    this.collision?.addBox(box, { tag: COLLIDER_TAG })
  }

  /** @private */
  _createLights () {
    const { hemisphere: h, sun: s } = this.config

    // CG CONCEPT: Hemisphere light (ambient fill).
    // Real scenes are lit indirectly by light bouncing off the sky and ground. A hemisphere light
    // cheaply fakes this with a sky color on upward-facing surfaces and a ground color on
    // downward-facing ones, blended by the surface normal. Without it, shadowed sides would be pitch black.
    this.hemisphere = this._add(new HemisphereLight(h.skyColor, h.groundColor, h.intensity))

    // CG CONCEPT: Directional light.
    // A directional light models a very distant source (sun/moon): all its rays are parallel, so
    // only its direction matters (from `position` toward `target`).
    const sun = new DirectionalLight(s.color, s.intensity)
    sun.position.set(s.position.x, s.position.y, s.position.z)
    sun.target.position.set(0, 0, 0)
    this._sunOffset = new Vector3(s.position.x, s.position.y, s.position.z) // light direction, kept while following
    this._add(sun.target) // the target must be in the scene for its world matrix to update

    // CG CONCEPT: Shadow map camera, resolution, and bias.
    // Parallel rays → the shadow map is rendered with an *orthographic* camera (a box, not a
    // pyramid). The box should be as tight as possible: the same 2048² texels spread over a smaller
    // area give sharper shadows. Bias fights "shadow acne": the surface wrongly shadowing itself
    // because of limited depth precision, which shows as stripes. Too much bias causes "peter-panning":
    // shadows detach from objects. normalBias offsets the lookup along the surface normal, which removes
    // acne on slanted surfaces with less detachment.
    // Fill light from the opposite side, no shadows: keeps faces/fronts readable when they face away
    // from the sun. (Classic key + fill setup; Phase 4 replaces this with the real lighting rig.)
    const fill = new DirectionalLight(s.fillColor, s.fillIntensity)
    fill.position.set(-s.position.x, s.position.y * 0.6, -s.position.z)
    this.fill = this._add(fill)

    sun.castShadow = true
    sun.shadow.mapSize.set(s.shadowMapSize, s.shadowMapSize)
    sun.shadow.radius = s.shadowRadius
    sun.shadow.bias = s.shadowBias
    sun.shadow.normalBias = s.shadowNormalBias
    const cam = sun.shadow.camera
    cam.left = cam.bottom = -s.shadowExtent
    cam.right = cam.top = s.shadowExtent
    cam.near = 0.5
    cam.far = 40
    cam.updateProjectionMatrix()
    this.sun = this._add(sun)
  }

  /** @private */
  _createDebugControls (debug) {
    this.shadowHelper = new CameraHelper(this.sun.shadow.camera)
    this.shadowHelper.visible = false
    this._add(this.shadowHelper)

    const folder = debug.addFolder('Test scene')
    folder.add(this.config, 'cubeSpinSpeed', -5, 5, 0.05).name('spin (rad/s)')
    folder.add(this.sun, 'intensity', 0, 6, 0.05).name('sun intensity')
    folder.add(this.hemisphere, 'intensity', 0, 3, 0.05).name('fill intensity')
    folder.add(this.sun.shadow, 'radius', 0, 10, 0.5).name('shadow softness')
    folder.add(this.sun.shadow, 'bias', -0.005, 0.005, 0.0001).name('shadow bias')
    folder.add(this.shadowHelper, 'visible').name('show shadow frustum')
  }
}
