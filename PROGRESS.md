# FOUYE — Progress Tracker

## Current status

| | |
|---|---|
| **Current phase** | Phase 2 — Input, character, third-person camera (complete, awaiting approval) |
| **Next task** | 3.1 `physics/collide.js` (after approval of Phase 3) |
| **Branch** | `phase-2/player-camera` (Phase 1 committed as `c982102` on `phase-1/core-engine`) |
| **Last milestone reached** | — (M1 is at the end of Phase 4) |
| **Last updated** | 2026-12-01 |

### Phase overview
| Phase | Name | Status |
|---|---|---|
| 0 | Inspection and planning | ✅ Done (approved 2026-12-01) |
| 1 | Core engine foundation | ✅ Done (approved, committed `c982102`) |
| 2 | Input, character, third-person camera | ✅ Done (awaiting approval) |
| 3 | Collision detection | ⏳ |
| 4 | World, lighting, shadows (M1) | ⏳ |
| 5 | Game states, menu, HUD shell | ⏳ |
| 6 | Interaction and cloud infrastructure | ⏳ |
| 7 | Network traffic and Free Roam (M2 / MVP) | ⏳ |
| 8 | Firewall simulation | ⏳ |
| 9 | IAM simulation | ⏳ |
| 10 | Challenge mode, 3 levels (M3) | ⏳ |
| 11 | Audio | ⏳ |
| 12 | Polish and optimization | ⏳ |
| 13 | Testing, deployment, submission (M4) | ⏳ |

---

## Project inspection (2026-12-01)

**Findings**
- Git repository root: `cs_graphics/fouye/`, branch `main`, 1 commit
  (`d27a34b Initialize FOUYE project with Vite and Three.js`), no remote configured.
- `package.json`: `three@^0.187.0` (dependency), `vite@^8.4.0` (devDependency); scripts
  `dev`, `build`, `preview`; `"type": "module"`.
- Node `v24.22.1`, so the built-in `node --test` runner is available for unit tests.
- Source was the **unmodified Vite vanilla template** (removed in Task 1.1).
- Bundled Three.js add-ons are confirmed available without new dependencies:
  `stats.module.js`, `lil-gui.module.min.js`, `UnrealBloomPass`, `EffectComposer`, `OutputPass`,
  `Capsule`, `Octree`.

---

## How testing is done

