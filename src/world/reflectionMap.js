import { PMREMGenerator } from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

/**
 * Creates a small pre-filtered environment map for metal reflections (gold chain, pendant, dog chain).
 *
 * CG CONCEPT: Image-based lighting (IBL) and PMREM.
 * Metals reflect their surroundings; with nothing to reflect they look black. RoomEnvironment is a
 * procedural studio scene (bright panels). PMREMGenerator renders it into a cube map and pre-blurs it
 * for every roughness level ("prefiltered mipmapped radiance environment map"), so a rough metal
 * samples a blurry reflection and a polished one a sharp one, at the cost of one texture lookup.
 * Applied per material (`envMap`) for now so the rest of the scene is unchanged; Phase 4 may use it for
 * `scene.environment`.
 *
 * @param {import('three').WebGLRenderer} renderer
 * @returns {{ texture: import('three').Texture, dispose: () => void }}
 */
export function createReflectionMap (renderer) {
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const target = pmrem.fromScene(room, 0.04)
  room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() })
  pmrem.dispose()
  return { texture: target.texture, dispose: () => target.dispose() }
}
