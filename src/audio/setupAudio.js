import { AudioManager } from './AudioManager.js'
import { Ambience } from './ambience.js'
import { Music } from './music.js'
import { SoundEvents } from './soundEvents.js'
import { MovementSounds } from './movementSounds.js'

/**
 * Builds the audio system for the game (Phase 12) and attaches its modules. Kept out of Game.js so the
 * composition root only needs one line. `?noaudio` disables audio completely (no context is ever created):
 * used for the audio-on/audio-off performance comparison.
 * @param {import('../Game.js').GameContext} ctx needs events, input, settings, config, player, camera
 * @returns {AudioManager}
 */
export function createAudio (ctx) {
  const { events, input, settings, config, player, camera } = ctx
  const enabled = !new URLSearchParams(globalThis.location?.search ?? '').has('noaudio')
  const m = camera.matrixWorld.elements
  const audio = new AudioManager({
    events,
    input,
    settings,
    config: config.audio,
    enabled,
    // Ears at the character (third-person games sound most natural that way), facing where the camera looks.
    getListener: (out) => {
      const p = player.controller.position
      out.x = p.x
      out.y = p.y + 1.6
      out.z = p.z
      const fx = -m[8]
      const fz = -m[10]
      const len = Math.hypot(fx, fz) || 1
      out.fx = fx / len
      out.fz = fz / len
    }
  })
  audio.music = audio.use(new Music())
  audio.ambience = audio.use(new Ambience())
  // Positions for spatial event sounds (looked up when a sound plays, so they follow the live world).
  const doorAt = (id) => ctx.world?.anchors.doors.find((d) => d.id === id) ?? null
  audio.use(new SoundEvents({
    events,
    locate: {
      infra: (id) => ctx.infrastructure?.interactables[id] ?? null,
      door: doorAt,
      gate: () => ctx.firewall?.gatePoint ?? null
    }
  }))
  audio.use(new MovementSounds({ events, player, dog: ctx.companion ?? null, isActive: () => ctx.flow?.gameplay ?? false }))
  return audio
}