- **Unit tests:** `npm test` (Node built-in runner).
- **Build:** `npm run build`.
- **Automated browser checks:** a headless Chrome driven through the DevTools Protocol (a
  throwaway script outside the repo, using Node's built-in WebSocket, no dependencies). It loads
  the page, records **every console message**, takes screenshots, and evaluates expressions in the
  page (renderer state, loop timing, `renderer.info`). It was run against both the dev server and
  the production build (`vite preview`). The GPU used was *ANGLE Metal: Apple M2* (hardware, not a
  software fallback).
- **Input simulation (since Phase 2):** real mouse clicks, mouse movement, wheel and key presses
  are sent through the DevTools Protocol (`Input.dispatch*`). Chrome treats them as user gestures, so
  pointer lock is actually granted. Focus emulation keeps the headless page "visible"; without it
  Chrome hides the page and pauses rAF.
- **Headless quirk:** in headless Chrome, *any* synthetic key press releases pointer lock (reproduced
  on a blank page with no game code), so mouse-look and keyboard are tested in separate steps.
  Holding keys while the mouse is captured must be checked manually.
- **Not covered by automation:** real monitors at other refresh rates, browsers other than Chrome,
  keyboard + captured mouse at the same time, and subjective "feel".

---

## Completed work

### Phase 0 — Planning
- **0.1** Inspected the project structure, dependencies, git state, and build.
- **0.2** Created `CLAUDE.md`, `GAME_DESIGN.md`, `ARCHITECTURE.md`, `TASKS.md`, `PROGRESS.md`.
- **0.3** Plan approved. `docs/development-plan` fast-forward merged into `main`.

### Phase 1 — Core engine foundation
- **1.1 Template removed.** Deleted `counter.js`, `style.css`, `src/assets/*`, `public/icons.svg`.
  New `index.html` (title "FOUYE", `#app` canvas host, `#ui-root` overlay, meta description),
  new `src/ui/styles/base.css` (reset, full viewport, dark `color-scheme`, fatal-error style),
  new FOUYE favicon.
  *Tested:* page title "FOUYE", background `#05070d`, no scrollbars, no text content, 0 console
  warnings/errors; build passes.
- **1.2 `config.js` + `core/Renderer.js`.** WebGL 2 renderer with sRGB output, ACES Filmic tone
  mapping, PCF shadows, pixel ratio capped at 2, `ResizeObserver` on the container,
  devicePixelRatio watcher, and context-loss handling.
  *Tested:* resized to 800×800, 1600×600, and 900×500 at DPR 3. The drawing buffer always equals
  CSS size × capped pixel ratio (DPR 3 → 2 → 1800×1000), `camera.aspect` always equals the CSS
  aspect, and a cube stays square at 8:3 (screenshot). Context loss → rendering pauses → restore
  → rendering resumes (5 draw calls). 0 console warnings.
- **1.3 `core/Loop.js`.** `setAnimationLoop` timestamp-based `dt`, clamped to `[0, maxDelta]`;
  ordered system registry (safe add/remove during a frame); `start/stop/dispose`; a frame
  exception stops the loop and is reported once.
  *Tested in browser:* 59.9 FPS; cube spun 0.798 rad per wall-clock second (config 0.8);
  simulated time 2.000 s vs wall 2.004 s; after a forced 1.5 s stall only 0.117 s of game time
  passed (clamped). *Unit tests:* 11, including **identical rotation at 30, 60, and 144 Hz**.
- **1.4 `core/EventBus.js` + test setup.** `on/off/once/emit/listenerCount/clear`, snapshot
  semantics, isolates throwing handlers. Added `"test"` script.
  *Tested:* 11 unit tests pass.
- **1.5 `core/Debug.js`.** Loaded with a dynamic `import()` only when `?debug` is present: Stats
  panel, lil-gui (`addFolder` hook for systems), live `renderer.info` readout, axes and grid,
  `window.FOUYE`.
  *Tested:* without `?debug`, `Debug.js`, Stats, and lil-gui are **never downloaded** (verified via
  the resource list in dev and production) and `window.FOUYE` is undefined. The production
  build emits a separate `Debug-*.js` chunk (32.5 kB); "lil-gui" doesn't appear in the main bundle.
- **1.6 `Game.js` + `main.js` + `world/DevTestScene.js`.** The composition root builds
  `ctx = { config, events, camera, renderer, scene, loop, uiRoot, debug }`, registers systems with
  the loop, and tears everything down in reverse order. The temporary test scene has a ground, a
  floating flat-shaded PBR cube, hemisphere and directional lights, and a 2048² PCF shadow map
  with bias tuning and debug controls (including a shadow-frustum helper). `main.js` shows a readable
  error screen if startup fails.
  *Tested:* the cube's shadow is visible on the ground (screenshot); `ctx` has all 8 services; a
  second `Game` instance created and `dispose()`d removes its canvas and nulls its state;
  with Chrome's WebGL disabled the error screen appears (screenshot); 0 warnings in dev and prod.
- **1.7 Phase review.** Production build at 1920×1080: **60 FPS** (headless vsync cap), 5 draw
  calls (2 are debug helpers), 26 triangles, JS heap 4.5 MB. Corrected `ARCHITECTURE.md` (see
  the decision log) and filled the first rows of the CG concept map.

**Phase 1 test totals (re-verified at the start of Phase 2):** 22/22 unit tests pass · build passes · 0 console warnings/errors in dev and
production (except the intentional context-loss warning and the expected errors in the no-WebGL
test).

### Phase 2 — Input, character, third-person camera
- **Pre-flight:** files unchanged since Phase 1 staging; 22/22 tests, build, and the production
  browser regression (debug isolation, shadows, teardown, no-WebGL screen, 60 FPS) all passed;
  no blockers. Phase 1 committed (`c982102`); branch `phase-2/player-camera` created.
- **2.1 `core/Input.js`.** `KeyboardEvent.code` keys, per-frame `isDown/wasPressed/wasReleased/axis`,
  mouse and wheel deltas, pointer lock on canvas click with an `input:pointerlock` event, glitch
  filter for huge mouse jumps, key release on blur/hidden tab, text-field passthrough,
  `setEnabled()`, full `dispose()`, live `Input` debug folder.
  *Tested:* 12 unit tests. Browser: click → pointer locked; five 20×5 px mouse moves → delta
  (20, 5); `W`+Shift held/released correctly; wheel → 120 px; `exitPointerLock` → unlocked.
- **2.2 `utils/math.js`.** `clamp, lerp, smoothstep, dampFactor, damp, wrapAngle, angleDelta,
  lerpAngle, dampAngle, degToRad`. *Tested:* 7 unit tests, including 350° → 10° turning +20° and
  `damp`/`dampAngle` giving identical results at 30 Hz and 144 Hz.
- **2.3 `player/CharacterModel.js`.** Low-poly technician: hexagonal-prism limbs, faceted helmet,
  glowing visor, chest light, backpack light strips, wrist bands, boot soles, antenna. 13 bones;
  parts merged per bone and material → **19 meshes, 660 triangles** (budget < 2k). Vertex colors
  share one body material; one emissive accent material (`setAccentColor` for zones/NPCs).
  *Tested:* helmet top 1.81 m (antenna 1.90 m), feet at y = 0, faces −Z, triangle and mesh budgets.
  Browser front/back/side screenshots.
- **2.4 `player/ThirdPersonCamera.js`.** Spherical orbit (yaw/pitch/distance), pitch clamp −30°…+60°,
  minimum camera height 0.3 m, wheel zoom 2.5–9 m with easing, damped pivot follow, `snap()`, debug
  folder (sensitivity, invert Y, distance, pivot height, follow sharpness, FOV).
  *Tested:* 7 unit tests. Browser with real pointer lock: 360 px drag right → yaw −45° (= 360 ×
  0.0022 rad); 300 px drag down → pitch 18° → 56°; large drag up → clamped at −30° with the
  camera held at 0.30 m; wheel → distance 5.5 → 7.9 m.
- **2.5 `player/PlayerController.js`.** Camera-relative WASD (local → world by camera yaw),
  normalized diagonals, sprint (Shift), damped acceleration/deceleration, slerp turning toward
  the input direction, `teleport()`.
  *Tested:* 8 unit tests (W moves away from the camera at 5 yaws; diagonal = straight speed;
  sprint 6.2 m/s; full stop; opposite keys cancel; facing; 180° turn; 30 vs 144 Hz distance
  within 2%). Browser: walk 3.20 m/s, sprint 6.20 m/s, stop → 0, `D` → moves +X and faces +X.
- **2.6 Procedural animation.** Distance-driven gait with planted feet: stance targets move at
  ground speed, swing targets follow an eased arc, analytic two-bone IK for hip/knee, ankle keeps
  soles flat, inverted-pendulum body bob, arm swing opposite to legs, torso lean and counter-twist,
  head stabilization, idle breathing/look-around, damped idle ↔ walk blend.
  *Tested:* unit tests measure planted-foot world motion < 0.1 mm per frame at walk and sprint
  speed at 30/60/144 Hz; no foot ever below the ground; swing foot lifts > 8 cm; settles to idle
  after stopping. Browser side-view screenshots of walk and sprint.
  *Found and fixed:* the first version (sine-driven knee bend) put the swing foot 1.3 cm **below
  the ground** near the end of each swing. Caught by the unit test; replaced with IK.
- **2.7 `player/Player.js` + integration.** Player composes controller + model; `Game` wires Input
  → Player → ThirdPersonCamera → DevTestScene with explicit update order; `ctx.player`,
  `ctx.cameraRig`; generic `addDebugControls` hook; `_own()` for non-updating disposables. The
  test scene now has a 60 m floor, a 1 m grid, a ring of 10 instanced pillars (1 draw call), and a
  sun whose shadow frustum follows the player. Temporary `ControlsHint` overlay (top center when
  the mouse is free, a small "Esc" reminder when captured).
  *Tested:* lil-gui `walk speed` → 5 made the player walk at 5.00 m/s (stride adapts); `distance` → 8 moved the
  camera to 8.00 m. A second Game instance created and disposed removed its canvas, hint and
  player, and its Input no longer reacted to keys.
- **Visual quality fix during 2.7:** the first browser screenshots showed a near-black character.
  Cause: `metalness 0.2` with no environment map (metals reflect their surroundings, and there's
  nothing to reflect yet) plus a dark palette. Lowered metalness to 0.05, lightened the
  suit/panel/pillar colors, raised the hemisphere fill 0.6 → 1.0, thickened the limbs slightly.
- **2.8 Phase review.** Production build at 1920×1080: **60 FPS**, 46 draw calls (character 19 + its
  shadow pass 19), 1,826 triangles, JS heap 4.9 MB, 0 console warnings/errors. Docs updated
  (ARCHITECTURE §3, §4.1, §5.2, §7, concept map; CLAUDE.md conventions).

- **2.9 Control layout revision (user request, 2026-12-01): keyboard-first, two-handed.**
  - `core/Input.js` → **`core/InputManager.js`**: action-based API (`isActionDown`,
    `wasActionPressed`, `wasActionReleased`, `actionAxis`), configurable `config.input.bindings`
    (the only place key codes live), runtime `setBindings`, typo protection (unknown action
    throws), optional mouse look (`mouseLook`, `setMouseLook`), browser defaults blocked for bound
    keys only while gameplay input is enabled (menus keep Tab/Space), key release when a text field
    gains focus, `actions` readout in the debug panel.
  - Movement moved to `↑ ↓ ← →` (`PlayerController` now reads actions; WASD no longer moves).
  - `ThirdPersonCamera`: `Q`/`R` keyboard rotation with an eased turn rate (≈0.3 s ramp, eases
    out on release, 2.2 rad/s top speed); `C` smooth reset behind the player's facing direction at
    default pitch/distance (manual rotation cancels it).
  - All remaining actions bound now and scheduled: jump 3.4, pause 5.4, inspect/interact 6.1,
    resource info 6.4, execute 7.3, network view 7.4, security console 8.2/9.2, objectives 10.1,
    mute 11.1 (map in ARCHITECTURE §5.2).
  - New `content/controls.js`: controls guide data (grouped by hand, hold/press, `available`
    flag), `keyLabel`, `resolveControls`, `promptFor` (HUD prompts). `ControlsHint` rebuilt from it:
    shows only working controls; collapses to a compact strip after the first move.
  - *Tested:* 84/84 unit tests (22 new or updated: the exact requested bindings and no
    duplicate keys; WASD never moves; held vs single-press; simultaneous ↑+←+Shift+Q with E taps;
    rebinding; scroll prevention only during gameplay; text fields; focus release; optional mouse;
    Q/R ease and frame-rate independence; C reset; guide ↔ bindings consistency).
    *Browser (dev and production):* WASD held 0.8 s → no movement; `↑` → 3.20 m/s and the guide
    collapses; `↑`+`←`+`Shift`+`Q` held while tapping `E` twice → sprinting 6.06 m/s (still
    accelerating), camera turning at 2.2 rad/s, both `E` presses registered exactly once; Q/R
    ease-out observed (0.99 → 0 rad/s); `C` → camera yaw −135° = player facing −135°;
    `defaultPrevented` true for arrows/Space/Tab/action keys; typing `↑` in a text field → no
    movement and the caret key isn't blocked; window blur while holding `↑` → speed 0; 0 console
    warnings.
  - *Environment note:* the user had their own `npm run dev` on port 5173. Vite 8 refuses a second
    dev server for the same project, so the test server ran on port 5199 with `--bypass-lock`. The
    user's server wasn't touched.

**Phase 2 test totals (incl. 2.9):** 84/84 unit tests · build passes · browser checks in dev and
production with 0 warnings/errors.

---

## Known issues and limitations

| ID | Issue | Severity | Status / planned fix |
|---|---|---|---|
| K1 | Vite template boilerplate present | Low | ✅ Fixed in 1.1 |
| K2 | No `test` script | Low | ✅ Fixed in 1.4 |
| K3 | No git remote, so there is no off-machine backup | Medium | Open: user to add a GitHub remote |
| K4 | Template CSS `color-scheme: light dark` | Low | ✅ Fixed in 1.1 |
| K5 | Browser verification so far is **headless Chrome only** (Apple M2). Firefox, Safari, Edge untested | Medium | Manual check now; full matrix in 13.1 |
| K6 | Headless Chrome caps at 60 FPS, so real performance headroom is unknown | Low | Re-measure on a real display; profiling pass in 12.1 |
| K7 | DPR watcher (moving the window to a monitor with a different pixel density) not exercised on real hardware; only the DPR-3 cap was verified | Low | Manual check if you have two monitors |
| K8 | `DevTestScene` is temporary placeholder content | — | Removed in Phase 4 (4.2–4.6) |
| K9 | Stats panel's first reading (~1 s) includes page startup, so it shows low FPS briefly | Cosmetic | Expected behavior of Stats |
| K10 | Debug grid lines are faint against the lighter test ground | Cosmetic (debug only) | Revisit when the Phase 4 palette exists |
| K11 | **No collision yet:** the player walks through the pillars and the floating cube, and can walk off the 60 m test floor (keeps walking at y = 0 over the void) | Expected | Phase 3 (3.2, 3.6) |
| K12 | Keyboard + captured mouse *at the same time* can't be automated (headless Chrome drops pointer lock on synthetic keys) | Test gap (smaller since 2.9: the mouse is now optional) | Manual check |
| K13 | The character's front is darker than its back: the test sun shines from behind the default camera, and there's no environment lighting yet | Cosmetic | Phase 4 lighting (4.3) and an environment map |
| K14 | Shadow edges may shimmer slightly while walking (the shadow frustum follows the player without texel snapping) | Cosmetic | Phase 4 (4.3) |
| K15 | After pressing Esc, Chrome blocks re-capturing the mouse for about 1 s (browser security rule); a click during that window does nothing (logged at `debug` level) | Browser behavior | Phase 5 pause menu will make this natural |
| K16 | Movement keys work even while the mouse isn't captured | ✅ By design since 2.9 (keyboard-first; mouse optional) | Phase 5 gates gameplay input by game state (menus/pause) |
| K17 | `ControlsHint` is a temporary overlay | — | Replaced by the menu Controls guide (5.3) and HUD (5.5) |
| K18 | Bound but not yet implemented: `Space` jump, `W` `E` `A` `S` `D` `F`, `Tab`, `Esc` pause, `M` mute. Pressing them does nothing yet (the hint doesn't advertise them) | Expected | Phases 3, 5–11 per the action map |
| K19 | Some keyboards can't register certain 4+ simultaneous keys (hardware rollover/ghosting), e.g. `↑`+`←`+`Shift`+`Q`+`E` | Hardware limit | Documented in GAME_DESIGN §4.5; layout keeps the common combos to ≤ 3 keys per hand |
| K20 | In Chrome, the `Esc` keydown that exits pointer lock may not reach the page | Browser behavior | 5.4 also pauses on pointer-lock loss during play |

---

## Decision log

| Date | Decision | Reason |
|---|---|---|
| 2026-12-01 | Use `WebGLRenderer` rather than `WebGPURenderer` | Stack requirement (WebGL); widest browser support |
| 2026-12-01 | Custom AABB/capsule collision, no physics engine | Avoids a dependency; static world is simple; good CG teaching value |
| 2026-12-01 | Character built from primitives with procedural animation | No asset pipeline needed; demonstrates the scene graph; rigged glTF is a Could-tier option |
| 2026-12-01 | HTML/CSS overlay UI, not in-canvas UI | Faster to build, accessible, easier forms for the consoles |
| 2026-12-01 | Unit tests with `node --test` | Zero new dependencies; pure simulation logic is testable in Node |
| 2026-12-01 | Synthesized SFX with the Web Audio API | Few or no audio assets to license; demonstrates the Web Audio API |
| 2026-12-01 | Vendor-neutral cloud terminology | Avoids branding and trademark issues; concepts transfer to any provider |
| 2026-12-01 | No deadline-driven scope cuts for now; keep the full plan | User said not to plan around the deadline. The scope-cut list in `TASKS.md` stays as a fallback |
| 2026-12-01 | **`PCFShadowMap` + `shadow.radius`** instead of `PCFSoftShadowMap` | `PCFSoftShadowMap` was removed in three r0.187 (it warns and falls back). The ARCHITECTURE doc was corrected |
| 2026-12-01 | **Loop uses the `setAnimationLoop` timestamp**, not `THREE.Clock` | `Clock` is deprecated in r0.187 (warns). The timestamp is equally precise and needs no extra object |
| 2026-12-01 | Loop scheduler is injected | Keeps `Loop.js` free of DOM/three, so frame-rate independence is proven by unit tests at 30/60/144 Hz |
| 2026-12-01 | Debug tooling via dynamic `import()` | Separate chunk; players never download or run debug code |
| 2026-12-01 | `ResizeObserver` on `#app` (+ DPR media query) instead of `window.resize` | Also catches container-only size changes and monitor DPR changes |
| 2026-12-01 | Base CSS lives at `src/ui/styles/base.css` (not `src/style.css`) | Matches the ARCHITECTURE folder structure |
| 2026-12-01 | Phase 1 test scene in its own `world/DevTestScene.js` | Self-contained and disposable; deleting it in Phase 4 touches only one line in `Game.js` |
| 2026-12-01 | Legs driven by **planted-foot targets + analytic two-bone IK** (not sine-driven joint angles) | The first version let the swing foot dip 1.3 cm below the ground; IK guarantees ground clearance and exact foot planting, and is a strong CG talking point |
| 2026-12-01 | Character parts **merged per bone and material** with vertex colors | 32 parts → 19 meshes (draw calls halved); one body material for all suit colors |
| 2026-12-01 | Character metalness 0.05 until an environment map exists | Metallic PBR surfaces render nearly black without anything to reflect |
| 2026-12-01 | Mouse rotation applied directly; only the follow position and zoom are damped | Smoothed mouse-look feels laggy; a smooth follow hides small position jitter |
| 2026-12-01 | `Input` latches per frame in `update()` (no `endFrame`) | One call, and every system sees identical input within a frame; simpler than the planned two-call design |
| 2026-12-01 | Character faces the *input* direction, not the velocity | More responsive turning; velocity lags because of acceleration damping |
| 2026-12-01 | `addDebugControls(debug)` hook called by `Game._register` | Each system owns its debug panel; nothing imports Debug.js statically |
| 2026-12-01 | Temporary `ControlsHint` overlay in Phase 2 | Without it, nobody knows to click the canvas to capture the mouse; removed in Phase 5 |
| 2026-12-01 | **Keyboard-first, two-handed controls** (user decision): arrows move; `Q`/`R`/`C` camera; `W E A S D F` actions; `Tab`/`Esc`/`M` interface; mouse optional | Comfortable simultaneous move + act; playable without a mouse. Replaces WASD movement |
| 2026-12-01 | Action-based `InputManager` with one bindings table | One place to change keys; systems can't drift out of sync; enables a rebinding screen later |
| 2026-12-01 | Browser defaults blocked only while gameplay input is enabled | Arrows/Space mustn't scroll during play, but menus need Tab/Space/Enter for keyboard navigation |
| 2026-12-01 | `Tab` objectives = **hold to show** | Matches the "glance" use, and no extra state to forget; can switch to toggle via the action type if preferred |
| 2026-12-01 | `W` inspect / `E` interact / `D` info defined as explain / act / monitor | Three distinct verbs, so no key overlaps in meaning |
| 2026-12-01 | Q/R rotate with a damped turn *rate* (not a damped angle) | Gives true ease-in/ease-out while held, and stays frame-rate independent (unit tested) |
| 2026-12-01 | Controls text generated from bindings (`content/controls.js`) | Guides and prompts can never show the wrong key |

---

## Session log

### 2026-12-01 — Session 1
- Inspected the project and wrote the full documentation set and roadmap.
- Committed the planning documents (user approved).

### 2026-12-01 — Session 2 (Phase 1)
- Fast-forward merged `docs/development-plan` → `main`; created `phase-1/core-engine`.
- Completed Tasks 1.1–1.7 (details above).

### 2026-12-01 — Session 3 (Phase 2)
- Pre-flight verification of Phase 1, committed Phase 1, created `phase-2/player-camera`.
- Completed Tasks 2.1–2.8 (details above).
- Control layout revision requested by the user, implemented as Task 2.9 (still Phase 2 scope:
  input and camera); later-phase actions documented and scheduled.
- **Next:** wait for user approval → Phase 3, Task 3.1.
