import { Spherical, Vector3 } from 'three'
import { damp } from '../utils/math.js'

const _direction = new Vector3()
const _probe = new Vector3()
const _origin = new Vector3()
const _spherical = new Spherical()
const LIFT_STEPS = [0.2, 0.35, 0.55]

/**
 * Converts (distance, pitch, yaw) around the pivot to a camera position + orientation, pulling the
 * camera in front of any obstacle.
 *
 * CG CONCEPT: Camera collision by ray casting.
 * A ray is cast from the pivot (the player's head) toward where the camera wants to be. If it hits
 * a collider closer than that, the camera is placed just in front of the hit (minus a padding so
 * the near clipping plane doesn't slice into the wall). Moving *in* happens instantly (never show
 * the inside of a wall, even for one frame); moving back *out* is damped so the camera doesn't
 * pop when an obstacle is passed.
 * A second, parallel ray starts at the player's waist (`bodyProbeDrop` below the pivot): a thin overhead
 * sign can pass under the head ray yet hide the whole body, so the nearer of the two hits wins (11G.10).
 * Not while inspecting: the pivot then slides toward the object and the low ray could start inside it.
 * @param {import('./ThirdPersonCamera.js').ThirdPersonCamera} rig
 * @param {number} dt seconds (0 = snap)
 */
export function placeCamera (rig, dt) {
  const c = rig.config
  const collide = rig.collision && rig.collisionEnabled
  // Collision lift (audit C3): if an obstacle would pull the camera in to a fraction of the wanted distance
  // (the character then fills the screen), look for a higher angle that clears it and ease up to it.
  let wantLift = 0
  if (collide && !rig.focus && dt > 0) {
    const need = rig.distance * (c.liftThreshold ?? 0.6)
    if (clearance(rig, rig.pitch) < need) {
      wantLift = c.maxLift ?? 0.55
      for (const step of LIFT_STEPS) {
        if (clearance(rig, Math.min(rig.pitch + step, 1.4)) >= need) { wantLift = step; break }
      }
    }
  }
  rig.lift = dt === 0 ? wantLift : damp(rig.lift, wantLift, c.liftSharpness ?? 6, dt)
  _spherical.set(1, Math.PI / 2 - Math.min(rig.pitch + rig.lift, 1.4), rig.yaw)
  _direction.setFromSpherical(_spherical) // unit vector pivot → camera

  let allowed = rig.distance
  if (collide) {
    const hit = castBoth(rig, _direction, rig.distance + c.collisionPadding)
    if (hit !== null) {
      allowed = Math.max(c.minCollisionDistance, hit - c.collisionPadding)
      rig._recovering = true
    }
  }
  if (dt === 0 || allowed <= rig.collisionDistance || !rig._recovering) {
    rig.collisionDistance = allowed // pull in instantly; normal zoom isn't damped twice
  } else {
    rig.collisionDistance = damp(rig.collisionDistance, allowed, c.collisionRecoverSharpness, dt)
    if (allowed - rig.collisionDistance < 1e-3) {
      rig.collisionDistance = allowed
      rig._recovering = false
    }
  }

  const position = rig.camera.position.copy(rig.pivot).addScaledVector(_direction, rig.collisionDistance)
  // Keep the camera above the floor when pitched upward.
  if (position.y < c.minHeight) position.y = c.minHeight
  rig.camera.lookAt(rig.pivot)
  if (rig._debugView) {
    rig._debugView.yawDeg = Math.round((rig.yaw * 180) / Math.PI)
    rig._debugView.pitchDeg = Math.round((rig.pitch * 180) / Math.PI)
  }
}

/** Free distance behind the pivot at a pitch (Infinity if nothing is hit within the wanted distance). */
function clearance (rig, pitch) {
  _spherical.set(1, Math.PI / 2 - pitch, rig.yaw)
  _probe.setFromSpherical(_spherical)
  const hit = castBoth(rig, _probe, rig.distance + rig.config.collisionPadding)
  return hit === null ? Infinity : hit - rig.config.collisionPadding
}

/** Nearest hit of the head ray (from the pivot) and the parallel waist ray; null if neither hits. */
function castBoth (rig, direction, max) {
  const head = rig.collision.raycast(rig.pivot, direction, max)
  const drop = rig.config.bodyProbeDrop ?? 0
  if (!drop || rig.focus) return head
  _origin.copy(rig.pivot)
  _origin.y -= drop
  const body = rig.collision.raycast(_origin, direction, head ?? max)
  return body ?? head
}
