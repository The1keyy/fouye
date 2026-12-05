# FOUYE — Cross-browser report (Phase 13.7)

**Date:** 2026-12-04. **Build:** release build (`npm run build`, `vite preview`), branch `phase-13/release`.
**Machine:** Apple M2 (8 GB), macOS 26.6.2, 1280×720 viewport. All results below come from scripted runs; no
human has played the game in these browsers yet (see [Limits](#limits)).

## Summary

| Browser | Version | How it was tested | Result | Frame rate (hub, 5 s) | Draw calls | Console warnings |
|---|---|---|---|---|---|---|
| Google Chrome | 158.0.8127.108 | Headless, DevTools protocol | **16/16** | 60 FPS | 135 | 0 |
| Microsoft Edge | 158.0.4370.45 | Headless, DevTools protocol | **16/16** | 60 FPS | 135 | 0 |
| Mozilla Firefox | 128.0.2 (ESR) | Headless, WebDriver BiDi | **16/16** ¹ | 60 FPS | 134 | 0 ² |
| Apple Safari | 26.6.2 | **Not tested** (owner's decision) | — | — | — | — |

¹ One step clicks the focused menu item instead of pressing Enter. See [Firefox](#firefox).
² One warning before the fix described under [Firefox](#firefox); none after it.

Chrome also ran the full scripted test suite (every Phase 10–13 browser check, all passing). See
[PROGRESS.md](../PROGRESS.md), Phase 13. Edge and Firefox ran the smoke test only.

## What the smoke test checks

`tests/browser/t13browsers.mjs <browser> <url>` runs the same 16 checks in every browser:

1. A WebGL 2 context is created (version and GPU string recorded).
2. The game reaches the main menu without the error screen.
3. Enter starts Free Roam.
4. The arrow keys move the character, and **W does not** (no WASD).
5. Space jumps and the character lands.
6. Q rotates the camera.
7. Audio is running after a key press.
8. Frame rate at the hub (`requestAnimationFrame` count over 5 s) and draw calls.
9. S opens the Security Console, F sends a test wave the gate judges, and Esc closes the console.
10. N opens the campus map, and M mutes and unmutes.
11. Mission 1 starts and exits back to Free Roam.

It also records console warnings and errors, and screenshots of the menu, the hub and the console
(`docs/screenshots/phase-13/browsers/`).

## Firefox

- **Rendering:** WebGL 2.0 is available. Firefox reports the GPU only as "Apple M1, or similar" (its privacy
  rounding). Shadows, bloom, the custom shaders and the UI render the same as in Chrome (`firefox-hub.jpg`).
- **Warning fixed:** Firefox does not expose `KHR_parallel_shader_compile`. three.js's `compileAsync` then
  logged "extension not supported". The shader warm-up now uses `compileAsync` only where the extension exists
  and plain `compile` otherwise (`Game.js`). The work is the same, and the console is now clean.
- **Test limitation:** when Firefox is driven over WebDriver BiDi without OS window focus, it does not run a
  button's native Enter/Space activation, so the script clicks the focused menu item instead. A control page
  with a single plain `<button>` showed the same (0 activations), so this is the automation, not the game. All
  of the game's own key handling (arrows, Space, Q, S, F, Esc, N, M) was driven with real key events.

## Safari

Not tested. On 2026-12-05 the owner decided that a Safari test is not needed for v1.0.0. The notes below
explain how to run it later. Safari's WebDriver needs a one-time setting that only the machine's owner should change. Safari
refused with "You must enable 'Allow remote automation' in the Developer section of Safari Settings". To fix it,
go to Safari → Settings → Advanced and turn on "Show features for web developers", then go to Settings →
Developer and turn on **Allow remote automation**. After
that, `node tests/browser/t13browsers.mjs safari http://localhost:5198/` runs the same 16 checks in a visible,
marked automation window. Until then, Safari support is **unverified**.

## Without WebGL

`tests/browser/t13nowebgl.mjs` starts Chrome with WebGL disabled (`--disable-webgl --disable-3d-apis`).

- **4/4:** the game shows "FOUYE could not start" with a plain-language WebGL 2 message instead of a blank page.
- The message is announced to screen readers (`role="alert"`) and is fully on screen.
- The loading screen does not cover it.
- The run's only console lines are the expected ones (the game's own "[FOUYE] Failed to start" report and three's
  context-creation error), and the script excludes them.

Screenshot: `docs/screenshots/phase-13/browsers/no-webgl.jpg`.

## Limits

- **One machine and one operating system.** Windows, Linux, other GPUs and Firefox's newer release channel
  were not tested.
- **Headless frame rates are capped at 60 FPS** by the display timing. They show that 60 FPS holds, not how
  much headroom remains.
- **Touch devices are not supported.** The game needs a keyboard.
- **Safari is untested** (owner's decision). No human has played the game in Firefox or Edge.
