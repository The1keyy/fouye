/**
 * Audio text (Phase 12): the mute confirmation, the HUD sound-status row and the Settings labels.
 * Sound never carries information on its own: every sound has a visual twin (toast, panel, HUD, pendant).
 */

/** Toasts shown when M toggles sound (tag 'sound': a new one replaces the previous). */
export const SOUND_TEXT = {
  muted: { title: 'Sound off', text: 'All game sound is muted. Press M to turn it back on.' },
  unmuted: { title: 'Sound on', text: 'Press M to mute. Volumes are in Esc → Settings → Audio.' },
  unavailable: { title: 'Sound unavailable', text: 'This browser cannot play game audio. Everything is still shown on screen.' }
}

/** The status-card row while muted (visible mute status). */
export const SOUND_STATUS = {
  muted: 'Sound off',
  hint: 'M'
}

/** Settings → Audio section. */
export const AUDIO_SETTINGS_TEXT = {
  heading: 'Audio',
  note: 'All sounds are made by the game itself. Nothing important is shown only by sound.',
  reset: 'Reset audio'
}
