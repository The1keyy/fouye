# FOUYE — Progress Tracker

## Current status

| | |
|---|---|
| **Current phase** | **Phase 13 complete — v1.0.0 released 2026-12-05** (merged into `main` as `d1feee2`, live at https://the1keyy.github.io/fouye/) |
| **Next task** | None in the plan. Outstanding work needs people: the fresh-player playtest (13.8), the K82 listening check, the slides and the demo video |
| **Next action** | Wait for the user |
| **Branch** | `main` (release v1.0.0). `phase-13/release` is merged and kept for reference. The repository is public; MIT license |
| **Last milestone reached** | ✅ M4 — Release v1.0.0 |
| **Last updated** | 2026-12-05 |

### Phase overview
| Phase | Name | Status |
|---|---|---|
| 0 | Inspection and planning | ✅ Done (approved 2026-12-01) |
| 1 | Core engine foundation | ✅ Done (approved, committed `c982102`) |
| 2 | Input, character, third-person camera | ✅ Done (approved, committed `66510f2`) |
| 3 | Collision detection | ✅ Done (approved, committed `2f312a6`) |
| 4 | World, lighting, shadows (M1) | ✅ Done (approved, committed `6abd48d`) |
| 5 | Game states, menu, HUD shell | ✅ Done (approved 2026-12-02, committed) |
| 6 | Interaction and cloud infrastructure | ✅ Done (approved 2026-12-02, committed) |
| 7 | Network traffic and Free Roam (M2 / MVP) | ✅ Done (approved 2026-12-02, committed) |
| 8 | Firewall simulation | ✅ Done (committed; approval implied by the Phase 9 go-ahead) |
| 9 | IAM simulation | ✅ Done (committed) |
| 10 | Challenge mode, 3 levels (M3) | ✅ Done (approved 2026-12-04; merged into main 2026-12-04) |
| 11A | UI/UX audit and design system | ✅ Done (approved 2026-12-02) |
| 11B | Professional interface redesign | ✅ Done (approved 2026-12-02, committed `4568edd`, pushed) |
| 11C | Navigation, signage and wayfinding | ✅ Done (approved 2026-12-03, committed `3f70ec1`, pushed) |
| 11D | Camera, movement and player comfort | ✅ Done (committed `1403dd4`, pushed) |
| 11E | UMass Boston campus identity | ✅ Done (approved 2026-12-03, committed, pushed) |
| 11F | Interactive map, onboarding, accessibility | ✅ Done (approved 2026-12-03, committed `64aa71f`, pushed) |
| 11G | Usability testing, optimization and final polish | ✅ Done (`fb79915`, `ad86bda`; 11G.10 gate passed on mains power 2026-12-04; merged into main) |
| 12 | Audio (formerly numbered 11) | ✅ Done (approved 2026-12-04; committed `f3d64d8`; merged into main 2026-12-04) |
| 13 | Final optimization, testing, deployment, submission (M4; absorbs the old polish list) | ✅ Done (approved 2026-12-05; merged `d1feee2`; v1.0.0 released) — 13.8 playtest outstanding (needs people) |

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

### Phase 3 — Collision detection, gravity and jumping
- **Pre-flight:** docs unchanged since Phase 2; 84/84 tests; build passes; production browser
  regression of the keyboard layout passed (WASD doesn't move, arrows do, simultaneous inputs, Q/R/C,
  no scrolling, text-field and blur safety). Phase 2 committed (`66510f2`); branch `phase-3/collision`.
- **3.1 `physics/collide.js`.** `circleVsAABB` (closest-point MTV, center-inside case, writes into
  `out`), `rayVsAABB` (slab method, `maxT`), `circleOverlapsFootprint`. *Tested:* 16 unit tests
  (edges, corners, the diagonal gap, inside, touching, MTV separates, parallel rays, origin inside).
  *Found and fixed:* exactly-touching shapes counted as a zero-depth hit in one function but not
  the other; both are now strict.
- **3.2 `physics/CollisionWorld.js`** + controller integration. Box registry (`addBox`,
  `addFromObject`, `remove`, `removeByTag`), sub-stepped `moveCharacter`, `resolveCircle`,
  `groundHeight`, `ceilingHeight`, `raycast` (camera filter), pre-allocated contacts. The controller
  projects velocity off the contact normals → wall sliding. The test scene registers the cube,
  10 pillars, 3 jump blocks.
  *Tested:* 10 unit tests (+ controller tests below). Browser: walking into the cube stops at
  z = 1.41 (predicted 1.06 + 0.35); adding ← slides along the face at 2.36 m/s; the 0.6 m crate stops
  the player at the predicted z = 4.05.
- **3.3 Debug collider view.** `?debug` → Collision → "show colliders": one merged `LineSegments`
  (1 draw call), on top of everything, orange solid / red invisible; collider count readout.
  *Tested:* screenshot: wireframes match the cube (rotation-covering box), pillars, blocks, bounds.
- **3.4 Gravity, ground and jump** + the character requirements from the Phase 3 request:
  - `PlayerController`: gravity 22 m/s², jump height 1.2 m (`v = √(2gh)`), terminal velocity,
    exact `½·a·dt²` integration, step height 0.3 m, ground probe, head bump, coyote time 0.1 s,
    jump buffer 0.12 s, no double jump, 30% air control; `justJumped/justLanded/landingSpeed`.
  - **Separation of concerns:** new `player/CharacterAnimator.js` (idle, gait/IK, airborne pose,
    landing dip, blending); `CharacterModel` is now rendering-only. `Player` composes controller +
    model + animator and emits `player:jumped` / `player:landed`.
  - **Cloud-engineer look:** chest cloud badge (glow), comms headset (ear pods, mic boom, status
    light), server-rack backpack (vent slats + status strips), left-wrist tablet (glow screen),
    utility-belt pouches. Still 19 meshes; 900 triangles.
  - `jump` marked available in the controls guide.
  *Tested:* 14 controller-physics tests (wall stop, slide, no tunneling at dt = 0.1 s sprinting, apex
  within 3% of 1.2 m, 30 vs 144 Hz apex within 5%, one jump and one landing event, no double jump,
  holding Space doesn't repeat, buffer, running jump onto a 1 m box, step up/down, falling off a
  ledge passes intermediate heights, coyote time, head bump), 8 animator tests (planted feet at
  walk/sprint at 30/60/144 Hz, idle settles, idle is alive, airborne tuck, legs extend when
  falling, landing dip recovers without feet below the ground, gait phase frozen in the air).
  Browser: apex **1.1999 m**, lands at y = 0, 1 jump + 1 landing event (7.4 m/s); walked onto the
  0.25 m step (y = 0.25); running jump onto the 1 m platform (y = 1.00); mid-air screenshot shows the
  tuck pose.
  *Found and fixed:* (1) semi-implicit Euler made jumps lower at low frame rates (1.08 m at 30 Hz vs
  1.175 m at 144 Hz) → exact kinematic step; (2) a helmet vertex poked through the visor (dark
  hexagon in close-ups) → visor moved forward.
- **3.5 Camera collision.** Ray from the pivot to the desired camera position; padding 0.25 m,
  minimum 0.6 m; instant pull-in, eased recovery only after an obstruction (normal zoom isn't damped
  twice); invisible walls ignored. *Tested:* 2 unit tests; browser: behind a 4 m pillar the camera
  sat at radius 13.01 (pillar face ≈ 13.4, using 1.43 of 5.5 m), then eased back to 5.5 m within
  1.35 s after orbiting away.
- **3.6 World bounds.** Four invisible walls around the 60 m floor (`blocksCamera: false`).
  *Tested:* sprinting into the +Z edge holds the player at z = 29.65 (= 30 − radius).
- **3.7 Phase review.** All user-requested checks done in the browser on the **production build**:
  four directions (↑ −Z, ↓ +Z, ← −X, → +X; facing follows), diagonal 3.20 m/s, jump/land,
  rotation, idle/walk/jump animation screenshots, no scrolling (`scrollY` 0; `defaultPrevented` for
  all arrows + Space). 1920×1080: **60 FPS**, 48 draw calls, 2,378 triangles, 6.2 MB heap; 0 console
  warnings/errors. Teardown leaves nothing behind.

- **3.8 Player character redesign (user request).** Young Black streetwear cloud engineer: visible
  face (almond eyes with irises, brows, rounded nose, lips, ears), shoulder-length dreadlocks with
  gold cuffs + swept-back crown locs, oversized charcoal hoodie (hood down, drawstrings, pocket,
  dropped shoulders, glowing cloud logo) over a longer white tee, low-slung olive cargo pants with
  pockets and stacked cuffs, chunky white high-tops with glowing soles, gold chain + pendant, gold
  watch, glowing smart band, belt buckle. Same rig (all animation unchanged) + new `hair` and `eyes`
  bones. New shared kit `utils/lowpoly.js`. New "skin" material (roughness 0.42) for the head.
  Animator: loc sway (damped spring: trails when running, floats when falling, landing kick) and blinking.
  *Iterations from screenshots:* (1) face unreadable in the test lighting → added a shadowless fill
  light to the test scene and a glossier skin material, lightened the skin tone slightly while
  keeping it a rich deep brown; (2) an extra jaw piece read as a muzzle → removed; (3) eyes too
  round/"staring" → almond shape; (4) front locs crossed the cheeks → moved to the sides; (5) the
  box nose read as a plate → rounded faceted nose; (6) triangle budget 2,124 → 1,864 (open-ended
  loc strands, lower-detail hood).
  *Tested:* model tests (height ~1.8 m, feet at 0, faces −Z, face features in front of the skull,
  hair/eyes bones, < 2,000 triangles, ≤ 22 meshes); all gait/jump/landing animator tests still pass.
- **3.9 Dog companion v1, "Byte" (user request).** `companion/` with DogModel (stocky pit-bull-type mix,
  warm brown with a white blaze/muzzle/socks, rose ears, tongue, tail, old tarnished chain collar
  with one rusty link and a glowing cloud tag; 12 meshes, ~910 triangles), DogAnimator (trot with
  diagonal pairs, sit, tail wag, ear flop, panting, head turn/tilt), DogController (arrive steering to
  a side-behind slot, personal space, collision + wall sliding, ground following, look at the player,
  sit after 3 s, teleport catch-up > 16 m), Companion; `config.companion` (`enabled` flag).
  *Iterations from screenshots:* brows initially read as a scowl → raised inner ends (friendly,
  loyal; avoids the "aggressive pit bull" stereotype); side "stripe" boxes and a back "saddle" read as
  planks/fins → removed; legs too thin for the breed → thickened; chain links too small → chunkier.
  *Tested:* 10 unit tests (model budget/orientation/bones, starts in slot, follows walking player and
  settles without jitter, keeps up with sprint, personal space, sits/stands, looks at the player,
  teleport catch-up, walls block it, animator diagonal pairs/wag/sit). Browser (dev + production):
  sits after 3.9 s idle; follows a walk at 3.09 m/s and a sprint at 6.21 m/s; settles 1.92 m from
  the player; screenshots of the pair, trot, sit and close-up.
- **Re-verification after 3.8/3.9 (production build):** every Phase 3 browser check still passes
  (4 directions, diagonal 3.20 m/s, wall stop/slide, jump apex 1.1999 m, step, crate, platform,
  bounds 29.65, no scrolling); teardown clean; 1920×1080 **60 FPS, 72 draw calls, 6,026 triangles**,
  6.8 MB heap; 0 console warnings/errors.

- **3.10 Premium streetwear redesign + signature pendant (user request; supersedes the 3.8 look).**
  - **Sculpting kit** (`utils/lowpoly.js`): `sculpt` builds smooth surfaces from a radius function
    r(u, t) with UVs (ring convention u 0.25 = front); `sculptLimb`, `ellipsoid`, `twistStrand` (helical
    two-ply rope); `bake` remaps UVs into atlas regions; `attachParts` merges per bone and material.
    *Found by test:* the first triangle winding faced inward (would have rendered inside-out);
    fixed and locked by a unit test.
  - **Player:** athletic shirtless body (pecs, abs, lats, blades, deltoids, biceps/triceps,
    forearms), sculpted face (jaw, chin, cheekbones, sockets, brow ridge) with eyes (white, iris,
    pupil, glint, heavy upper lid), brows, nose (bridge/tip/wings), full lips, ears, blink; barrel
    twists + red paisley bandana (knot + tails, on the swaying hair bone); slightly sagging black
    cargo pants with red waistband, pockets, folds, belt + gold buckle; black/red high-tops; thick
    gold Cuban chain (30 twisted links along a spline) + bracelet; red wrist band.
  - **Tattoos:** `player/tattooAtlas.js`, a software rasterizer (anti-aliased disc stamping, Bézier and
    arc helpers) painting a 1024² atlas: chest wings/feathers + banner, rib circuit traces, back
    cloud with red halftone + circuit roots, shoulder-blade mandalas, chevron shoulder caps, sleeves,
    forearm circuit + cloud; bandana paisley; a clean skin region for face/neck/hands.
  - **Pendant:** `player/SecurityPendant.js`, an extruded bevelled gold cloud with a raised shield and a
    keyhole *hole*, a dark backing visible through it, and a bail ring; polished gold with
    reflections from a new PMREM studio map (`world/reflectionMap.js`, used per material only).
    States idle/secure/traffic/threat with distinct pulses; `security:indicator` event wired
    through `Player`; debug panel preview buttons. Swing: a 2-axis damped pendulum (apparent gravity
    from acceleration, falling, landing, turning, stride).
  - *Iterations from screenshots:* flat discs on the shoulders → fully rounded deltoid caps; front
    twists hid the bandana → removed/shortened; twists too smooth → deeper helix; red state read
    salmon on gold → the shield's base darkens and reflections dim while lit; colors washed out to
    white by ACES → glow 2.4 → 1.5; wide "startled" eyes → almond whites + heavier lids;
    17k-triangle budget (from 22.7k: fewer chain/bracelet segments, lighter pendant curves).
  - *Tested:* model (height 1.79 m, feet at 0, faces −Z, eyes protrude past the sockets, pendant
    in front of the chest and > 10 cm wide, gold is metallic, bones), pendant (idle = no glow, each
    state's color, timed revert + fade, base darkening, unknown state rejected, geometry, Player event
    wiring + unsubscribe), atlas (ink in every tattoo region, clean plain region, red bandana, sRGB),
    kit (outward normals, ring convention, extents, UV remap), animator (pendant swings back when
    accelerating, forward when braking, kicks on landing, sideways when turning, settles).
    Browser: states via real events (green/blue/red), swing range −0.065…+0.72 rad during sprint /
    stop / jump, close-up screenshots of all states.
- **3.11 Companion refinement (user request).** Sculpted muscular dog (deep chest, tucked waist,
  shoulder/haunch muscle, spine ridge, broad head with cheek muscles and stop, angled hocks), vintage
  metal chain (24 reflective links) + cloud tag; DogAnimator idle (breathing, look-around, sniff, sit),
  walk (trot) and run (gallop with spine flex, ears back, tail streaming), blended by speed;
  DogController path clearing.
  *Iterations:* eyes buried inside the skull → moved to the surface; sparse floating chain links → 24
  larger links. *Tested:* gallop front legs move together at run speed (> 95% of frames), dog never
  overlaps the player's body when the player walks straight at it, plus all earlier companion tests.
  Browser: run weight 0.99 at 6.2 m/s, sits after 3.9 s, settles 1.92 m away.
- **Re-verification (production build):** all Phase 3 checks, keyboard controls, pendant, companion,
  teardown pass; 1920×1080 **60 FPS, 88 draw calls, ~47k triangles (incl. the shadow pass), 13.7 MB
  heap**; 0 console warnings/errors.

**Phase 3 test totals (incl. 3.8–3.11):** 162/162 unit tests · build passes · browser checks in dev and
production with 0 warnings/errors.

### Phase 4 — World building, lighting and shadows (M1)
*Resumed after a usage-limit interruption:* re-checked every new module (all loaded), confirmed
4.1–4.5 were written but untested/unintegrated, and resumed at the missing 4.6 (`World.js`).
- **4.1 `world/materials.js`:** structure / metal (flat, vertex colors), rack, and one HDR glow material
  per zone color (unlit, color × 1.35 → bloom without washing out).
- **4.2 `world/Environment.js`:** sky dome ShaderMaterial (gradient + hashed procedural stars), FogExp2
  matched to the horizon, 120 m floor with a generated tile texture (mipmaps, anisotropy 8), glowing
  edge trim, rocky underside + floating debris, 700 GPU-animated dust particles (1 draw call).
- **4.3 `world/Lighting.js`:** hemisphere + moon key (2048² PCF shadow, 36 m area following the player,
  **texel snapping** in the light's own frame) + fill + scene-wide image-based ambient
  (`scene.environment`, intensity 0.3) + 7 landmark point lights.
- **4.4 props:** `WorldKit` (block, cylinder, railing, floor strip, cable, terminal, stairs, sign,
  planter, instanced racks; every solid prop registers a collider; anchors recorded) and
  `infrastructure.js` (cloud core with rotating rings, load balancer tower, DB silos, storage stack,
  firewall gate with an animated additive shader field, watch towers, vault doors, gateway arch).
- **4.5 zones:** Hub (+ gateway), Compute, Security, Identity per GAME_DESIGN §6; 16 terminals.
- **4.6 `world/World.js`:** assembles everything, perimeter railings + invisible walls, glow
  "breathing", debug folder, full dispose; replaces the deleted `DevTestScene`. 525 static parts →
  8 merged meshes; 78 colliders; 26 world meshes in total (merged the vault spokes and cloud puffs).
- **4.7 bloom:** EffectComposer (RenderPass → UnrealBloomPass → OutputPass), debug toggles;
  `renderer.info` now reset once per frame so it counts every pass.
- **4.9 extras (user request):** dog stuck recovery; player fall-safety respawn.
- *Iterations from screenshots:* first render was washed out in green haze → glow 2.2 → 1.35, bloom
  0.55/0.82 → 0.32/0.92, landmark lights 14 → 5 cd, ambient/IBL lowered, thinner strips/cables, dust
  faded near the camera; stars drew as grey "confetti" cells → round dots at cell centers; shadow
  acne on vault frames → normalBias 0.045; draw-call counter read "1" with bloom → per-frame reset;
  a jersey barrier blocked the firewall console's standing spot (found by test) → moved.
- *Tested:* 9 world tests (budget, anchors, free spawn and terminal spots, colliders inside the
  platform, **integration walk from spawn to every zone with the real controller and colliders**,
  boundaries on all sides, mezzanine stairs, texel snapping, clean unload) + 3 new companion/physics
  tests (stuck recovery, no false recoveries, fall respawn). Browser (dev + production): rack-row stop
  at z 3.55, camera pulled to 1.17 m in front of the vault building, jumps onto the 0.6 m and 1.6 m
  crate tiers, mezzanine y 1.00, west edge held at x −58.93, dog follows a sprint and recovers from
  behind the security wall, mid-air while sprinting + turning, no scrolling, screenshots of every zone.
  Performance: **60 FPS in every zone, 104–120 draw calls (incl. shadow + bloom passes), ~68k
  triangles, 14.8 MB heap at 1080p**; 0 console warnings/errors.

**Phase 4 test totals:** 173/173 unit tests · build passes · browser checks in dev and production with 0
warnings/errors.

### Phase 5 — Game states, menu, HUD shell
*(updated after every subtask)*
- **Pre-flight:** Phase 4 verified (committed + pushed `6abd48d`, clean tree, 173/173 tests, build OK; remaining Phase 4 issues are cosmetic). Branch `phase-5/game-flow`.
- **5.1 ✅ `core/StateMachine.js`:** whitelisted transitions, exit-before-enter, `current` set before enter (chaining allowed), transitions inside exit rejected, config validated. *Tested:* 8 unit tests.
- **5.2 ✅ `ui/UIManager.js` + `ui/panels/Panel.js` + `styles/panels.css`:** panel stack, gameplay-input gating (`setGameplayActive`), pointer-lock release on open, Esc closes the top panel / `onEscape` / non-closable; Panel base (dialog roles, ↑/↓/Home/End focus ring, Enter/Space via native buttons, focus restore). *Tested:* 7 unit tests; in-browser keyboard/cursor AC verified together with 5.3 (see below).
- **5.3 ✅ Main menu + `modes/MenuMode.js` + `modes/GameFlow.js`:** game states BOOT → MENU ⇄ FREE_ROAM ⇄ PAUSED; systems registered with state predicates (`living`: player/dog/world animate in MENU + FREE_ROAM; `gameplay`: third-person camera in FREE_ROAM); cinematic orbit camera; panels (`ui/panels/menus.js`): main menu (brand, Free Roam, Challenges, Controls, Settings*, Credits), Challenges (3 locked levels), Controls guide (17 controls from the live bindings, 9 'coming soon'), Credits, Glossary placeholder. *Browser:* boots to MENU with Free Roam focused and gameplay input off; held ↑ doesn't move the player in the menu; menu camera orbits; ↑/↓/Home move focus (wrapping), Tab skips disabled items, Enter opens panels, Esc closes and restores focus, Esc on the main menu is ignored; clicking Free Roam starts play (movement works). Screenshots at 1366×768 and 1920×1080. *Fixed:* guide columns misaligned + 'coming soon' wrapping + guide overflowing at 1366×768 (widened to 4 columns). *Settings button disabled until 5.6. **5.2 AC verified here** (cursor freed, movement frozen, Tab/Enter/arrows in menus).
- **5.4 ✅ Pause menu:** Resume (Esc), Controls, Settings*, Glossary (placeholder), Quit to Menu; `pause` marked available in the controls guide. *Browser:* Esc while walking → PAUSED with the pause menu; **world frozen** (player position, animation clock, GPU dust time and dog identical 1 s later); Esc → resume with no drift (the held ↑ was released); losing pointer lock during play → PAUSED; opening a panel while the mouse is captured releases it **without** pausing; **3 full menu ⇄ play ⇄ pause cycles leave identical counts** (114 scene objects, 67 geometries, 19 textures, same panels and listeners). Screenshot of the pause menu.
- **5.5 ✅ `ui/HUD.js` (replaces the deleted `ControlsHint`):** key-prompt slot (`showPrompt/hidePrompt`, labels from `promptFor` → follows rebinding), toasts (`toast()` or the `hud:toast` event; info/success/warning/danger; max 4; aged by frame dt so they pause), crosshair (brighter when mouse look is captured), objectives slot (`setObjectives`), controls strip from the bindings; visible only in FREE_ROAM (CHALLENGE later). Welcome toast on entering Free Roam. **K38 fixed:** gateway glow 1.35 → 0.95. *Browser:* hidden in MENU/PAUSED, visible in play; prompt shows [E]/[W]/[D] with the right labels; objectives with a done item; two toasts stacked, expired after 3.5 s; screenshot.
- **5.6 ✅ Settings + storage** — `core/Settings.js` (schema, validation, quality presets), `utils/storage.js` (versioned `fouye:v1`, corrupt-safe), `ui/panels/SettingsPanel.js`; `applySettings` drives mouse look/sensitivity/invert-Y, camera turn speed, pixel ratio, bloom, shadow map size/radius (`Lighting.setShadowQuality`) and dust count (`Environment.setDustCount`). Browser-verified (headless Chrome, DPR 2): keyboard nav into Settings, slider ←/→ updates live, Low → pixelRatio 1 / bloom off / shadow 1024 / dust 250, values survive reload, Reset restores defaults; 0 console warnings. 194/194 tests.
- **5.7 ✅ Loading screen (BOOT)** — static markup + inlined critical CSS in `index.html` (styled before the JS bundle arrives); `ui/LoadingScreen.js` (`setProgress`, `finish` fade-out with reduced-motion fallback, `dispose`, `nextPaint`); `Game.init({ onProgress })` reports 4 steps (renderer → campus → characters → shaders) and yields a paint between them; shader warm-up via `renderer.compileAsync` (removes the first-frame compile hitch). Loading CSS moved out of `panels.css`. Browser-verified (8× CPU throttle): steps 20 → 55 → 80 → 100 % in order, screen removed, menu open with focus on Free Roam, 0 warnings; with WebGL disabled the screen is removed and the fatal-error box shows. +3 unit tests (197/197).
- **5.8 ✅ Phase 5 review:** full regression on the **production build** (`vite preview`), headless Chrome: Phase 3–4 suite (collision, camera collision, jump tiers, stairs, boundary, dog follow + stuck recovery, simultaneous keys, no page scroll, WASD never moves, Q/R/C camera, E once per press, pendant states + swing, dog sit/walk/gallop blend, dispose leaves no canvas/HUD/panels/listeners); performance tour 60 FPS at 104–120 draw calls, 1080p spawn 60 FPS / 119 calls / 68k tris / 17.8 MB heap; Phase 5 suite (menu, pause freeze + 3-cycle leak check, HUD, pointer-lock pause, controls guide 17 entries in 4 groups fitting 1366×768, settings + reload persistence, loading steps). 0 console warnings/errors in every run. Docs: ARCHITECTURE (modules, states/transitions, gating, persistence + presets, events, concept map), PROGRESS (K15–K20/K38 closed, K39–K43 added, decisions). Reviewed K39–K43: none blocks Phase 6.

### Phase 6 — Interaction system and cloud infrastructure
*(updated after every subtask)*
- **6.1 ✅ Interaction system** — `interaction/Interactable.js` (pure: verbs, cached prompts, revision), `interaction/targeting.js` (pure: distance-to-edge + dot-product facing test + screen-side test + hysteresis), `interaction/Highlighter.js` (one shared HDR ring + floating marker, additive, fades; 2 draw calls when visible — the props are static-batched so per-prop emissive would cost ~16 calls), `interaction/InteractionSystem.js` (E → `interact:use`, W → inspect card + camera framing, D → `interact:resourceInfo`, focus/blur events; runs in FREE_ROAM only, idle while a panel is open), `interaction/worldInteractables.js` (16 terminals from world anchors), `ui/panels/InspectPanel.js` (docked right, zone accent, closes with W/Esc), `ThirdPersonCamera.focusOn` (over-the-shoulder framing, zoom restored), `content/zones.js`; inspect/interact marked available. *Browser (dev, headless Chrome):* target + highlight + `[E] Read terminal [W] Inspect` in front of a terminal; none when turned away, behind the screen, or 4 m away; E once per press even with 6 key-repeats; W opens the card and frames the camera, W again / Esc close it (no pause), zoom restored; walking away clears the prompt; guide lists Inspect/Interact as available; 0 warnings. *Fixed during testing:* W-to-close reopened the card (the same keydown bubbled to the InputManager after re-enabling input → `stopPropagation`). **Found + fixed (Phase 4 bug, K44):** bloom flashed on/off every 4.8 s because the breathing neon (±12 %) straddled a hard bloom threshold (frame brightness jumped 42 → 84); soft-knee high-pass (`smoothWidth` 0.6, threshold 0.72, strength 0.24) → brightness now breathes 44 → 61 smoothly. +9 tests (205/205).
- **6.2 ✅ `content/terminals.js`** — 16 entries (one per terminal placed in Phase 4; GAME_DESIGN §6 places 4 per area, TASKS said ≈12): title, one-line summary (inspect card), 2–4 sentence body, "see it in the world" hint, 27 glossary terms. Reviewed for accuracy and vendor neutrality (generic terms only: load balancer, object storage, private subnet, IAM…; first-match firewall semantics stated as "in many firewalls, including this campus"; IAM evaluation order matches ARCHITECTURE §5.7). `content/zones.js` holds zone names. *Tested:* 5 unit tests: content ↔ world ids match one to one, 2–4 sentences each, no provider names, unique defined terms, and every terminal's standing spot (1.3 m in front of the screen) is collider-free and targets that terminal (210/210).
- **6.3 ✅ Info Terminal panel + discovery** — `ui/panels/TerminalPanel.js` (title, zone, discovery status, 2–4 sentence explanation, "See it in the world", glossary terms it unlocks; closes with E/Esc), `interaction/TerminalReader.js` (on `interact:use` for a terminal: discover + open; prompt becomes "Read again" once read), `core/Progress.js` (pure; discovered terminals persisted in `fouye:v1` under `progress`, ids validated against content, `terminal:discovered` emitted once per terminal, `unlockedTerms()`), HUD discovery counter (top right, "Concepts discovered n/16", bump animation, reduced-motion aware), Glossary panel now lists unlocked terms (was a placeholder, K41), `Panel.closeOnKeys` (shared by inspect + terminal panels; stops the keydown so closing never re-triggers the action). Settings and progress share one `Storage`. *Browser (fresh profile):* counter 0/16 → E reads "What is the cloud?" → "✓ New concept discovered · 1/16", 2 terms, 1 event, saved; E closes without reopening; E again → "Already discovered · 1/16" (no event); Esc closes without pausing; **after reload 1/16 persists** and the prompt says "Read again"; second terminal → 2/16; glossary shows 4 terms with sources; screenshots; 0 warnings. +4 unit tests (214/214).
- **6.4 ✅ Interactive infrastructure** — `simulation/infrastructure/CloudInfrastructure.js` (pure: gateway → load balancer → web servers → database/storage; online/offline/failed; traffic reaches a component only if the whole upstream chain is online; live load/throughput/connections/packets from a smooth deterministic demand curve; `blockedBy()` explains idleness), `content/infrastructure.js`, `visuals/InfrastructureVisuals.js` (6 status beacons in ONE InstancedMesh with per-instance colors: green serving / amber idle / dark off / red blinking failed; the 96 rack light strips take the servers' state via instanceColor; landmark point lights dim/off/flicker red by intensity, never by visibility, so no shader recompiles), `ui/ResourceCard.js` (D: non-modal live card: status pill, load bar, req/s, connections, packets, plain-language reason), `interaction/InfrastructureController.js` (5 interactables: E power off/on/restart, W inspect, D info; emits `infra:stateChanged` + toast). Rack strips now use a white HDR material tinted per instance (same look). resourceInfo marked available. *Browser:* at the load balancer: prompts `[E] Power off [W] Inspect [D] Info`; D shows the card, values update live (61 % → 63 %, packets 18,104 → 23,229); E → LB offline: light 5 → 0, racks dim, servers/database/storage "idle", card "Powered off. The Web Servers behind it get no traffic.", 1 event; in the server aisle the card follows: "Running, but no traffic arrives: the Load Balancer is offline."; E powers the servers off (racks dark); LB back on; failed (debug) → red blinking racks + "Restart"; E restarts; far away the card says no resource nearby; D hides it; 61 FPS, 101–121 draw calls; 0 warnings. *Fixed:* server beacon at camera height looked like a blob in the aisle → raised to 5.4 m, beacons smaller. +4 unit tests (218/218).
- **6.5 ✅ Phase 6 review** — full regression on the **production build** (headless Chrome, 0 console warnings/errors in every run): Phase 3–4 suite (collision, camera collision, jumps, stairs, boundary, dog follow + stuck recovery, simultaneous keys, controls, pendant, dog gaits, dispose), performance tour 60 FPS at 105–123 draw calls (≤ 150), 1080p 60 FPS / 120 calls / 68k tris / 17 MB heap; Phase 5 suite (menu, pause freeze, 3 menu ⇄ play cycles with identical counts 118 objects / 68 geometries / 19 textures, HUD, pointer-lock pause, guide 17 controls with 5 'coming soon', settings + reload, loading screen); Phase 6 suite (targeting/highlight/E/W on terminals, terminal discovery + reload persistence + glossary, infrastructure states + live card). Docs: ARCHITECTURE (modules, §5.4 interaction design incl. why proximity + dot product instead of ray picking, events, persistence, concept map +7 rows), GAME_DESIGN (16 terminals, interactive infrastructure). 218 unit tests.

### Phase 7 — Animated network traffic + Free Roam
*(updated after every subtask)*
- **7.1 ✅ `simulation/network/NetworkGraph.js`** — nodes (endpoint/component/junction) + undirected links with lengths; `findPath(from, to, { canPass })` = Dijkstra by cable length, returns nodes + directed hops (dir −1 = walking a link backwards, used by responses) + total length; validates duplicates/unknown nodes/lengths. **Campus layout** `world/network/campusNetwork.js` (pure data): 13 nodes (internet, gateway, load balancer, front switch, 4 web servers = the 4 rack rows, private switch, database + replica, object storage) and 14 cable routes as point lists; `createCampusGraph()`. *Tested:* 6 unit tests (paths, reverse paths, shortest by length not hops, canPass detours/unreachable, invalid definitions, campus: cables start/end at their nodes, every component reachable, database only via the private switch, no route around a down load balancer).
- **7.2 ✅ `visuals/PacketRenderer.js`** — ONE pooled `InstancedMesh` (capacity 400; `mesh.count` = live packets; DynamicDrawUsage matrix + color buffers), per-instance color/size by type (request, response, data, error, dropped burst, probe), arc-length positioning (`curve.getPointAt`) for constant speed; tracks the nearest moving packet to a point (pendant, 7.3). The World now builds **all network cables from `campusNetwork.js`** (`World._buildNetwork`: one Catmull-Rom tube per link, high-resolution arc-length table, curves + lengths + node positions in `world.network`); the 5 old ad-hoc cables in HubZone/ComputeZone were replaced (new routes: gateway → around the plaza → load balancer → switch → each rack row → private switch → database → replica; switch → storage). Config `network`. *Tested:* 2 unit tests (one curve per link through its points, length sane; 300 packets → `count` 300, one mesh, instance positions equal the cable curve + lift within 1e-5 m in both directions). *Browser (dev):* 300 packets moving over all 14 links at 9 m/s: **60.3 FPS, +1 draw call** (104 → 105); screenshots of hub, compute, backend, gateway cables. HDR gains lowered slightly after viewing (packets bloomed heavily up close). 235/235 tests.
- **7.3 ✅ `simulation/network/trafficGen.js` + live traffic** — pure `TrafficSimulation`: pooled packets (≤ 400), ambient spawn rate = demand / 150 requests per packet, decisions on arrival (offline/failed component → red drop where it stands; load balancer round-robin over healthy servers; a request still at the switch whose server just died is re-sent (LB retry); overloaded server drops its excess share; served request → green response or orange error if its database/storage is down, + blue data packets; every 3rd DB write replicated), `sendProbe()` (gold, 2.2× speed) reports trace / where + why blocked; seeded PRNG. **Model reworked for scaling:** the server fleet is now **4 web servers (one per rack row)**: the load balancer splits traffic over online servers (each 420 req/s), fewer servers → busier → drops above capacity; database/storage need ≥ 1 server; `blockedBy` reports the group when all are down; rack strips colored per row (`WorldKit.rack({ group })`, `anchors.rackLightGroups`), server-room light dims per server; server interactables at each row's east end (fixes K49); card notes explain rerouting and overload. `interaction/TrafficController.js`: sim ↔ PacketRenderer, F → one probe + result toast (✓ path and time / ✗ blocked at X: why) + pendant secure/threat, `security:indicator` 'traffic' every 0.5 s while a packet is within 3.5 m. `execute` marked available. *Tested:* 9 traffic tests + 6 model tests (237 total). *Browser (dev):* ~150–185 packets in flight, 60.5 FPS, 123 draw calls; E at Web Server 2 → 0 new requests routed to it, none heading there after 203 ms (2 already on its cable lost), row dark, card "…sends its share to the other 3 servers"; one server left → "Overloaded: about 71 % of requests are dropped"; F ×2 → exactly 2 probes; probe → "✓ answered in 11.5 s: Internet → Internet Gateway → Load Balancer → Web Server 2 → Database → back"; LB off → "✗ blocked at the Load Balancer: it is offline"; pendant 'traffic' near cables; 0 warnings. Probe color made more saturated after viewing (washed out to pale yellow).
- **7.4 ✅ `modes/FreeRoamMode.js`** — the sandbox mode on top of the shared systems Game wires (world, terminals, infrastructure, traffic): **A** toggles the network view (`ui/NetworkOverlay.js` + `styles/network.css`: HTML labels projected from 3D over all 13 network nodes with live state — req/s, idle, offline, failed, overloaded, replica "in sync" — scaled/faded by distance; packet color legend); **first steps** checklist in the HUD objectives slot (`content/freeRoam.js`: read a terminal, inspect a machine, open the live card, network view, send a test request, switch a server off; keys from the live bindings shown as key caps; completes from the real events; persisted via new `Progress` flags so it never returns once done; completion toast); sandbox Security Console = placeholder (S stays 'coming soon' until Phase 8). `HUD.setObjectives(list, title)` renders "[E] …" as key caps. Traffic **pre-warm** (25 simulated seconds at boot) so packets fill every cable on the first frame. `toggleNetworkView` marked available. *Tested:* +2 unit tests (flags; prewarm) → 239. *Browser (dev, fresh profile):* checklist shows 6 steps; A → overlay with 9 labels on screen from the hub + 6-row legend; A hides it; doing each step with the real keys ticks all 6 → "First steps complete…" toast → list hides 4 s later → stays hidden after reload; **leak check:** 3 × (menu → Free Roam → visit hub/compute/security/identity/gateway → network view on/off → pause → menu) after one warm-up cycle: objects 119/119, geometries 72/72, textures 19/19, programs 35/35, UI nodes 173/173, event listeners 20/20 (heap 27.1 → 29.5 MB without forced GC); 200 packets alive 2.5 s after load; 0 warnings. *Found during testing:* the first measurement without warm-up showed +1 geometry/+11 DOM nodes = first-time pause-menu mount and first render of a zone, not a leak.
- **7.5 ✅ MVP checkpoint (M2)** — full regression on the **production build** (headless Chrome, 0 console warnings/errors in every run): Phase 3–4 (collision, camera, jumps, stairs, boundary, dog follow/recovery, controls, pendant, dog gaits, dispose); performance tour **with live traffic**: hub 59.9 FPS / 121 calls / 70k tris, compute 60 / 107, security 60 / 106, identity 60 / 110, edge 60 / 124; 1080p spawn 60 FPS / 121 calls / 70.6k tris / 18.9 MB heap; Phase 5 (menu, pause freezes world and packets, 3 cycles identical counts, HUD, pointer lock, guide 17 controls with 3 'coming soon', settings + reload, loading); Phase 6 (interaction, terminals + persistence + glossary, infrastructure incl. web2 off/failed/restart); Phase 7 (300 packets at 60.3 FPS without extra draw calls beyond the one packet mesh; ~205 packets alive, 60.5 FPS / 123 calls; web2 off → 0 new requests, cleared in 406–443 ms; overload; 2 F = 2 probes; probe ✓ 12.5 s; LB off → ✗ blocked at the Load Balancer; first steps + persistence; 3 menu ⇄ play ⇄ every zone cycles with identical counts 119 / 72 / 19 / 35 programs / 173 UI nodes / 20 listeners). *Test-harness incident (not a game bug):* two regression runners overlapped and shared Chrome's debugging port, so one script navigated the other's page (seen as a mid-test reload); confirmed with CDP navigation/initiator tracing, then re-run clean (0 reloads in 3 runs); the harness now kills its Chrome on exit. Docs: ARCHITECTURE (§5.5 rewritten, modules, events, update order, pendant emitters, concept map +5), GAME_DESIGN (traffic, 4 servers, first steps), K49 closed, K50–K55 added. 239 unit tests (Phase 7 scope).

### Phase 8 — Firewall simulation
*(updated after every subtask)*
- **8.1 ✅ `simulation/firewall/FirewallEngine.js`** — pure: `validateRule`, `matches`, `evaluate` (top to bottom, first match wins, else default deny; `ANY` wildcards), `FirewallEngine` (add at position / update / remove / move / presets, ≤ 8 rules, invalid rules rejected and the list left unchanged, per-rule + default hit counters, `toJSON`). Simplifications stated in code and shown in the console (named sources instead of CIDR ranges, stateful replies, ordered first-match like network ACLs/host firewalls rather than allow-only cloud firewalls). *Tested:* **12 unit tests** (default deny, allow names its rule, first match, reorder changes the verdict, each ANY wildcard, one mismatched field skips a rule, explicit deny-all vs default, hit counters + reset, invalid create/edit rejected, list limits + move bounds + remove, insert/update/onChange/presets/toJSON, headers-not-intent).
- **8.2 ✅ Security Console (Firewall tab)** — `ui/panels/SecurityConsole.js` + `styles/security.css` + `content/firewall.js` (field labels, presets Recommended / Wide open / Clear all, simplifications note, `explainVerdict`): ordered rule table (Action / Protocol / Port / Source dropdowns offering only valid values; per-rule live hit counters; ↑ ↓ ✕), default-deny row with its own counter, + Add rule (≤ 8), presets, live scores (legitimate delivered %, attacks blocked % over the last minute), wide-open warning, **feed explaining each decision in a sentence** ("Port scan from Known-bad range to port 22: blocked by rule 1 (Deny · Any protocol · Any port · Known-bad range)."), Send test wave (F), Identity tab shown disabled (Phase 9). Opens with **S** anywhere in play or **E at the gate** (new `console` interactable, prompt "[E] Open Firewall Console"). Rules persist (`fouye:v1` → `sandbox.firewallRules`, validated on load). Network branch added: gateway → **edge router** at the hub → west to the load balancer / **east through the firewall gate to the protected app** (`campusNetwork.js`); simulation got `filters` + `spawnSecurity` + `onSecurity` events. `openSecurity` marked available. *Tested:* 4 firewall-traffic unit tests (app reachable only through the gate; recommended rules deliver + answer legit and stop every attack; wide-open → breaches; no rules → default deny blocks users too) → 260 total. *Browser (dev):* S opens it (fresh = wide open + warning); keyboard only: Home, → / ← change Action (Allow ⇄ Deny), ↑ ↑ W Space inside the console never move the player, Enter on + Add rule adds a row and focuses it, ↓/↑ buttons reorder; mouse: Recommended preset; invalid `port: 8080` rejected ("Port must be one of 22, 80, 443, 3306, ANY."), dropdowns offer 2/3/5/4 values; F inside sends a wave → live counters (r1 17, r2 12, r3 3, default 3) and scores 100 % / 100 %; S closes; Esc closes without pausing; E at the gate opens it; **rules survive a reload**; footer visible at 1280×720 / 1366×768 / 1920×1080 (body scrolls only on short screens); 0 warnings. *Fixed during testing:* keyboard focus fell out of the dialog after moving a rule to the top (its ↑ became disabled) → focus falls back to the other move button / Action; doubled wording "Admin SSH from the office from Admin office"; console footer could be pushed off-screen → pinned header/footer.
- **8.3 ✅ `visuals/FirewallGateFX.js` + pendant** — CPU particle system on ONE pooled InstancedMesh (≤ 384 shards, explicit Euler with gravity, floor skid, recycled oldest-first; additive blending so fading = scaling color), allowed packets → green ring pulsing in the plane of the gate (≤ 16, pooled) + field flash green; denied → 22 red shards burst back toward the attacker + field flash red/white. Field flash uses a **weighted crossfade** (base × (1−k)² + flash × k) so red → green never passes through yellow. Pendant (via `security:indicator`): **secure** (green) when legitimate traffic passes the player's rules, **threat** (red) + toast when an attack reaches the protected app; only within 30 m of the gate or with the console open; threat suppresses secure for 2.5 s. *Tested:* 2 FX unit tests (burst size, flies back, falls, disappears, pool cap, never below floor; ring + flash returns to base). *Browser (dev), from 14.8 m:* wide open → 22 allowed, 11 breaches, field green, pendant traffic → secure → threat; recommended → 13 denied, up to 110 shards in flight, field flashes red with a visible burst, pendant secure; screenshots of both (readable at 15 m); 0 warnings. *Fixed during testing:* allowed flash read as pale yellow (linear red→green blend) and rings sat half under the floor → crossfade + rings at mid-gate height, larger shards; a `Color.addScaledVector` call (a Vector3 method) threw — caught by the unit tests, fixed. 260 tests.
- **8.4 ✅ Traffic types and attack patterns** — `simulation/firewall/attackPatterns.js` (pure, seeded): ambient legitimate HTTPS (0.9/s) + admin SSH (0.12/s) + an attack burst every 5–9 s — **port scan** (one source sweeping 22/80/443/3306), **SSH brute force** (6 rapid attempts on 22), **direct database probes** (3306 from the internet); `wave()` = one of everything over ~3 s (Send test wave / F in the console). Types in `content/firewall.js` (protocol, ports, source, malicious, color) and `PACKET_LOOK` (attacks drawn 25 % larger); network-view legend + gate/app labels ("legit 100 % · blocked 100 %", app "safe" / "under attack"). *Tested:* 3 scheduler tests (ambient rates and burst cadence, scan sweeps 4 ports in < 1 s, a wave has every type and ends < 3.5 s). *Browser (dev), 45 s ambient with recommended rules:* https 35 allowed / 0 denied, ssh 4 / 0, scan 0 / 8–12, brute 0 / 6–18, dbprobe 0 / 3–6 (default deny); one explanation sentence per type verified; legend 11 rows; packets of 4 types seen on the gate cable; 0 warnings. *Fixed during testing:* brute force (red) looked like the red 'blocked' burst and the test request (orange) like a port scan → brute force crimson-pink, probe gold, scan deeper orange (still the design's color families); the legend (now 11 rows) overlapped the first-steps box → moved bottom right. 260 tests.
- **8.5 ✅ Sandbox integration in Free Roam + Phase 8 review** — the gate starts wide open (something to fix) with a **one-time hint** within 22 m ("This firewall lets anyone in on any port… Press S (or E at the gate)…", Progress flag); rules persist; network-view labels for the edge router, gate (legit % · blocked %) and protected app (safe / under attack); firewall controller runs in MENU too (ambient attacks behind the menu; pendant/hints only while playing); pause freezes scheduler, gate FX and judging. *Browser (dev):* hint at 19.6 m once, not repeated, not after reload; 60.5 FPS / 107 calls / 245 packets at the gate during a wave; paused 1 s = frozen; **3 × (menu → play → console → wave → gate → pause → menu)** after a warm-up: 121 objects / 74 geometries / 19 textures / 36 programs / 255 UI nodes / 21 listeners before and after. **Review — full regression on the production build (0 console warnings/errors in every run):** Phase 3–4 suite, tour with firewall traffic live: hub 60.5 FPS / 122 calls / 71.5k tris, compute 60 / 108, security 60 / 107, identity 60 / 111, edge 60 / 124; 1080p 60 FPS / 122 calls / 71k tris / 22.9 MB; Phase 5 (pause freeze, counts identical, guide 17 controls with 2 'coming soon'), Phase 6, Phase 7 (300 packets +1 call, web2 rerouted in 511 ms, probes, first steps, leak cycles 121/74/19/37/192/21 identical), Phase 8 (console keyboard + mouse + persistence, gate 120 shards from 15 m, types and explanations, sandbox). Docs: ARCHITECTURE §5.6 rewritten + modules + events + pendant table + persistence + concept map +3; GAME_DESIGN firewall sandbox; K56–K60. 260 tests.

### Phase 9 — IAM simulation
*(updated after every subtask)*
- **9.1 ✅ `simulation/iam/IAMEngine.js`** — pure: `wildcardMatch` (trailing * only), `validatePolicy`, `evaluate(principal, action, resource, policies)` → explicit deny wins, else an allow, else implicit deny, with the deciding policy/statement named; `effectivePermissions`; `IAMEngine` (validated policies, attach/detach/setAttachments, logged `check`). Content `content/iam.js`: 4 identities (Developer, Auditor, Intern, Backup Service) with their real **jobs**, 3 vault doors (Storage, Database, Log Archive), 7 policies (StorageRead/Write, DbRead, DbAdmin, LogsRead, FullAccess, NoDatabase = explicit deny), sandbox start (over-privileged: Developer + Intern have FullAccess), least-privilege preset, `explainDecision`, `overPrivileged`; simplifications stated (trailing wildcards only, no conditions/groups/sessions). *Tested:* **11 unit tests** (implicit deny with no policy; allow names policy + statement; action AND resource must match; storage:* vs db:*; * matches all; no prefix match without *; explicit deny beats FullAccess in either attach order and only for its scope; policies merge; allow+deny in one policy; unknown policy ids ignored; validation incl. leading-* rejected; engine attach/detach/setAttachments/onChange/log; effective-permission grid).
- **9.2 ✅ IAM Console panel (Identity & access tab)** — the Security Console now has real tabs (Firewall / Identity & access; Enter or click; footer action and F follow the active tab: test wave vs access test). `ui/panels/IamTab.js` + `styles/iam.css`: identities list with live badges ("a job is blocked" / "over-privileged" / "least privilege ✓"), selected identity's job needs (✓/✗ live), attached policies as chips (✕ detach; FullAccess amber, deny policies red), attach dropdown with one-line summaries, **effective-permissions grid** (5 actions × 3 doors: ✓ allow, ⛔ explicit deny, · not allowed, tooltips name the policy), access test row (who / action / door → Run test / F), presets (Least privilege, Reset), explained decision log, simplifications note. Attachments persist (`sandbox.iamAttachments`). *Browser (dev):* sandbox start shows Developer + Intern over-privileged; keyboard: Enter on the tab, on Intern, on ✕ FullAccess → "a job is blocked" + grid all ·; attach StorageRead → "least privilege ✓"; Developer + NoDatabase → ⛔ on db:Read/db:Write only and "a job is blocked" (explicit deny beats FullAccess); Least privilege preset → all ✓, and direct engine checks agree (developer 0110, auditor 0001, intern 1000, backup 1010); F on the tab queues exactly the selected test; Firewall tab intact; **attachments survive reload**; 0 warnings. *Fixed during testing:* focus fell to the page after detaching (the ✕ disappears) → falls back to the attach dropdown; the access test was below the fold at 1366×768 while the footer button used it → moved to the top of the tab. 274 tests.
- **9.3 ✅ Team avatars (NPCs)** — `simulation/iam/accessRoutine.js` (pure): each identity idles at its own spot, walks a two-waypoint path (clear of the terminals) to the door its next job needs, **tries it there** (`onAttempt` → IAM), waits 1.4 s, walks home; access tests (F / Run test) jump the queue. `visuals/NpcCrowd.js`: low-poly figures in role colors with a glowing ID badge, and the Backup Service as a hovering drone (it's a program); **every part is ONE InstancedMesh for the whole team** (6 meshes), limbs swing via root × local matrices per instance. *Deviation (decision log):* TASKS said "reusing CharacterModel (recolored)"; four sculpted player models would cost ~150 extra draw calls with shadows and clone the player's signature look. *Tested:* 3 routine tests (jobs in order, attempt happens at the door, back home; access test jumps the queue; constant 1.6 m/s and faces where it walks) + 1 rig test (6 meshes, legs opposite while walking / together standing, drone has no limbs and hovers, dispose empties the scene) → 275. *Browser (dev):* identity zone 60.5 FPS, **126 draw calls with the team vs 116 hidden (+10: 6 meshes + 4 shadow casters)**, 67.5k tris; positions over 24 s show idle → to door → trying → back cycles; 4 attempts at the right doors; close-up screenshot (cyan Developer walking, gold Auditor); the one-time IAM hint fired near the vault; 0 warnings.
- **9.4 ✅ `visuals/VaultDoorFX.js` + pendant** — each vault door's disc is now its own movable leaf (one vertex-colored mesh per door, grouped with its ring and spokes; own ring/spoke materials) recorded in `anchors.doors`. **Granted:** ring turns green, the door unlocks (quarter turn) and slides aside revealing a **glowing green doorway**, holds 2.2 s, closes (smoothstep-eased, procedural). **Denied:** ring red, damped shake (A·e^(−kt)·sin ωt), a large **red padlock** pops up above the door. Colors use the weighted crossfade (no pink/white wash) and hold while the door is open / locked. `IAMController`: every attempt decided by `IAMEngine` at the door, `iam:accessGranted` / `iam:accessDenied` with the explanation, pendant **secure / threat** within 22 m of the vault or with the console open, **name tags** (`ui/NameTags.js`: role + last result "✓ logs:Read" / "✗ db:Read" for 3 s). *Tested:* 2 door FX unit tests (granted: slides ≥ 1.4 m, doorway visible, ring green, other door untouched, closes again; denied: lock visible and large, ring red, shake settles, cleanup) → 277. *Browser (dev):* **AC: 8 attempts (5 granted, 3 denied), 0 mismatches between the event, an independent `IAMEngine.evaluate` with the live attachments, and the door effect**; explanations cover allow / explicit deny ("DENIED by NoDatabase (an explicit deny always wins)") / implicit deny; pendant threat + secure near the vault; screenshots of a granted and a denied door from ~13 m; 0 warnings. *Fixed during testing:* the padlock was small and the ring flash washed out to pink/white; the open door only revealed a dark frame → glowing doorway, larger padlock, crossfade; the ring faded back to purple while still open (caught by the new unit test) → color held while open.
- **9.5 ✅ Sandbox integration in Free Roam + Phase 9 review** — the team works in the menu too (living); one-time least-privilege hint within 14 m of the vault when anyone is over-privileged (Progress flag); attachments persist; pause freezes routine, doors and tags; pendant gated to the vault area / open console. *Browser (dev):* hint at 10 m once, not repeated, not after reload; **60.5 FPS / 125 draw calls / 66.6k tris at the vault with the team, tags and doors**; paused 1 s = frozen; **leak check over 6 cycles** (menu → play → Identity tab attach/detach/test → vault → pause → menu): 139 objects / 83 geometries / 19 textures / 42 programs / 21 listeners constant; UI nodes 361 → 367 then **constant through cycle 6** = the IAM log (3 → 5) and firewall feed (1 → 5) filling to their 5-entry caps (bounded, not a leak). **Review — full Phase 3–9 regression on the production build, 0 console warnings/errors in every run:** Phase 3–4 suite + tour with traffic, firewall and team live: hub 60 FPS / **136** calls / 72.7k tris, compute 60 / 118, security 60 / 117, identity 59.9 / 126, edge 60 / **138** (≤ 150; little headroom left, noted for Phase 11); 1080p 60 FPS / 134 calls / 72.6k tris / 26.6 MB; Phase 5 (pause freeze, 3 cycles identical 139/80/19), Phase 6, Phase 7 (300 packets, web2 rerouted in 636 ms, probes, first steps, leak cycles identical), Phase 8 (console, gate 117 shards, types, sandbox), Phase 9 (Identity tab + reload, team routine + cost, sandbox); **AC 9.4 re-verified on the dev server: 8 attempts, 0 mismatches** (the production run of that script can't import `/src` modules — a test-script limitation, like tdisp). Docs: ARCHITECTURE §5.7 rewritten + modules + events + pendant + persistence + concept map +3; GAME_DESIGN identity sandbox; K61–K65 classified. 277 tests.

### Phase 11A — UI/UX audit and design system
- **Pre-flight:** Phase 9 verified (full Phase 3–9 production regression, AC 9.4 0 mismatches) and committed
  (`d826f33`, fast-forwarded into `main`); branch `phase-11a/ux-audit`. Phase 10 stays deferred (not started).
  No earlier "Phase 11 master redesign plan" existed in the repository or session; the master plan below is
  built from the user's roadmap revision (2026-12-02) and the Phase 11A brief.
- **11A.1 ✅ `UI_UX_AUDIT.md`** — heuristic evaluation (Nielsen H1–H10, severity 0–4), cognitive walkthrough of
  a first-time player's first 5 minutes, HCI principles (Fitts, Hick, Gestalt, progressive disclosure,
  recognition over recall, Lynch wayfinding). **Measured:** 23 distinct font sizes (10.6–21.6 px); contrast
  failures in the controls strip (3.4 : 1) and IAM "not allowed" cells (2.2 : 1); up to 10 HUD regions at once;
  11 legend colors; draw calls 136/138 at hub/edge (≈ 12 headroom); smallest target 21.6 px; zoom mouse-only.
  **37 findings + 1 planning constraint: 11 major (sev 3), 20 minor, 6 cosmetic, 0 catastrophic**; K61–K65 classified (1, 0, 1, 0, deferred).
- **11A.2 ✅ `DESIGN_SYSTEM.md`** — principles; color tokens (text 14.9–15.9 : 1, muted 8.0–8.6 : 1, every status
  color ≥ 5.8 : 1, measured); semantic statuses as color + shape + word, with an Okabe–Ito color-vision-safe
  palette (1.7× more separable under simulated deuteranopia); 7-step type scale; 4-pt spacing; radii,
  elevation, motion, layers; HUD safe zones; 14 component specs; in-world wayfinding (landmark, districts,
  paths, nodes, edges); camera comfort; accessibility targets; constraints (UMass Boston-*inspired* only: no
  names, seals, logos; draw-call budget).
- **11A.3 ✅ `src/ui/styles/tokens.css`** — all tokens as `--fy-*` custom properties (+ `data-color-vision="safe"`
  palette, reduced-motion durations), imported first; no visual change. *Tested:* 277 tests, build, load smoke
  test 0 warnings.
- **11A.4 ✅ Master plan 11B–11G** in TASKS.md with acceptance criteria; decisions needing approval are marked
  (new keys Z/X zoom, T/G tilt, V overview, N full map; reference photos and the cloud core's fate for 11E).

### Phase 11B — Professional interface redesign
*(updated after every subtask)*
- **11B.1 ✅ Design tokens applied** — every stylesheet (base, hud, panels, network, security, iam) now uses the 7-step type scale (73 size declarations migrated by rule: small uppercase labels → 12 px caption, < 15 px → 14 px, ≈ 16 px → 16, ≈ 18–22 → 20, ≈ 25 → 25) and token fonts; legacy variables (`--text`, `--text-dim`, `--accent`, `--panel-*`, `--sans/--mono`) bridged onto `--fy-*` in one place, so dim text went from #7d8ba1 to #a3b1c6; the two audit contrast failures fixed (controls strip at full opacity; IAM 'not allowed' cells use `--fy-text-subtle`); HUD key caps on the scale. *Measured in the browser* (new `t11measure` script: 7 screen states — menu, HUD with card + network view, Firewall tab, Identity tab, terminal, settings, controls guide — 407 text nodes, computed sizes, contrast against the composited real background): **before → after: distinct font sizes 21 → 5 (12, 14, 16, 20 + logo); smallest HUD text 9.7 px → 12 px (the 14 remaining sub-14 px HUD texts are all uppercase captions); text below 4.5 : 1: 57 → 0** (disabled controls and the gradient logo excluded, as WCAG allows); console layout verified at the larger sizes (screenshot). 277 tests, build OK.
- **11B.2 ✅ Shared components** — `ui/components.js` + `styles/components.css`: **KeyCap** (the only key-hint style; HUD prompts, first steps, controls strip, controls guide, button hints), **Button** (primary/secondary/ghost/danger, 40 / 32 px) and **IconButton** (32 × 32), **StatusBadge** (shape + word + color; one vocabulary `STATUS_OF` mapping serving/idle/offline/failed, allowed/denied, granted/… onto success/warning/danger/neutral/info), **Chip** (✕ target 24 × 24), **caption**. **Notifications v2:** severity icon + short title + one line (all 11 messages rewritten ≤ 80 characters), max 2 visible (info/success make room before warnings), lifetimes by severity, `role=alert` for problems; **routine** confirmations (your own power switches) skip the pop-up and go to the new **Activity log** (pause menu, badges + time ago). Adopted in: Panel footers (hints like "S / Esc" → key caps), Security Console buttons/icon buttons, Identity tab (identity badges, job badges, policy chips with tones, buttons), resource card status, terminal discovery status. Obsolete per-screen styles removed. *Browser (dev):* 2 notifications max with icon/title/line; routine power-off not popped up but logged; screenshots of HUD, terminal, both console tabs, activity log; 0 warnings. 277 tests.
- **11B.3 ✅ HUD redesign** — **ActionBar** (bottom center, replaces the prompt bar): the target's **name** + its verbs as KeyCap + verb (always = `Interactable.prompts()`), a **near-miss hint** when something is close but not targetable (`targeting.nearMiss`: "Turn toward the …", "Stand in front of the info terminal's screen", "Get closer to the …"), and 2.5 s **confirmations** of routine actions (✓ Done · Load Balancer powered off) instead of pop-ups. **Help strip** (bottom right, 2 rows): move/sprint/jump/camera/reset + the global verbs A network view, S security, F test request, Esc menu (only implemented keys); **toggle state** shown (A lights up while the network view is on). **Default HUD = 5 areas** (guide TL, counter TR, notifications BL, action bar BC, help strip BR); info card (D) and legend (A) on demand; **guide collapses to one line** ("First steps · 1/6") while the network view is open (progressive disclosure). **Legend** grouped into Web traffic / Firewall traffic (≤ 6 rows each, shape + color + words: ◆ normal, ▲ attack, ✕ blocked). **World labels never overlap** each other or HUD panels: `ui/labelLayout.js` (pure, greedy by distance: stack up to 2×, else hide; HUD panels as obstacles), used by the network view and the team name tags (K63); labels no smaller than 85 % (~12 px). *Tested:* 4 new unit tests (stacking/hiding, untouched anchors, near-miss reasons, obstacles) → 281. *Browser (dev), everything on at once (guide, counter, info card, legend, 2 notifications, action bar, strip) at **1280×720, 1366×768, 1920×1080: 0 HUD overlaps, 0 labels under panels, 0 label overlaps, action bar = prompts()**; near-miss hints and the power-off confirmation verified; 0 warnings. *Fixed during testing:* legend × info card / action bar and action bar × strip on short screens (legend moved left under a compact guide; action bar raised); world labels covering the info card (obstacles); a `{ ...DOMRect }` copy that would have produced empty obstacles (DOMRect fields are prototype getters).
- **11B.4 ✅ Beginner-friendly consoles + progressive disclosure** — **Firewall tab:** "Start from:" presets first; **beginner view** by default shows Action · Port · Source + a **plain sentence per rule** (`ruleSentence`: "Block all traffic from the known-bad range.", "Allow HTTPS (port 443) over TCP from the public internet."); an **Advanced** toggle (`aria-pressed`) reveals the protocol and per-rule hit counts; scores carry Good / Needs work badges; the risk alert and every decision in the feed carry a badge (✓ Correct / ✕ Problem). **Identity tab:** access test on top, presets in their own "Start from:" row (same pattern), jobs and attach/detach first, the effective-permissions grid under **Details** (`aria-expanded`). **Tabs** follow the ARIA tabs pattern (roles, `aria-controls`, roving tabindex, ←/→). **Vault badge readers are interactables** ("Storage Vault badge reader · [E] Check access [W] Inspect"): E opens the console on the Identity tab with the access test preset to that door, the identity whose job needs it, and its action. *Tested:* +1 unit test (rule sentences) → 282. *Browser (dev):* beginner view 0 protocol selects / 0 hit counters + 2 sentences; Advanced 2 protocol selects + 3 counters (aria-pressed true); feed "✓ Correct" badges; → on the tabs selects Identity (focus stays on the tab), ← back; details toggle; badge reader at the Storage Vault → Identity tab, door vault0, Developer, storage:Write; **keyboard + mouse walkthroughs (t8console, t9console) pass** — t8console updated only for the intended changes (tabs now come first in focus order; buttons use the shared component class); 0 warnings.
- ✅ **11B.5 Feedback, accessibility and review** — consistent success/warning/error feedback (StatusBadge + Notification v2 + Activity log), focus order and ARIA tabs checked; t11measure: 5 font sizes, smallest HUD text 12 px, 0 text below 4.5:1, 0 HUD overlaps at 1280/1366/1920, 0 label overlaps; full Phase 3–9 + 11B production regression passes with 0 console warnings (scripts updated only for intended UI changes); draw calls unchanged (hub 135); 60 FPS; 282 unit tests pass. Docs updated (ARCHITECTURE, DESIGN_SYSTEM, UI_UX_AUDIT §7). **Phase 11B complete, not committed — awaiting approval.**

### Phase 11C — Navigation, signage and wayfinding
*(updated after every subtask)*
- ✅ **11C.1 Environmental signage** — `content/signage.js` (24 signs, 48 faces: hub directory + future UMass Boston Plaza kiosks, 4 eye-level exit signs (front: zone + arrow; back: mini-directory), 3 district gantries + gateway arch, nameplates for load balancer, web servers 1–4 + aisle sign, public/private subnet, database area + 2 silos, object storage, firewall, protected app, IAM terminal, 3 vault doors), `world/props/signMounts.js` (kiosk/pylon/gantry/posts, batched, with colliders; blank hub pylons removed), `visuals/SignRenderer.js` (2048² canvas atlas, system fonts, pictograms from the new `ui/icons.js`, arrows computed from facing → 45°/90° snap, titles/descriptions wrap before shrinking), zone names now Central Hub / Compute Zone / Security Zone / Identity Zone / Internet Gateway. **Tests:** 290 unit (new `tests/navigation.test.js` checks every route against the new sign colliders); browser (dev, 1366×768): signs = **+1 draw call** (137 vs 135 with the sign mesh hidden; static meshes still 8), 60 FPS, 0 console warnings; every one of the 42 single-title faces ≥ 13.1 px tall at 15 m (768-px viewport), the 6 directory faces are close-reading panels (rows 9.2 px at 15 m, 17.1 px at 8 m); screenshots of every zone checked for overlap/clipping (fixed: header overlap, cut titles, centre posts through text, blank plate backs, gate light washing out the firewall sign). **Known:** the IAM Terminal plate partly covers the centre vault door from directly behind the terminal. **Next:** 11C.2.
- ✅ **11C.2 Function indicators + interaction discoverability** — `Interactable.purpose` (one-line function from `content/wayfinding.js` FUNCTIONS) + `status`/`setStatus()`; every interactable has one (terminals, gateway, load balancer, web servers 1–4, database, storage, firewall gate, 3 badge readers). ActionBar (`HUD.showPrompt(id, entries, { title, purpose, status, available })`) shows name + live StatusBadge (Online / Idle / Off / Failed, updated on every infrastructure change, so servers behind a switched-off load balancer show Idle) + function line + keys. Near-miss now previews the object in the SAME action bar: name, function, keys dimmed (muted color + dashed border, not opacity, so contrast holds) and the reason in plain words ('Turn toward it to use it', 'Stand in front of its screen to use it', 'Step closer to use it'); DOM rewritten only when target/reason/revision changes. **Tests:** 290 unit; new browser script t11cbar (8 positions + live badge after E power off/on: all as expected, one action bar, 0 warnings); t11measure on the production build: smallest text 12 px, 0 below 4.5:1; t11hud: 0 overlaps at 1280/1366/1920, action bar = prompts(). Regression scripts t11hud/t11consoles now read `.hud-actionbar__name` (intended markup change). **Next:** 11C.3.
- ✅ **11C.3 Location awareness** — new `navigation/NavigationSystem.js` (district check 4×/s with `zoneAt` + 1.5 m hysteresis → `nav:zone` { zone, from, initial }; re-announced when play starts from the menu, not after pause) and `ui/LocationHud.js`: zone banner (top centre, pictogram + name + purpose, 2.6 s, fades, then leaves the layout; reduced motion: no slide) and a 'You are here: <zone>' row. The HUD's top-right area is now one status column (`.hud-status`): status card (location + route row for 11C.5 + discovery counter) with the resource card stacked under it (no more fixed offsets) → still 5 default areas. Banner and status card are obstacles for world labels. Shared `.fy-icon` style for the SVG pictograms. **Tests:** 290 unit; t11cloc: banner/location on entry, one event per real crossing at the compute border (wobbling inside the pad changes nothing), pause → resume does not re-announce, resource card below the status card (no overlap); t11hud (banner + status card added to the regions; intended change): 0 overlaps and 0 labels under panels at 1280/1366/1920 (first run found the banner touching the legend at 1280 → banner capped at 17.5 rem, and labels under it → banner added to the label obstacles); t11measure: smallest 12 px; first run reported 2 texts below 4.5:1 — both the banner captured mid-fade-out (opacity ≈ 0.05); the script now skips a fading banner exactly as it already skipped fading notifications, re-run → 0 below 4.5:1 (at full opacity the banner name is 15.1:1, its purpose line 8.1:1); 0 console warnings. **Next:** 11C.4.
- ✅ **11C.4 Navigation core** — `NavigationSystem` now routes: NavGraph built from the live colliders, 13 destinations (`content/wayfinding.js`), `setDestination(id)` / `clearDestination()`, route recomputed every 0.4 s from the player's position (`nav:route` { id, name, zone, icon, target, points, distance, source }), arrival inside the destination radius → `nav:arrived` + routine 'Arrived: …' confirmation in the action bar. Objective guidance (Full only): FreeRoamMode now emits `freeRoam:step` with the next unfinished first step → read = nearest UNREAD terminal (stand point 1.3 m in front of its screen), inspect/info = nearest machine, reroute = web servers, network view / test request = no place (they work anywhere). The player's own choice is never overridden; 'Stop guidance' suppresses the step's suggestion until the next step. New `ui/panels/NavigatePanel.js` ('Where to?': Back to Central Hub first, Stop guidance, 12 destinations in zone columns with pictogram + name + function; current one marked; keyboard ↑/↓/Enter) opened from the pause menu (new 'Navigate' button) and with E at either face of the hub directory (new 'directory' interactables: 'Choose destination'). `GameFlow.returnToPlay()` resumes after a choice. **Tests:** 296 unit (new `tests/NavigationSystem.test.js`, 6 tests: all 13 destinations reachable from spawn on clear legs, route/arrival events, objective guidance + unread-terminal choice, player choice not overridden + Stop, assistance Off/Minimal rules, one zone event per crossing); browser t11cnav: objective guidance at start (nearest terminal 9 m), pause → Navigate → keyboard to Load Balancer → play resumes with a 5-point 33 m route, E at the directory opens the panel, Back to Central Hub, Stop guidance clears everything; whole panel fits 1366×768 (3 zone columns); 0 console warnings. **Next:** 11C.5.
- ✅ **11C.5 Guidance visuals** — new `visuals/NavigationVisuals.js`: route chevrons (InstancedMesh, ≤ 24 flat '^' arrows every 1.6 m along the route from 1.4 m ahead of the player to 26 m, faded in/out, scrolling 1.1 m/s toward the goal; static under prefers-reduced-motion; shape = direction, color = destination zone, additive light decals), permanent dimmer path chevrons on the four hub paths (environment, all levels), destination beacon (open cylinder, gradient/pulse shader, fades out within 4–11 m, widens and fades on arrival). New `ui/WaypointMarker.js`: pictogram + name + walking distance over the destination; off-screen it sticks to the screen edge with a rotated arrow (behind you: on the side to turn toward, never bottom-centre where the action bar is); prepended so HUD panels paint over it; DOM writes only on ≥ 0.5 px moves / whole-meter changes. Status card 'Going to' row shows the same walking distance (route length, not straight line). Contextual hint toast when guidance starts (Full): 'Heading to the …' / 'Next step: …' + 'Follow the arrows… Esc → Navigate to change.' **Tests:** 296 unit; t11cguide: spawn → database (off-screen edge marker 68 m, 15 chevrons, beacon), compute entrance (marker on target 30 m), aisle 13 m, facing away (side-pinned arrow), arrival ('✓ Done · Arrived: Database Area' in the action bar, chevrons/marker cleared, beacon pulse), marker DOM writes: 0/s standing still, 2 per 20 moved frames; tdc (packets hidden, same view): signs +1, path chevrons +1, route chevrons + beacon +2 → **+3 for 11C.5, +4 for all of 11C while guiding**, 120 calls in the compute zone; trm: reduced motion → chevrons static, banner transition 0 s, beacon shimmer off; 60 FPS; 0 console warnings. **Next:** 11C.6.
- ✅ **11C.6 Assistance levels** — `SETTINGS_SCHEMA.navAssist` (enum full / minimal / off, default **full**, validated, persisted in fouye:v1 with the other settings) + `NAV_ASSIST` descriptions; Settings panel: new 'Navigation help' list whose value line says what the level shows (generic `select()` helper now builds both lists; graphics quality stays the first select). `NavigationSystem.getAssist` reads the setting and reacts to `settings:changed`: Full = route chevrons + beacon + marker with walking distance + objective guidance + contextual hint toasts; Minimal = marker + beacon, no distance, no automatic guidance (chosen destinations still work); Off = guidance cleared, destinations refused, Navigate panel explains and offers 'Open Settings' — signage, path chevrons, zone banner and 'You are here' stay at every level. **Tests:** 297 unit (new Settings test: default, the three levels, invalid → full, persisted); browser t11cassist through the real UI (pause → Settings → list): new player = Full with objective guidance (nearest terminal 20 m, 12 chevrons); Full + Web Servers (14 chevrons, beacon, '24 m'); Minimal (0 chevrons, beacon, marker/status without meters); Off (nothing, Navigate panel message); reload keeps Off (stored 'off'); back to Full resumes the next-step guidance; 0 console warnings. **Next:** 11C.7 (acceptance walkthrough, legibility/overlap, performance vs 11B, full regression, docs).
- ✅ **11C.7 Acceptance + performance + regression** — new-player walkthrough with real key input (t11cwalk: ↑ + Shift held, camera turned toward the next chevron, E/W/Esc/↑↓/Enter in menus): 1 location (banner + You are here) → 2 receives a checklist destination, recognizes the directory and its key, chooses Database Area by keyboard → 3–4 follows the arrows around the load balancer, rack rows and fence (9 s) → 5–7 Database targeted on arrival, function + keys shown → 8 W inspect opens → 9 Navigate → Back to Central Hub → arrives: **10/10 PASS**; (10) assistance change covered by t11cassist. t11call: following the arrows from spawn to all 13 destinations and on to each next one = **26/26 arrived**, none stuck. **Found and fixed during acceptance:** (a) arriving did not always mean 'usable' → object destinations tightened (unit test: every arrival point is within interaction reach); (b) overhead sign panels let the camera look through them from behind (private-subnet gate) → overhead panels and eye-level pylon panels are now solid (camera stops in front), head-height plates on machines stay non-solid; (c) `SignRenderer.js` was 319 lines → layout/packing/geometry split into pure `visuals/signLayout.js`; identical faces now share atlas space and the atlas shrinks in 3 % steps (scale 0.656 → 0.760, titles ≈ 44 px in the texture). **Tests:** 302 unit (new `tests/signage.test.js`: every requested sign present with name + function, reader-relative arrows, planned title size, atlas fit without overlap, no overlapping signs). **Final production regression (39 scripts, Phase 3–11B + 8 new 11C scripts): all pass, 0 console warnings.** Perf tour vs 11B: hub 135→140, compute 118→121, security 117→121, identity 126→130, edge 138→139 draw calls (≤ 150), 60 FPS everywhere; 11C costs +4 calls while guiding (signs 1, path chevrons 1, route chevrons 1, beacon 1), +2 otherwise; heap 20 MB; marker DOM writes 0/s standing still; t11measure 12 px / 0 below 4.5:1; t11hud 0 overlaps / 0 labels under panels at 3 sizes with the banner shown; door decisions 0 mismatches. Docs: GAME_DESIGN §10 + §10.1, DESIGN_SYSTEM §5 (as built), UI_UX_AUDIT §8, ARCHITECTURE §4.3 events, §5.8b, concept map. **Phase 11C complete — approved and committed `3f70ec1` (2026-12-03), pushed.**

### Phase 11D — Professional camera, movement and player comfort
*(updated after every subtask)*
- ✅ **11D.1 Camera zoom** — new bindings zoomIn Z / zoomOut X / tiltUp T / tiltDown G / overview V / campusMap N (reserved, guide shows 'coming soon'); controls guide entries. `ThirdPersonCamera`: Z/X held + wheel = exponential zoom (×e^(1.1·t) for keys; one wheel notch ≈ 14 %), limits 2.2–16 m (was 2.5–9), per-mode `limits`, edge-triggered `onLimit`, `setView()` / `pitchGoal` / `defaultView` for presets and overview, `collisionEnabled`; collision **lift** (audit C3): when an obstacle would pull the camera to < 60 % of the wanted distance it eases up to the lowest of +0.2/+0.35/+0.55 rad that clears it. Placement/collision moved to new `player/cameraPlacement.js` (rig file 331 → 266 lines). Settings: 'Camera distance (C returns here)' 2.2–16 m (default 5.5), live preview, play starts at it. **Tests:** 308 unit (+6: continuous exponential Z/X + limits, once-per-press limit report, T/G eased + clamped, setView/manual takeover/C to chosen view, lift over a low wall, enclosed-courtyard sweep of every distance × 5 angles never inside a box); browser t11dzoom: Z 5.5→3.1 m in 0.5 s, stops at 2.2, X to 16 (reached smoothly), wheel 3 notches 16→10.2 m, **150 camera positions in 5 tight real spots (rack aisle, vault doors, firewall gate, private subnet, hub core) × 6 distances × 5 angles: 0 inside a building**, closest camera-to-head 1.23 m; tdist: slider → 9 m live, persists across reload, C returns to 9 m after Z; 60 FPS, 138 calls, 0 console warnings. **Next:** 11D.2.
- ✅ **11D.2 Rotation and tilt** — T/G held tilt (T = look up / camera lower, G = look down) with an eased rate like Q/R, scaled by the 'Keyboard camera speed (Q / R, T / G)' setting, clamped −30°…60° (normal view); manual pitch (tilt or mouse) cancels a view transition; C eases back behind the player at the chosen view (`defaultView`); mouse look + sensitivity/invert unchanged (optional). **Tests:** unit (11D.1 set: eased + clamped tilt, C to the chosen view); browser t11dtilt with real keys: T 0.32→−0.07 rad in 0.4 s and stops at −0.52, G to 1.05, Q +1.04 rad in 0.5 s, R −2.0 rad in 1 s, C → yaw 0 / pitch 0.32 / 5.5 m, camera speed 4.2 tilts 1.9× faster, jitter: standing still 0 mm / 0°, sprinting max per-frame step change 1.4 mm and 0° view turn (steady follow); 0 console warnings. **Next:** 11D.3.
- ✅ **11D.3 Presets + overview** — new `player/CameraModes.js` (runs just before the rig): presets Close (3.2 m, 11°) / Standard (5.5 m, 18°) / Wide (10 m, 26°) from Settings → **Camera view** (sets the distance too; the slider fine-tunes it; C returns there); **V Overview**: saves the view, switches to its own limits (20–60 m, 43°–77°), eases to 44 m / 64°, turns camera collision off (above every building), keeps the yaw (↑ stays 'up the screen'); leaves on V (previous distance + angle eased back), C (then the usual reset), W inspect (framing wins, pre-overview distance after the card) and quitting to the menu; emits `camera:mode`. New `ui/CameraHud.js`: overview indicator (top centre: 'Overview · V return to your view · Z X zoom · T G tilt', zone banner moves below it) + district labels anchored at the part of each district nearest the player (centre once inside) + a 'You' marker, laid out without overlaps, kept off HUD panels and hidden when pushed off-screen; DOM writes only on ≥ 0.5 px moves. Settings panel grouped: Camera / Mouse (optional) / Graphics / Navigation. **Tests:** 313 unit (new `tests/CameraModes.test.js`, 5: enter/exit restore + limits + collision, zoom/tilt in overview range, C from overview, presets (also chosen during the overview), inspect + menu exits); browser t11dviews: Close / Standard / Wide applied (distance = setting, pitch = preset) with the waypoint marker within 0.1 px of its projected target; V → camera at 41 m, indicator, labels Central Hub / Compute Zone / Identity Zone / Internet Gateway / You, 0 overlaps, 0 under panels, marker error 0.3 px, chevrons drawn; ↑ in the overview moves along the view (alignment 1.000); V back → wide view restored, collision on; 30 toggles: DOM 868 → 868, draw calls 126 → 126; draw calls wide 126 / overview 131, 60 FPS; 0 console warnings. (First runs found: overview too close to show neighbouring districts → 44 m; a label hidden under the indicator → indicator added to label obstacles; labels pushed off-screen → hidden + nearest-point anchors.) **Next:** 11D.4.
- ✅ **11D.4 Movement** — measured first (Node, real PlayerController): 90 % of sprint speed in 0.23 s, stop from a sprint in 0.47 m, turn-around 0.20 s, diagonals not faster (3.2 m/s) → tuned acceleration 10→13, deceleration 12→16, turn 12→15: **0.18 s / 0.34 m / 0.17 s** (still eased; jump, coyote time, jump buffer, wall sliding unchanged). New `player/StuckWatch.js`: movement keys held 2.5 s while covering < 0.4 m → 'Stuck? Esc → Reset position…' warning (once per 25 s). Pause menu: **Return to Central Hub** (spawn point, camera behind you, leaves the overview, routine confirmation) and **Reset position** (nearest open waypoint on the walking paths, same facing, dog teleported beside you, camera snapped). **Tests:** 315 unit (new `tests/StuckWatch.test.js`, 2; PlayerController tests still pass with the new tuning); browser t11dmove: ↑ moves exactly away from the camera (alignment 1.0000) at standard, close, wide tilted −25°, 16 m and overview views; Space jump to 1.13 m and lands; pushing into the vault wall 3.3 s → 'Stuck?' hint; Esc → Reset position: open spot 4.1 m away, back in play, dog 1.7 m away; from the overview Esc → Return to Central Hub: spawn, normal camera 5.5 m, '✓ Back at the Central Hub', dog 1.7 m; t11call with the new tuning: 26/26 arrow-following walks arrived (no corner snags); 0 console warnings. **Next:** 11D.5.
- ✅ **11D.5 Camera UI/UX** — help strip now three right-aligned rows (move · camera: Q R rotate, Z X zoom, T G tilt, V overview, C reset · actions), V entry lights up in the overview; controls guide lists Z/X/T/G/V and N 'Full campus map — coming soon'; one-time camera tip ~10 s into the first session ('Camera · Z/X zoom · T/G tilt · V overview of the campus · C reset', persisted flag `tip:camera`); limit feedback (`camera:limit` from `rig.onLimit`): 'Closest view', 'Farthest view · press V for the overview', 'Lowest/Highest camera angle', overview variants, 1.6 s chip; overview indicator with the way back (11D.3); Settings panel regrouped into two columns (Camera + Navigation | Mouse + Graphics) so every setting fits without scrolling, 'Reset camera settings' in the footer (`Settings.resetKeys`, camera + mouse keys only). **Tests:** 316 unit (new resetKeys test); browser t11dui (production): strip camera row, guide entries incl. N coming soon, tip appears, X at the limit → 'Farthest view · press V for the overview' and it clears itself, V lights the strip, Reset camera settings restores view/distance/speed but keeps graphics quality; settings card fits a 681-px window (no scroll); t11hud 0 overlaps / 0 labels under panels at 1280/1366/1920 with the 3-row strip; t11measure 12 px / 0 below 4.5:1; 0 console warnings. **Found + fixed:** 11D's extra settings made the Settings card scroll (rows below the fold) → two-column groups. Regression script t5settings updated for the intended UI change (selects the quality list and 'Reset to defaults' by label) and passes. **Next:** 11D.6.
- ✅ **11D.6 Comfort + accessibility** — Settings → Camera → **Reduce camera motion** (`reduceCameraMotion`, persisted, part of 'Reset camera settings'); effective = setting OR the OS 'reduce motion' preference (`ctx.reducedMotion`): automatic camera moves (view/preset changes, overview in/out, the C swing, inspect framing) use sharpness ≥ 40 (~0.08 s) instead of gliding (rig `_sharp()`); floor chevrons stop scrolling and the beacon stops shimmering; `html[data-reduced-motion]` zeroes the UI transition tokens and the banner/notification slides. No camera shake exists anywhere (the only 'shake' is the vault door's denied animation, a world object). Keyboard-only camera complete (Q/R/Z/X/T/G/V/C), mouse optional with sensitivity/invert. **Tests:** 318 unit (+1 rig: reduced motion finishes a view change and the C swing in 0.1 s vs a glide; +1 input: Z/X/T/G/V ignored while typing and while a menu is open); browser t11dcomfort: overview after 0.15 s at 43.9 m (reduced) vs 30.5 m (normal), chevrons static, attribute cleared when off; V/Z/X/T/G/Q/R/C with the pause menu open → camera unchanged; with the Security Console open → unchanged; nothing 'stuck' after closing; V works again in play; 0 console warnings. **Next:** 11D.7.
- ✅ **11D.7 Acceptance + performance + regression** — final production regression (45 scripts: Phase 3–11C + the six new 11D scripts t11dzoom, t11dtilt, t11dviews, t11dmove, t11dui, t11dcomfort): **0 console warnings**; walkthroughs t11cwalk 10/10, t11call 26/26 (arrow-following unchanged by the movement tuning); 11D scripts 46/47 on the first pass. The one failure was the leak check's strictness (DOM 878 → 874 after notifications expired = shrink, not growth) → check corrected to 'no growth', re-run 10/10. t9doors reported **1 mismatch** (0 in all earlier runs); investigated: the access decisions themselves always matched; the mismatch came from the door *effects* — a **genuine feedback bug**, not only a flaky test: a granted retry within 1.3 s of a denial kept the red padlock and shake on a green, opening door, and a denial during an open door left it open. Fixed in `VaultDoorFX` (latest decision wins; +2 unit tests); t9doors' rule updated to the corrected behaviour (granted → open, no padlock; denied → padlock, door shut or closing) → 4/4 runs 0 mismatches; t9console / t9npc / t9sandbox re-run after the fix: pass, 0 warnings. One run of t11dviews hung in headless Chrome (no CPU use; did not reproduce, passes in 28 s). **Performance vs 11C** (perf tour, draw calls): hub 140→139, compute 121→122, security 121→121, identity 130→129, edge 139→142 (all ≤ 150), 60 FPS; overview 131 calls (wide view 126 at the same spot); 30 overview toggles: no DOM / draw-call growth. Before/after screenshots captured against an 11C build (git worktree) and saved with the 11D views in `docs/screenshots/phase-11d/` (13 images). Docs: GAME_DESIGN §4.3b/§10, DESIGN_SYSTEM §6, ARCHITECTURE §5.2b + events + concept map, UI_UX_AUDIT §9. **Tests:** 320 unit. **Phase 11D complete.**

### Phase 11E — UMass Boston campus identity and environmental redesign
*(updated after every subtask)*
- ✅ **11E.1 Design brief + layout** — read the three reference pages that still exist (Quad: 'central, green connector', 500+ trees, 30 benches / 50 tables, Upper Lawn, Gathering Grove, The Overlook, campus plaza; University Hall: four-story academic building beside the Campus Center; Harborwalk: stone-stabilized shoreline, granite blocks, paved walkway, benches, lighting, native plants, interpretive signs); the Project Beacon blog returns HTTP 410. No official palette on those pages → FOUYE's own blue, no logo or seal. Brief written to DESIGN_SYSTEM §5b: Beacon monument (tiered blue pedestal, four fins, lantern ring, the floating cloud crowning it, slow dim beam), standing UMASS BOSTON pixel letters facing the spawn, plaza (paving rings, ring benches on the diagonals, benches facing the monument, lamps), Gathering Grove lawns between the paths, corner academic buildings (brick base, glass curtain wall, light bands), south-east Harborwalk (water, granite edge, boardwalk); rules: zone axes kept clear for sightlines, colliders + nav-graph tests, ≤ +3 draw calls. **Tested:** n/a (design document). **Next:** 11E.2.
- ✅ **11E.2 Beacon monument** — new `world/props/beaconMonument.js` replaces the Phase 4 cloud core: three-tier octagonal blue pedestal with glowing trims (solid to 3.2 m), four tapered blue fins on the diagonals leaning in to a glowing lantern ring at 9.6 m, a glass core with light bands, and **the existing floating cloud + its three rings crowning the beacon at 11.9 m** (same animation); new campus-blue `glowBeacon` material (ZONE_COLORS.beacon #2f7bff — FOUYE's own blue) breathing with the other neon; anchors `nodes.cloudCore` (menu camera) and new `nodes.beacon`. New `world/props/pixelLetters.js`: 5×7 LED-pixel glyphs (U M A S B O T N), horizontal runs merged into the static batch with glowing faces → **UMASS BOSTON** standing letters (15.2 m × 1.54 m) on a blue plinth south of the monument facing the spawn. Hub kiosks moved out to x = ±7.6 so the whole word reads from the spawn; plaza kiosk now 'UMass Boston Plaza · The Beacon · campus center'. A sweeping light beam was tried and **removed** (it read as a solid blue pipe in the sky). **Tests:** 323 unit (+3 pixel letters; World walk test now follows the game's waypoint routes because the plaza is walked around; signage test title updated); browser t11emon: from the spawn the monument rises into view and both ends of UMASS BOSTON are on screen; the Beacon is visible looking back toward the hub from the Compute (223 px tall), Security (199 px), Identity (199 px) and Gateway (128 px) entrances; letters 41 px tall at 25 m on a 768-px screen; draw calls at those views 126–140; 60 FPS; 0 console warnings. **Next:** 11E.3.
- ✅ **11E.3 Plaza** — new `world/props/campusLandscape.js`: light paving disc (r 13.5) + darker inner band (r 9.6), round benches with wooden seats and rim light around the four diagonal trees, benches facing the monument on the E/W/N spokes (the south side is the UMASS BOSTON plinth), four 'Gathering Grove' lawns (raised discs, 3 trees each) in the quadrants between the paths, lamp posts on both sides of every path (+ the gateway path), new `tree()` helper (trunk collider only). All static-batched (0 extra draw calls). Diagonal ring waypoints moved from (±8.5, ±8.5) to (±9, ±9) to clear the round benches (caught by the waypoint tests). `PLAZA_ANCHOR.monumentRadius` 2.4 → 4.4. Plaza kiosk already reads 'UMass Boston Plaza' (11E.2). **Tests:** 323 unit (all waypoint/edge/route/terminal checks pass with the new colliders); browser t11eplaza: spawn 136, plaza 136, grove 138, bench 128, overview 133 draw calls, 60 FPS everywhere; t11call: 26/26 arrow-following walks through the new plaza arrived; 0 console warnings. **Next:** 11E.4.
- ✅ **11E.4 Campus architecture + waterfront** — new `world/props/campusBuildings.js`: three academic buildings in the corners (SW University Hall–like, 4 floors 22×12 m; NE Campus Center–like, 3 floors 22×17 m; NW hall, 3 floors): brick-toned ground floor, blue-glass curtain wall (metal material for sheen), floor slabs, a band of window light per floor, mullions every ~2.4 m, dark roof with parapet + plant rooms + a campus-blue light line, dark-glass entrance with a blue light frame and canopy facing the hub, trees by the door, solid colliders. **Harborwalk** (south-east): procedural water (fogged wave shader, wavy glints; the one extra mesh), granite quay with blue-lit railings, boardwalk on two sides, four benches facing the water, six lamps, the **Overlook** pier (a 0.25 m step) railed on three sides; water collider keeps players on the quay/pier. New 'Harborwalk' sign (new wave pictogram) and a 14th destination 'Harborwalk — Waterfront walk and the Overlook pier' (Navigate, Internet Gateway column). Corners only: no zone sightline blocked. Polished after the first screenshots: bright white entrances → dark glass + blue frame; pale roof in the overview → dark roof; polka-dot water glints → wavy lines. **Tests:** 323 unit (destination reachability incl. Harborwalk); browser t11ecampus: SW/NE/NW halls, Harborwalk, Overlook, overviews 121–134 draw calls, 60 FPS; pier walkable (y 0.25), water blocked by the quay (stops at z 33.65), hall solid (stops at its wall x −29.65); t11call **28/28** walks (14 destinations; Harborwalk 44 m from the spawn); t11cnav panel lists Harborwalk; 0 console warnings. **Next:** 11E.5.
- ✅ **11E.5 Acceptance + performance + regression** — production build; final regression 48 scripts (Phase 3–11D + t11emon, t11eplaza, t11ecampus): **0 console warnings**, t11call **28/28** walks, t11cwalk 10/10, t9doors 0 mismatches, HUD 0 overlaps, contrast 0 below 4.5:1, 49 sign faces (titles ≥ 13.1 px at 15 m). Perf tour (before the machine switched power modes): hub 137, compute 123, security 123, identity 130, edge 144 draw calls (≤ 150), all ~60 FPS; triangles 72.6k → 90.9k (budget 300k); heap 20 MB. **Mid-run the Mac went to battery (16 %) with Low Power Mode on: from t9npc on, every FPS reading was exactly 30, and a near-empty page also ran at 30.6 FPS → environment, not content** (draw calls unchanged). Two checks failed and were investigated: (1) t11dzoom's 'hub core' test spot (0, 3.2) now lies inside the new monument pedestal → moved to the monument edge (5, 0); its one remaining sample came from teleporting 57 m without a camera snap (the follow point glided through the monument) → the test now snaps like the game's own teleports → 150/150 clear; (2) t11dtilt's sprint-jitter check sprinted north into the new UMASS BOSTON plinth (mean 1.5 m/s) and its mm/frame metric depends on the frame rate → sprint along the open gateway path + frame-rate-independent speed metric → steady 6.20 m/s, max change 0.01 m/s, 9/9. No game code changed in this step. Screenshots: `docs/screenshots/phase-11e/` (13 views + contact sheet). Docs: GAME_DESIGN §6.1, DESIGN_SYSTEM §5b, ARCHITECTURE §5.2c + concept map, UI_UX_AUDIT §10. **Tests:** 323 unit. **Phase 11E complete — awaiting approval (not committed).**

### Phase 11F — Interactive map, onboarding and accessibility
*(updated after every subtask)*
- ✅ **11F.1 Minimap** — new `ui/map/mapModel.js` (pure: map layers from the world's colliders → buildings/props inside the platform, `DISTRICT_RECTS` (now shared with the overview labels), plaza + Beacon (`PLAZA_ANCHOR`), academic halls + Harborwalk water (`campusBuildings` data), walkable paths = the waypoint graph edges, destinations, terminal anchors; north-up `mapTransform`, `districtAt`), `ui/map/mapPainter.js` (shared canvas painter: static layers + route/flag/player arrow), `ui/Minimap.js` (top of the HUD status column, 176 px; 120 px on viewports ≤ 700 px tall): the whole campus is rasterized ONCE into an offscreen canvas; each update blits a 64 m window and draws the dashed route, destination flag and the white player arrow (facing); ≤ 15 updates/s and only when position/heading/route actually change. Settings → Show minimap (`showMinimap`, persisted). **Tests:** 326 unit (new `tests/mapModel.test.js`, 3: every terminal/destination/path/district from world data; buildings/props inside the platform, load balancer present, water not drawn as a building; north-up transform round trip + district lookup); browser t11fmini: visible top-right, arrow white at the center pointing north at the start and east after turning, **0.016 ms per update**, 0 redraws in 1 s idle / 1 after moving, hidden by the setting; t11hud (minimap added to the regions): **0 overlaps** at 1280/1366/1920 (first run: resource card over the help strip at 1280×720 minus browser chrome → 120 px minimap on short viewports); t11measure 12 px / 0 below 4.5:1; 0 console warnings (a readback warning from the test's own pixel reads was removed by reading a copy). **Next:** 11F.2.
- ✅ **11F.2 Full campus map (N)** — new `ui/panels/CampusMapPanel.js` (same model + painter as the minimap): districts with names along their edges, UMass Boston Plaza + Beacon, academic halls, Harborwalk + Overlook, buildings/props, info terminals (squares), every destination pictogram, walkable paths, the player arrow (facing) and the current route. Keyboard (map focused): arrows pan, Z/X or +/− zoom (4 levels), C centers on you (zooms in from the whole-campus view), Enter marks the crosshair point; mouse: drag, wheel, click to mark. Side panel: selection with walking distance (A* via `nav.preview`), **Guide me** (returns to play with guidance on) / **Remove waypoint**, 14 places with distances, legend (shape + words). N or Esc closes; also Esc → **Campus map** in the pause menu; controls guide lists N as available. New `snapToWalkable()` (pure) + `NavigationSystem.setCustomDestination/snap/preview`: marked spots move to the nearest walkable ground (never inside buildings, props or the water; within the platform). **Tests:** 327 unit (+1 snapping: free point unchanged, load balancer / hall / water / Beacon snapped onto walkable ground, off-platform clamped); browser t11fmap **12/12**: N opens focused on the map centered on you, arrows pan (not menu focus), Z/X zoom, C recenters, Enter in the load balancer → walkable spot + distance, a point in the water → snapped to the Overlook pier edge, Firewall from the list → 38 m route + Guide me → guidance + back to play, reopened map shows the guidance and Remove waypoint clears it, N and Esc close, click-to-mark + Guide me → custom destination; 0 console warnings. **Fixed during testing:** 'Center on me' did nothing at the whole-campus zoom; mid-water points were beyond the snap radius (now 20 m) and left a stale selection; labels covered icons/the player. **Next:** 11F.3.
- ✅ **11F.3 First-time tutorial** — new `content/tutorial.js` (16 steps: welcome, UMass Boston Plaza, walk, jump, Q/R, Z/X, T/G, V, minimap + N, follow the arrows, inspect, what a load balancer does, test request, watch it travel, answered or blocked, explore), `modes/Tutorial.js` (step machine: action steps complete when detected — 4 m walked, airborne + landed, ≥ 1 rad turned, ±1.5 m zoom, ±0.3 rad tilt, overview out and back, map open and closed, arrival at the Load Balancer (guided via the 11C navigation), resource inspected, `traffic:probe`, new `traffic:answered`/`traffic:blocked` events; info steps wait for Enter / Backspace or the buttons; 'Nice!' feedback 0.9 s; idle hint after 18 s (Settings → Tutorial hints); W/A/S/D on the walking step → 'Move with the arrow keys — W A S D are action keys'; camera swings back behind the player when the navigation step starts; saved `tutorial:done`), `ui/TutorialCard.js` (guide area: 'Tutorial · n of 16' + progress bar, objective, key caps, feedback/hint, Back/Next with Backspace/Enter caps, Skip). Starts on the first Free Roam for new players only (not after the tutorial or the first steps were completed); the first-steps list and its auto-guidance step aside while it runs (`tutorial:started`/`tutorial:ended`); pause menu 'Replay tutorial' / 'Skip tutorial' (label follows the state); new bindings `confirm` Enter + `back` Backspace (gameplay never used them; listed in the controls guide); the one-time camera tip is not shown during/after the tutorial. **Tests:** 331 unit (new `tests/Tutorial.test.js`, 4: auto-start rules, info vs action steps, full completion with feedback + saved flag, skip + wrong-key + idle hints); browser t11ftut **21/21** with real keys: new player gets it, guide steps aside, Enter, W-hint, arrows, Space, Q, Z, T, V+V, N+N, guided to the Load Balancer and arrives by following the arrows, W inspect, Enter, F, result explained ('answered in 12.6 s' — at 30 FPS on battery), finish saves + first steps return, reload doesn't restart it, Replay from the pause menu, Skip; 0 console warnings. **Next:** 11F.4.
- ✅ **11F.4 Learning assistance** — new `content/learning.js` (`LEARN`: beginner what / does / why / how / if-it-changes for the gateway, load balancer, web servers, database, storage, firewall console, badge readers, terminals and directories; `learnFor()`; `nextStepFor()` / `failureHelp()` / `breachHelp()`). Inspect card (W) now shows the five beginner sections first, the technical paragraph behind **More detail** (`aria-expanded`), and on machines **Try it: send a test request [F]** (closes the card, sends a probe through the campus = the visual demonstration). Failures now say what happened, why and what to do next: blocked test request ('Blocked at the Load Balancer — It is offline. Fix: walk to it and press E to switch it back on.'), a component failing by itself, an attack reaching the app ('…because a rule allowed it. Press S and block it, or narrow the allow rule.'). All text in `src/content/`. **Tests:** 334 unit (new `tests/learning.test.js`, 3: every interactable kind has beginner text, lines ≤ 140 chars and vendor-neutral, every failure says what to do next). New browser harness kept in the repo this time: `tests/browser/cdp.mjs` (headless Chrome over the DevTools protocol, Node's built-in WebSocket, no dependency) + `common.mjs`; **t11flearn 9/9** with real keys: walk to the Load Balancer, W → five sections in order, detail hidden, More detail reveals it, Try it → 'Test request sent' → 'Answered in …', E off → F → blocked with the fix, E on → F → answered again (recovery); 0 console warnings. Screenshots 07, 08. The earlier 11F.1–11F.3 browser scripts (t11fmini, t11fmap, t11ftut) lived in a temporary folder that was cleared; the 11F.7 acceptance script re-covers them. **Next:** 11F.5.
- ✅ **11F.5 Accessibility + comfort settings** — Settings → new **Accessibility** group: Text size 100 / 125 / 150 % (`data-text-size` on `<html>`; all UI type tokens are rem, so every interface text scales, the 3D world doesn't), **High-contrast interface** (`data-contrast`: opaque black surfaces incl. the 14 HUD surfaces that set their own translucent background, white borders, brighter secondary text, 3 px yellow focus ring), **Status colours** Standard / Colour-vision safe (`data-color-vision='safe'` → Okabe–Ito UI tokens, and new `visuals/statusColors.js`: one shared, switchable allow/deny `Color` pair now used by the firewall gate and the vault doors, so in-world green/red becomes blue/orange; status was already also shape-coded: rings vs shatter, sliding door vs padlock), **HUD panel opacity** 50–100 % (information panels only; alerts and the action bar stay solid; high contrast forces 100 %), **Show key help**. Navigation group now also shows the existing *Show minimap* and *Tutorial hints* (11F.1/11F.3 had them only in the schema). 'Reset to defaults' → **Reset all settings**. `applyAccessibility()` in GameFlow runs at boot and on every change (all persisted in `fouye:v1`). Settings is now three columns (Camera + Graphics | Navigation + Mouse | Accessibility), rows 0.3 rem padding, so it still fits a 1280×720 window at 100 % text (at 125/150 % it scrolls). Enlarged text: the first-steps box wraps at 30vw instead of running into the zone banner. **Tests:** 335 unit (+1: defaults, validation/clamping, persistence across a reload, reset). Browser **t11fa11y 25/25**: all 11 comfort/accessibility rows present, card fits at 100 %, Space toggles high contrast from the keyboard with a visible 3 px ring, 150 % → 24 px root, safe palette in CSS and in-world (56b4e9 / e69f00), key help hidden, high contrast keeps panels opaque, **reload keeps every preference** (applied before the menu), **0 HUD overlaps at 100 / 125 / 150 %**, Reset all settings restores defaults. **Found + fixed during testing:** the opacity rule out-ranked the high-contrast override (specificity); the extra rows made Settings scroll at 720 px (11D regression risk) → three columns; at 125/150 % the first-steps box overlapped the zone banner. Screenshots 09, 10. 0 console warnings. **Next:** 11F.6.
- ✅ **11F.6 Contextual help (HCI)** — new `modes/KeyHelp.js` (Free Roam, after interaction): two *different* W/A/S/D actions within 1.5 s while standing still with nothing targeted, or W twice with nothing to inspect → 'Move with the arrow keys ↑ ↓ ← →' + 'In FOUYE, W A S D are action keys: inspect, network view, security and info.' (30 s cooldown, max 3 per session); W with nothing in reach → 'Nothing to inspect here — walk up to a glowing machine or screen…' (12 s cooldown). A A (deliberate network-view toggle) and keys pressed while walking don't count; silent during the tutorial (it has its own wrong-key + idle hints). Key names from the bindings; text in `content/learning.js` (`keyHelpText`). DESIGN_SYSTEM §7 records what 11F.5 implemented, and new **§7b maps each HCI principle (Nielsen 1–10, Fitts, Hick, Gestalt, cognitive load, spatial orientation, immediate feedback, accessible interaction) to the code that implements it**. **Tests:** 339 unit (new `tests/KeyHelp.test.js`, 4). Browser coverage in the 11F.7 acceptance run. **Next:** 11F.7.
- ✅ **11F.7 Acceptance + performance + regression** — all on the **production build** (`vite preview`), 1280×720, real key events through the DevTools protocol. **t11faccept 33/33** (scripted first-time player): a new player gets the tutorial; first-steps list steps aside; Enter/Backspace move between instructions; W on the walk step → arrow-key hint and the step does not advance; walk, Space, Q, X, T, V+V, N+N each detected; guided to the Load Balancer by the 11C navigation and arrives by following the route; W inspect → function; F → result detected; tutorial saved; incorrect action (Load Balancer off) → blocked with the fix → fixed → answered; N map → Central Hub (UMass Boston Plaza + Beacon) 44 m → Guide me → walked there (`nav:arrived`); Free Roam A then S → 'Move with the arrow keys'; reload → tutorial not repeated; pause menu has Replay tutorial + Campus map. **t11fmap 13/13** (minimap visible; N focuses the map; Z/X zoom; arrows pan; C centers; load-balancer and water points snap to walkable ground incl. the Overlook pier; distance; Guide me; Remove waypoint; Esc; Show minimap off). **t11flearn 9/9**, **t11fa11y 25/25** (above). **t11freg 12/12** (earlier phases): W A S D never move, arrows move, Shift sprint 6.2 m/s, Byte follows (1.9 m), pendant reacts to `security:indicator`, S opens the Security Console with Firewall + Identity tabs, firewall test wave, Esc pauses + freezes, quit to menu and back. **Performance vs 11E:** draw calls hub 133 / compute 124 / security 124 / identity 130 / gateway 121 (≤ 150; 11E 137/123/123/130/144 at slightly different spots), triangles 86–89k (11E 90.9k) — the minimap and map add **0 draw calls**; minimap redraw **0.012 ms** CPU (≤ 0.5 ms), ≤ 15/s and only on change; bundle 672.9 → 706.0 kB (+11 kB gzip; the >500 kB chunk warning predates 11F). **FPS read 30 everywhere because the Mac was on battery (12–17 %) with Low Power Mode on: a blank page also ran at 31 FPS** (K73) → re-run on mains power. Unit **339/339**. Docs: ARCHITECTURE §4.3 events + new §5.8c + 3 concept-map rows (raster compositing, orthographic map transform, closest free point), GAME_DESIGN §4.3b keys + new §10.2, DESIGN_SYSTEM §7 + new §7b (HCI principles → code), UI_UX_AUDIT §11 (N1, C4, F1, F3, X3, A1, A3 fixed; F2 improved; A4 not done), screenshots `docs/screenshots/phase-11f/` (15 views + contact sheet, README). **Limitations stated honestly:** automated checks + heuristic review, not human usability testing (11G); the route-following script turns the camera programmatically (K70); no formal WCAG audit. **Phase 11F complete — approved 2026-12-03, committed `64aa71f`, merged to `main`, pushed.**
  - Proposed commit: `feat(onboarding): Phase 11F interactive map, tutorial, learning help and accessibility`

### Phase 11G — Usability testing, optimization and final polish
*(updated after every subtask)*
- ✅ **11G.1 User-journey audit** — new `tests/browser/t11gjourney.mjs` (29-step first-time-player journey: loading, main menu, controls, challenges, settings, credits, Free Roam + tutorial, skip, hub signs, pause, navigate, map, guided walk, server action bar, inspect, info card, network view, failure, security gate, firewall console + test wave, IAM tab, vaults, Harborwalk, return to hub, overview, resume, quit) with a screenshot + automated layout audit per step (new `layoutAudit()` in `tests/browser/common.mjs`: HUD-on-HUD overlaps, clipped text, off-screen panels). Findings G1–G12 (severity 0–4) in UI_UX_AUDIT §12: **3 major** (G1 three instruction sources on the tutorial's first frame; G2 pause menu scrolls at 720 px, Quit below the fold, 11 entries; G3 web-server inspect camera inside the racks → black view), 6 minor/cosmetic. **Fixed:** G1 (`Tutorial.due`; FreeRoamMode treats due as active; welcome toast only without the tutorial, text moved to `content/freeRoam.js`), G2 (pause menu 4 + 2×3 grid, Navigate merged into Campus map), G3 (focus on the row's east end), G4 (waypoint avoids HUD panels), G5 (first steps compact in the overview), G6 (tagged toasts replace each other; 'Press N to choose another place'), G7 (`harborwalk` location area), G8 (menu hints), G9 (minimap + tutorial card are label obstacles). **After:** same journey → **0 overlaps / 0 clipped / 0 off-screen in all 29 steps** (before: overlaps in 6 steps), screenshots `docs/screenshots/phase-11g/before/` vs `after/`. Open: G10, G11 (cosmetic). **Tests:** 340 unit (+1 `Tutorial.due`; +3 zoneAt asserts); browser t11faccept 33/33, t11freg 12/12, t11fmap 13/13, t11fa11y 25/25, t11flearn 9/9, t11gjourney 2/2; 0 console warnings. **Next:** 11G.2.
- ✅ **11G.2 HCI evaluation** — new `docs/USABILITY_EVALUATION.md`: Nielsen 1–10 and 13 laws/principles (Fitts, Hick, Jakob, Gestalt, cognitive load, recognition vs recall, progressive disclosure, affordances/signifiers, feedback, error prevention/recovery, control/freedom, spatial orientation, accessible interaction), each with the problem found, the implemented solution, the remaining limitation and the evidence; a before/after table of the measurable 11G.1 improvements (overlap steps 6 → 0, instruction sources on the first frame 3 → 1, Quit visible, inspect view, Harborwalk name); stated limits (single expert evaluator, automated checks ≠ understanding; user testing is 11G.9). **Next:** 11G.3.
- ✅ **11G.3 Visual consistency** — layout audit of the full 29-step journey at **1280×720, 1366×768 and 1920×1080: 0 HUD overlaps, 0 clipped text, 0 off-screen panels** after one fix (G13: at 1366×768 the waypoint had no free spot between the status card and an open info card → it hides for that moment; `WaypointMarker._avoidPanels` returns null). **G10 fixed** (confirmed by toggling the filter in the browser: `filter: drop-shadow` on gradient-clipped text glowed the whole box → glyph-shaped `text-shadow` on a `::before` copy, `data-text` on the logo); G11 kept on purpose (mouse + keyboard paths). Reviewed by eye on the journey screenshots: one type scale (tokens), one button family (menu-btn / fy-btn), zone colours consistent across signs, minimap, map, HUD; dark + blue look unchanged. Screenshot `after/01b-main-menu-title-glow.jpg`. **Next:** 11G.4.
- ✅ **11G.4 World + character polish** — new `tests/browser/t11gworld.mjs`: from the hub, real **arrow keys + Shift** to all 14 destinations in turn (camera yaw steered along the route, K70), sampling every ~0.2 s whether the camera is inside a camera-blocking collider, Byte's distance, catch-ups and player-stuck events, then checking "You are here" on arrival; screenshots `docs/screenshots/phase-11g/world/` (14). Findings (UI_UX_AUDIT §12): **G14 (sev 3)** wrong "You are here" after walking (Harborwalk kept "Security Zone" through the hysteresis pad; district entrances "arrived" 3.5 m before the border) → `inHarborwalk` excluded from the Security/Gateway pads, entrance radius 1.2 m; **G15 (sev 3)** camera behind the IAM plate at the Vault Doors (plate bottom 1.955 m, just under the 2 m camera-solid rule) → plate at y 2.4; **G16 (sev 2)** Byte up to 15.5 m behind on long sprints (pinned in corners, velocity flicker reset the stuck timer) → stuck detection on real displacement + lag check (`lagDistance` 6 m, `lagClosingSpeed` 0.5 m/s, config) → worst 9.8–11.7 m across runs (was 15.5 m), ~1.9 m after every stop; **G17 (sev 2)** first-steps guide kept the hub terminal after the player wandered off → nearest terminal/machine re-picked on route refresh when ≥ 5 m closer (`GUIDE_SWITCH`). No floating props, broken geometry or unreachable places seen; character + Byte unchanged. **Tests:** unit **343/343** (+1 dog lag, +1 zone hysteresis/entrance, +1 guide re-pick); **t11gworld 29/29** (14 arrivals with 0/774 camera-in-collider samples, 14 correct "You are here", 0 stuck hints; 1–2 dog catch-ups per run); t11gjourney 0 layout issues in 29 steps; t11fmap 13/13, t11freg 12/12, t11flearn 9/9; **On mains power (2026-12-04): t11faccept 33/33** (60 FPS everywhere, confirming K73 was the battery cap; the two walk failures at 1 % battery were throttling, made worse by three orphaned headless Chromes from failed runs that had been rendering for 8 h → `tests/browser/cdp.mjs` now kills Chrome on exit, crash or signal). One real flake fixed in the script: the wrong-key check pressed A + S while the player was still decelerating (the hint is for standing players) → waits for speed < 0.05. Full re-run: unit 343/343, build ✓, t11gworld 29/29 (0/765 camera-in-collider samples; dog worst **4.9 m at 60 FPS, 0 catch-ups**; the 15.5 m lag had been measured at 30 FPS), t11freg 12/12, t11fmap 13/13, t11fa11y 25/25, t11flearn 9/9, t11gjourney 0 layout issues in 29 steps; 0 console warnings; no leftover Chrome. Test hygiene (→ 11G.8): t11faccept rewrites the committed `docs/screenshots/phase-11f/` images (restored with `git checkout` after every run). **Next:** 11G.5.
- ✅ **11G.5 Educational accuracy** — expert review of every teaching text in `src/content/` (16 terminals, inspect cards, tutorial, failure/breach help, firewall + IAM explanations, wayfinding) against the simulation code and the built world. Findings E1–E8 (UI_UX_AUDIT §12), all fixed in content files: E1 welcome terminal implied the firewall filters traffic *after* the servers, and terminals used "Security Perimeter / Identity Vault" while HUD/map/signs say "Security Zone / Identity Zone"; E2 "will be configured" (consoles exist since 8–9) → "press S"; E3 "blocked traffic is quarantined" → a firewall drops it (packets shatter at the gate); E4 "policies … instead of request by request" → every request is checked; E5 "one computer (this rack row)" vs "rack row of 8 machines"; E6 tutorial path omitted the database the test request reads (`needsDb`); E7 replica "takes over" but the simulation doesn't → stated as a simplification in the network legend (`NETWORK_NOTE`, moved to `content/infrastructure.js`) and the inspect card; E8 `blockedWhy()` moved from `TrafficController` to `content/learning.js`. Kept (checked correct): cloud/elasticity, shared responsibility, LB + health checks, scaling, private subnet, object storage, first-match rules + default deny, ports, attack types, defense in depth, IAM evaluation order, least privilege, authN vs authZ, MFA. **Tests:** unit **346/346** (+3: blockedWhy, text ↔ simulation guards — database on the probe path, no "will be configured", no quarantine, zone names — and the legend's packet scale = `config.network.traffic.requestsPerPacket`); build ✓; t11gjourney 0 layout issues (legend note wraps to 2 lines, no overlap — checked by eye), t11flearn 9/9, t11faccept 33/33; 0 console warnings. Limitation: one reviewer (the developer), not an outside subject-matter expert. **Next:** 11G.6.
- ✅ **11G.6 Accessibility review** — new `tests/browser/t11ga11y.mjs` (45 checks): measured contrast of every visible text element in 8 views × standard / high contrast (colour × opacity over its background stack, composited over the scene sky #0b1424; disabled controls and fading toasts excluded) → **0 below 4.5 : 1 / 3 : 1**, lowest 6.12 : 1 (6.4 : 1 high contrast), report `docs/screenshots/phase-11g/a11y/contrast-report.json`; smallest text 12 px (18 px at 150 %); Tab and ↓ passes through 6 panels; accessible names on every control; OS `prefers-reduced-motion` (emulated) turns reduced motion on, transitions 0 s; Chrome vision-deficiency emulation (deuteranopia, protanopia, achromatopsia) of the network view with Online/Off/Failed/overloaded machines, contact sheet `a11y/contact-sheet-colour-vision.jpg`. Findings (UI_UX_AUDIT §12): **A7 (sev 3)** Tab left every open panel → `Panel._trapTab` wraps Tab/Shift+Tab; **A8 (sev 2)** success vs error packets colour-only, alike under red-green deficiencies, safe palette didn't cover packets → `packetColor()`/`paletteMode()` in `visuals/statusColors.js`, PacketRenderer + legend follow it live; **A9 (sev 2)** map places had no real focus ring → 2 px accent outline; **A10 (sev 2)** N N within one frame threw `drawImage` on a 0×0 canvas → guarded. Script fixes while building it (not game bugs): views verified open before auditing (an Escape had turned three audits into pause-menu audits), a real ArrowUp step to face the machine before W, D card closed between passes. **Tests:** unit **347/347** (+1 palette); build ✓; t11ga11y 45/45, t11fa11y 25/25, t11fmap 13/13, t11faccept 33/33, t11freg 12/12, t11flearn 9/9; 0 console warnings. **Not claimed:** WCAG conformance (no formal audit, no screen-reader or disabled-user testing); the 3D world is not screen-reader accessible; no key remapping (A4). **Next:** 11G.7.
- ✅ **11G.7 Performance baseline** — new `tests/browser/t11gperf.mjs` (7/7) against the **production build** (`vite preview` :5198) **on AC power**, 1280×720 **at devicePixelRatio 2** (so the presets' pixel-ratio caps apply), 7 locations × Low/Medium/High, 4 s per sample after 1.5 s settling. Evidence: `docs/screenshots/phase-11g/perf/baseline.json` + one High screenshot per location.

  | Preset | FPS (all 7 locations) | frame p95 / p99 | CPU work / frame p50 · p95 | draw calls | triangles | geometries / textures / programs |
  |---|---|---|---|---|---|---|
  | Low | 60 | 16.8 / 16.8 ms | 1.5–3.0 · 3.3–3.7 ms | 106–121 | 85.5–91.4k | 82–87 / 7 / 44 |
  | Medium | 60 | 16.8 / 16.8 ms | 1.7–2.7 · 3.0–3.3 ms | 120–136 | 85.7–91.2k | 87 / 20 / 44–47 |
  | High | 60 | 16.8 / 16.8 ms | 2.4–2.6 · 3.0–3.2 ms | 119–136 | 85.5–91.4k | 87 / 20 / 47 |

  Locations: hub, Beacon close-up, compute aisle, security gate during a test wave, identity vaults, Harborwalk + pier, overview (V). JS heap 20–26 MB; ~880–890 DOM nodes; ~240 DOM mutations/s (world labels + minimap, throttled). **Load:** main menu ready **664 ms** after navigation (DOMContentLoaded 99 ms; 277 KB transferred gzip; bundle 708.8 kB + three 236 kB minified). **5 menu ⇄ play cycles** (after one warm-up that mounts the pause menu once): geometries 87→87, textures 20→20, programs 47→47, DOM 911→911, window/document/EventBus listeners 66→66, heap 19.9→19.6 MB after GC — **no growth**. All within budget (ARCHITECTURE §6): ≤ 150 calls (max 136), ≤ 300k triangles (max 91k), load < 3 s. **Battery note (K77):** with macOS Low Power Mode the High preset at 2× density dropped to 47–60 FPS (GPU fill rate; capping the pixel ratio at 1.5 restored 60) — on AC it holds 60, so **no preset change**; Medium is the advice for battery play. Limits: the display caps at 60 FPS (K6), so GPU headroom above 60 is not visible; CPU work ≤ 3.7 ms p95 leaves ≥ 75 % of the frame free. Harness: every DevTools call now times out after 60 s (a hung run is reported instead of stalling, K71) and t11gperf prints progress. **Next:** 11G.8.
- ✅ **11G.9 Human usability test protocol** (taken while 11G.7 waits for AC power; documentation only) — new `docs/USABILITY_TEST_PROTOCOL.md`: goals, pass criteria (≥ 80 % core-task success, SUS ≥ 70, no open severity 4), participants (3–5 first-time players, mixed WASD habits, adults, ethics approval if the course requires it), consent script and data handling (P1–P5, no names, recordings only with consent and never in the repo), setup (production build, mains power, `localStorage.clear()` for a fresh tutorial), think-aloud and a 2-minute assist rule, **10 tasks** with exact task cards, success conditions and limits (T1 tutorial · T2 go to Web Servers · T3 explain the load balancer · T4 test request · T5 switch a server off · T6 return to start · T7 fix the firewall · T8 least privilege · T9 bigger text · T10 glossary + quit), observation codes (WASD, H, E, Q, A, M, L, C, B…), measures (S/P/F, time, errors, WASD attempts, assists, SEQ, SUS with scoring, 5 comprehension questions, confidence), a printable worksheet, an analysis plan (severity 0–4, compare with the expert review) and an **empty** results table. **No sessions have been run; no results are claimed.** The link from `USABILITY_EVALUATION.md` now resolves. **Next:** back to 11G.7 on AC power.
- ✅ **11G.8 Comprehensive regression** — new `tests/browser/t11gkeys.mjs` (22/22): **every bound key pressed with real key events** in Free Roam and its effect asserted (↑↓←→ camera-relative movement, Shift sprint 6.2 m/s, Space jump + land, Q/R opposite rotation, Z/X zoom, T/G tilt, C reset, V overview in/out, W inspect open/close, E power off/on, D info card, F one probe, A network view, S console, N map, Esc pause/resume; reserved Tab / M / Enter / Backspace harmless, focus stays on the game). **Full suite twice** (flakiness check): unit 347/347 ×2, build ✓ ×2, t11freg 12/12, t11fmap 13/13, t11flearn 9/9, t11fa11y 25/25, t11faccept 33/33, t11gworld 29/29, t11ga11y 45/45, t11gkeys 22/22, t11gjourney 0 layout issues in 29 steps at **1280×720, 1366×768 and 1920×1080** — **identical results in both passes, 0 console warnings, 0 orphaned Chromes, committed evidence untouched**; plus t11gperf 7/7 on the production build (11G.7). Known issues triaged (Known issues table): K27 improved (G16), K66 mitigated (G15), K71 hardened (orphan reaping + 60 s call timeout), **K73 resolved** (60 FPS on AC), **K76 fixed** (`data-panel-open` hides the gameplay key strip while a panel is open), new K77 (High at 2× on battery), **K78 fixed** (evidence written into `docs/` only with `FOUYE_SHOTS=1`; temp folder otherwise), **K79 fixed** (t11faccept wrong-key race). Flaky checks found during 11G and fixed at the cause: K79, the three test-script issues in 11G.6 (unverified view, camera-only facing, D-card toggle state). **Next:** 11G.10.
- ✅ **11G.10 Documentation + quality gate** (complete 2026-12-04: the 60 FPS re-check on mains power passed, see the end of this entry) — Final evidence re-captured with `FOUYE_SHOTS=1`: `after/` (29 steps, 0 layout issues), `world/` (14), `a11y/` (8 + contrast report); new contact sheets `00-contact-sheet-before-after.jpg` (6 pairs) and `00-contact-sheet-world.jpg`; `perf/overview-.jpg` renamed `overview-v.jpg` (script lower-cases the name). **G18 (sev 3) found by the re-capture itself:** `world/14-vaults.jpg` again showed the IAM plate hiding the player. The plate was camera-solid since G15, but the collision ray from the pivot (1.45 m) passed ~0.1 m over its top edge while the plate covered the body → `cameraPlacement.castBoth`: a second, parallel ray from the waist (`thirdPerson.bodyProbeDrop` 0.6 m; skipped during inspect framing), the nearer hit wins (CG: ray casting, ARCHITECTURE §5.3 + concept map). Vault-arrival sweep 7 × 6 positions × 6 yaws: hidden **17/252 → 0/252**; new unit test with the plate geometry; `t11gworld` now checks line of sight from the camera to the player's waist and head (in view on all 14 arrivals; 4–6 of ~764 walking samples blocked briefly). Docs: GAME_DESIGN §10.3 (11G summary), new `docs/UI_UX_EVALUATION_REPORT.md` (problems/fixes, HCI basis, before/after, performance, accessibility, tests, human-testing status, known issues, CG techniques), USABILITY_EVALUATION §3b (final before/after), UI_UX_AUDIT (G18, G13 severity 2, final summary: 30 findings, all 7 sev-3 and 17 sev-2 fixed, none open ≥ 3), `docs/screenshots/README.md` phase-11g section, ARCHITECTURE (§5.3 camera collision, §5.8d, concept map, §6 baseline). **Quality gate** (final build): unit **348/348**, build ✓ (Vite's > 500 kB chunk advisory → K80), t11freg 12/12, t11fmap 13/13, t11flearn 9/9, t11fa11y 25/25, t11faccept 33/33, t11gkeys 22/22, t11gworld 43/43, t11ga11y 45/45, t11gjourney 0 layout issues at 1280×720 / 1366×768 / 1920×1080, 0 console warnings, 0 orphaned Chromes, `phase-11f/` evidence untouched. **Power:** the charger was disconnected during the gate (Low Power Mode on), so t11gperf ran on battery into the temp folder (the AC `baseline.json` was protected; the 7 High screenshots in `perf/` were re-captured on battery, which changes only the images): 6/7, calls ≤ 136, CPU p95 ≤ 3.8 ms, no growth; High 48–60 FPS (the known K77 pattern; Low/Medium 60). **Open:** re-run `t11gperf` on mains power to confirm 60 FPS after G18. **2026-12-04:** still blocked. `pmset` reported battery power with Low Power Mode 1 at every check this session, so 11G.10 stays unticked; an AC watcher is armed. The Phase 10 battery run (above) shows the same K77 pattern. **Next:** see Next action. **Mains-power re-check — passed (2026-12-04 10:02–10:07):** frozen 11G build `ad86bda` (scratch worktree, `npm run build` + `vite preview` on :5198), Apple M2 8 GB, macOS 26.6.2, Chrome 158.0.8127.108 headless, 1280×720 at 2×, `pmset`: **AC Power, Low Power Mode 0 at start and end**, no other browser test running: `FOUYE_SHOTS=1 FOUYE_POWER=AC node tests/browser/t11gperf.mjs http://localhost:5198/ after-g18` → **7/7, 0 console warnings**. **60 FPS with frame p99 16.8 ms in all 21 preset × location runs (High included)**; draw calls ≤ 137; loop CPU p95 ≤ 3.2 ms; triangles 80.6–91.6 k; no growth over 5 menu ⇄ play cycles (geometries 87, textures 20, programs 47, DOM 911, listeners 66, heap 19.9 → 19.6 MB); main menu ready 610 ms (baseline 664). Against the 11G.7 AC baseline: Δ FPS 0 and Δ p99 0 everywhere; compute aisle −16 calls / −6.9 k triangles in every preset (cause not investigated; frame times unchanged); all else within ±1 call. Saved in the new folder `docs/screenshots/phase-11g/perf/after-g18/` (`baseline.json` untouched). With all 11G acceptance criteria met, 11G → Phase 10 → Phase 12 were merged into `main` by fast-forward, as approved for this case.

---

### Phase 10 — Challenge Mode (approved 2026-12-04)
Design as built: GAME_DESIGN §5.4. Missions run as a layer inside FREE_ROAM (no new game state), so movement,
camera, map, navigation, consoles and accessibility are the same as in the sandbox.
- ✅ **10.1 `modes/ChallengeMode.js`** — level select → briefing → start, all in the same campus.
  - **Snapshot/restore:** what a level changes (machine states, demand curve, firewall rules, attack ambient,
    IAM attachments, NPC routine) is snapshotted at the first start and restored on exit.
  - **Mission hooks:** while a mission runs, sandbox saving, sandbox hints and the solution presets are off,
    and F is routed to the level.
  - **HUD:** a mission card (`ui/ChallengeCard.js`) shows the current objective, its key and progress. Holding
    Tab shows the full list and a hint; "More help" appears after 45 s or after a failed test, and there is a
    one-time nudge at 60 s.
  - **Navigation:** each objective's place drives the arrows (`nav.setMissionDestination`).
  - **Results:** Completed / Not completed, the reasons, stars, objectives, concepts; Retry / Play again · Next
    mission · Free Roam · Main menu. The pause menu gets Restart mission and Exit mission.
  - **Metrics and timer:** the elapsed time is recorded in the result metrics but is never scored (fair to
    slow and assisted players).
  - **Pure level logic** in `simulation/challenges/` (Mission base plus one class per level), unit tested.
- ✅ **10.2 `simulation/challenges/scoring.js`** — cumulative star criteria (completion is the first star), and
  `bestResult` keeps the most stars and never undoes a completion. Unit tests are in `tests/challenges.test.js`.
- ✅ **10.3 Level 1 — Bring It Online** — implemented. **Bug found in the browser (2026-12-04):**
  - **Symptom:** the test-request objective could fail with "Blocked at Web Server 3 — overloaded" although the
    player had done exactly what was asked (3 web servers online).
  - **Cause:** the level used the sandbox demand curve (780–1520 req/s). 3 servers carry 3 × 420 = 1260 req/s,
    so they were overloaded at every peak, and the traffic generator drops a request with probability = the
    server's drop fraction. The level's own requirement could not reliably meet its objective.
  - **Fix:** a per-level traffic profile. `CloudInfrastructure.demandCurve` (the same curve shape; the sandbox
    default `DEMAND_CURVE` is unchanged). Level 1 sets `config.challenges.bringItOnline.demand = { mean: 1140,
    slow: 80, fast: 30 }` (1030–1250 req/s) at its start; it is restored by `dispose` and by the snapshot.
  - **What stays real:** capacity, load balancing, overload drops, the failure twist and the 80 / 90 %
    thresholds. The 3 servers asked for now carry every peak; 2 servers do not.
  - **Simulated outcomes:**

    | Play | Answered | Result |
    |---|---|---|
    | Failure ignored | 77.8 % | not a pass |
    | Fixed within 5 s / 10 s / 20 s | 97 / 95 / 92 % | pass, ≥ 90 % star |
    | Fixed after 40 s | 82 % | pass |
    | 4th server online beforehand | 100 % | pass |

  - **Tests:** new unit test "Level 1: its traffic fits the 3 servers it asks for…" (no drop over 300 s with 3
    servers; 2 servers ≤ 82 %; sandbox curve restored). Unit tests 360/360. Isolated browser repro: the request
    is answered (11.3 s), objective → watch.
  - **Browser (`t10challenge`, real keys), all behaviour correct:**
    - the full playthrough
    - the database dialog
    - the test request answered
    - the twist, then the spare switched on with E
    - results with 3 stars, Level 2 unlocked
    - the failure path: public database + failure ignored → 78 %, "Mission failed" with the reason and Retry,
      and the best result kept
    - Free Roam restored exactly afterwards
  - **Two test-script false negatives fixed:** the title text "Mission complete" is lowercase, so the checks now
    use `data-result`. The main menu correctly restores focus to "Challenges", so the test picks it by name.
  - **Bug fixed (K81):** buttons hidden with the `hidden` attribute stayed visible, because `.fy-btn` and
    `.menu-btn` set `display`. This showed "Restart mission" and "Exit mission" in the **Free Roam** pause menu
    and "Next mission" on a failed result. Fix: `.fy-btn[hidden], .menu-btn[hidden] { display: none }`
    (`components.css`). The test now asserts both pause menus and the failed-result buttons.
- ✅ **10.4 Level 2 — Hold the Line**, ✅ **10.5 Level 3 — Least Privilege**, ✅ **10.6 Level select** —
  verified end to end (see the final gate below).
- ✅ **10.7 (Could) Byte celebrates** — implemented (practical: about 20 lines).
  - `DogAnimator.celebrate(spin)`: one spin of the `body` bone (every bone hangs from it, so the whole dog turns
    through the scene graph), two |sin| hops and a fast tail wag over `companion.anim.celebrateTime` (1.4 s).
  - With reduced motion it hops and wags without spinning. `Companion.celebrate()`; `ChallengeMode` calls it on a
    successful `challenge:finished`.
  - CG concept comment + concept-map row. Unit test: one full turn, hops, ends facing forward, no spin with
    reduced motion. The browser test checks it after a success and not after a failure.
- **Run 2 of `t10challenge`:** all of Level 1 passed (25 checks). Two Level 2 test-script issues, not product
  bugs:
  - The "reach" objective completes at 9 m and moves the arrows on before the navigation system's own arrival
    radius, so `followArrows` now also stops when the destination changes.
  - The script blurred focus out of the open console before pressing F, so no wave was sent (the console's F only
    works with focus inside it, and gameplay keys are off while a panel is open). Wave 1 is now sent from the
    world (Esc, F) and waves 2–3 from inside the console (S, F).
- **Run 3 of `t10challenge`: 60/61, 0 console warnings.** All three levels completed with 3 stars; failures,
  retry, restore, saved stars, reload, and 18 start/restart/exit cycles without leaks all pass. The one failure
  was real: the Level 3 console still showed the "Least privilege" solution preset. `hidden` was set, but
  `.fw-tools` sets `display: flex`, so the player could have skipped the learning objective. Root cause is the
  same as K81, so the narrow button rule was replaced by a global `[hidden]` rule. This also fixes a
  pre-existing Phase 9 issue: the IAM "effective permissions" grid now stays hidden until "Show" is pressed.
- **Run 4 of `t10challenge`: 61/61, 0 console warnings** (evidence in `docs/screenshots/phase-10/`).
- **Layout fixes from reviewing that evidence:**
  - The level select truncated titles ("Level 1 — …") next to the stars and badge. The title now has its own
    line, and theme + stars + status go below it.
  - The results screen at 720 px pushed its action buttons below the fold. The briefing/results panel is now a
    flex column: the body scrolls, the header and actions stay pinned. Width is 40 rem, with labels on one line.
  - Layout audit (`layoutAudit`) of the select at 100 % and 150 % text and of the results: 0 overlaps, 0 clipped,
    0 off-screen. `layoutAudit` now skips `.visually-hidden` text, the mission card's screen-reader live region,
    which is clipped on purpose.
- Unit tests added: `Progress` levels (unlock order, persistence, cleaning of bad saved values, reset) and
  `AccessRoutine.tour` (door to door in order, home afterwards, `resetAvatars`). Unit tests **363/363**.

- ✅ **Phase 10 final gate (2026-12-04)**, one pass (a local script running the suites one at a time), battery power:
  - **Unit:** 363/363. **Build:** ✓ (K80 chunk advisory only).
  - **11F/11G suites (all unchanged):** t11freg 12/12, t11fmap 13/13, t11flearn 9/9, t11fa11y 25/25,
    t11faccept 33/33, t11gworld 43/43, t11ga11y 45/45, t11gkeys 22/22, t11gjourney 0 layout issues at
    1280×720 / 1366×768 / 1920×1080.
  - **`t10challenge` 61/61** with `FOUYE_SHOTS=1` (16 screenshots in `docs/screenshots/phase-10/`).
  - 0 console warnings, 0 orphaned Chromes, 11F/11G evidence untouched.
  - **Leak check:**
    - 18 start/restart/exit cycles: listeners 69 → 69, scene objects 145 → 145, interactables 30 → 30,
      geometries 81 → 82.
    - DOM is flat at 872 nodes after 6/12/18/24 missions once toasts expire; the test's +12 were on-screen
      toasts.
  - **Performance** (`t11gperf` on the Phase 10 production build, label `phase10-battery`, **battery + Low Power
    Mode**, temp folder only; `baseline.json` preserved):
    - Draw calls ≤ 136 everywhere (budget 150). CPU p95 ≤ 7.3 ms.
    - No growth over 5 menu ⇄ play cycles (geometries 87, textures 20, programs 47, DOM 918, listeners 78,
      heap 19.6 MB). Load 0.92 s.
    - Low/Medium: 60 FPS. High: 40–53 FPS, the known K77 battery throttling, so not comparable with the AC
      baseline.
    - The compute aisle drew 16 fewer calls / 6.7k fewer triangles than the stored baseline. The same probe on
      the frozen 11G build gives identical numbers (105 calls, ~80.7k triangles, dog 14 calls), so Phase 10
      changed nothing there; the baseline's 122 reflects that earlier run's scene state.
  - Challenge Mode adds no geometry (HTML UI only); the celebration animates existing bones.
- **Committed and pushed (approved 2026-12-04):** `feat(challenge): Phase 10 Challenge Mode with three missions, scoring,
  level select and saved stars`

### Phase 12 — Audio (complete, approved 2026-12-04)
Pre-flight (2026-12-04): `574d75b` is on `origin/phase-10/challenge-mode`; the working tree was clean; `pmset` showed battery
with Low Power Mode 1, so the 11G.10 mains-power FPS check was **not** run and stays open (no baseline touched). Main was
not merged. Audio work continues on `phase-12/audio`.

- ✅ **12.1 AudioManager** — `src/audio/AudioManager.js`, `voices.js`, `setupAudio.js`, `content/audio.js`; settings
  `masterVolume` / `musicVolume` / `ambienceVolume` / `sfxVolume` / `muted` + `AUDIO_KEYS`; `config.audio`; `controls.js`
  mute `available: true`; registered in `Game.js` (`ctx.audio`, ungated: menus and pause need it). One context, created only
  on a real user activation (first run showed that Shift created a *suspended* context with Chrome's autoplay warning →
  fixed by checking `navigator.userActivation.isActive`). Gains are perceptual (v²), ramped with `setTargetAtTime`; mute ramps
  only the master. Hidden tab → `suspend()`. Fake Web Audio for Node (`tests/helpers/fakeAudio.js`). **Tests:**
  `AudioManager.test.js` 17/17, unit 380/380 (`controls.test.js` now expects M listed), build ✓; browser smoke
  (temporary script, now part of `t12audio.mjs` A/B) 7/7, 0 console warnings. Also fixed a test-helper bug: `cdp.mjs`'s crash handler
  called the shadowed `console` array (`console.error is not a function`) → `globalThis.console`.
  Automated checks only: **no sound has been listened to yet.**

- ✅ **12.2 Sound recipes** — `src/audio/sfx.js` (UI, Challenge, infrastructure, security) + `sfxBody.js` (movement, Byte):
  48 recipes made of enveloped sine/triangle/saw/square partials and filtered slices of one shared deterministic noise buffer.
  `securityWarn` added (distinct from `breach`). **Tests:** `tests/sfx.test.js` 5/5; offline render in headless Chrome
  (temporary script, now `t12audio.mjs` section F): every recipe starts and ends silent
  (≤ 0.0003), peak 0.02–0.19, max step 0.042. Door open/close raised after the first render (peak 0.016 → 0.05/0.09).
  Automated only: no listening yet.

- ✅ **12.3 Ambience + music** — `src/audio/ambience.js` (5 district beds, PannerNode linear falloff, cull + fade beyond
  reach, relay ticks via the voice pool), `music.js` (one pad: 8 detuned saws + sine bass + filter LFO, chord glides every
  9 s, plucks on a separate 3-voice pool), `synth.js` (panner / lfo / noise loop helpers; `noiseBuffer` moved here to avoid
  an import cycle). `config.audio.beds`, `music`, `makeup` (×3: the first analyser measurement showed the whole mix at
  ≈ −38 dBFS RMS, too quiet → master → makeup → limiter). **Tests:** `audioLoops.test.js` 5/5, unit 390/390; browser
  analyser sweep of the six positions (now `t12audio.mjs` section E): one bed per district,
  none between, ≈ −29 dBFS RMS overall, 0 when the sliders are 0, 0 console warnings. Automated only: no listening yet.

- ✅ **12.4 Event wiring** — `src/audio/soundEvents.js` + small emits in InfrastructureController (`quiet`), FirewallController
  (`firewall:rulesChanged`, `firewall:breach`, `security:warning`), IAMController (`security:warning`), ChallengeMode
  (`challenge:unlocked`), UIManager (`ui:navigate` / `ui:activate` from focusin / click on the UI root, removed in dispose).
  AudioManager skips positional sounds beyond `maxDistance` (`culled`). **Found while testing:** (1) the first D5 run left
  voices active: ambient Free Roam traffic was scheduling packet ticks at the gate from anywhere on campus → culling at
  the source; (2) A4 read 0 gains right after the gesture: headless Chrome reports `running` but its audio clock starts
  ~1 s later (currentTime 0) → the check now waits for the clock; not a game bug. **Tests:** `soundEvents.test.js` 11/11,
  unit 402/402; `t10challenge` 61/61 with audio active; new `tests/browser/t12audio.mjs` 30/31 (B3 = HUD mute row,
  12.5). Temporary scripts removed. Automated only: no listening yet.

- ✅ **12.5 Settings + HUD** — `ui/panels/SettingsPanel.js` Audio column (+ `bindings` option, `aria-valuetext` on every
  slider), `ui/SoundStatus.js` + `.hud-sound` CSS, `soundOff` icon, `content/audio.js` texts, schema label "Mute all
  sound" (the key now comes from the bindings, CLAUDE.md rule). **Found while testing:** the first layout (Audio under
  Camera) made the card scroll (867 / 660 px) and the note inherited the uppercase caption style → Audio got its own
  column and the note plain text; still 16 px over (wrapped values in narrower columns) → row padding 0.3 → 0.2 rem
  → 656 / 656 px. **Tests:** `t12audio` G5 then passed in the full run (656 / 656 px);
  `t11fa11y` 25/25; unit 402/402.

- ✅ **12.6 Character + Byte sounds** — `src/audio/movementSounds.js` (CG CONCEPT: animation-synchronised sound),
  registered after the player and dog updates so it reads this frame's gait phase; `config.audio.steps` / `dog` tuned
  (voice gains 0.55–1 instead of the first draft's 0.07–0.26, which would have been inaudible after the recipe levels).
  CG CONCEPT comment for positional audio added in `synth.js`. **Found while testing:** M2's first expectation
  (2.8 m per gait cycle) was wrong: the animator's cycle is 4 × halfStep ≈ 1.39 m, so 14 steps over 9.5 m was correct;
  the check now counts the animator's own foot plants (14 sounds / 15 plants — the last plant is below minSpeed).
  M3's first sprint ran into the Beacon monument (test path) → east path. **Tests:** `movementSounds.test.js` 7/7,
  unit 409/409, `t12audio` 48/48, 0 console warnings. Automated only: no listening yet.

- ✅ **12.7 Verification + docs** — Regression one at a time: t10challenge 61/61, t11freg 12/12, t11fmap 13/13,
  t11flearn 9/9, t11fa11y 25/25, t11faccept 33/33, t11gkeys 22/22, t11gworld 43/43, t11ga11y 45/45, t11gjourney
  29 steps / 0 layout issues, t12audio 48/48; 0 console warnings in all; unit 409/409; build ✓. **Audio A/B**
  (`t12perf.mjs`, production preview, Medium, hub / compute / gate + wave / harborwalk, 15 s each, off-on-on-off; Apple
  M2 8 GB, macOS 26.6.2, Chrome 158 headless, 1280×720, battery with Low Power Mode **off**): FPS 60 → 60, frame p95
  16.7 → 16.7 ms, draw calls equal, loop CPU p95 1.45–1.65 → 1.65–1.85 ms, Chrome process-tree CPU 25.4–28.8 % →
  31.8–35.1 % of one core. Limits in `docs/AUDIO.md` §6 (display-capped FPS, audio thread visible only in the process
  CPU, ±2 points run to run, one machine). Saved as `docs/screenshots/phase-12/perf-ab.json` (new file; 11G baseline
  untouched). `t11gperf.mjs` gained `FOUYE_QUERY` (URL flags) and records it in its JSON.
- **K82–K85 review:** K82 open (listening needs a person); K83 test-environment note; K84 by design; K85 low, accepted.
- **Phase 12 acceptance:** no autoplay warnings ✅, instant mute ✅, envelopes with silent edges ✅ (perceptual check
  pending K82), one context / no duplicated loops ✅, persisted settings ✅, Free Roam + Challenge Mode ✅,
  keyboard + high contrast + 150 % text ✅, nothing sound-only ✅ (every event already had a visual), all three levels,
  WASD rule and earlier suites unchanged ✅.
- **Committed and pushed:** `f3d64d8 feat(audio): Phase 12 synthesized audio system, …` (at the user's request, before
  the last two suites finished; they then passed) + docs follow-up.

### Phase 13 — Final optimization, testing, deployment, submission (in progress, branch `phase-13/release`)
- ✅ **13.1 Profiling pass** (2026-12-04, production build `npm run build` + `vite preview` on :5198; Apple M2 8 GB,
  macOS 26.6.2, Chrome 158.0.8127.108 headless, 1280×720 at device pixel ratio 2, **battery power, Low Power Mode
  off** — not the AC conditions of the 11G baseline, so this is a release check, not a replacement baseline).
  - **Presets × locations** (`FOUYE_SHOTS=1 FOUYE_POWER=battery node tests/browser/t11gperf.mjs … p13-release`,
    7/7 checks, 0 console warnings; new folder `docs/screenshots/phase-11g/perf/p13-release/`, `baseline.json`
    untouched): **60 FPS, frame p99 16.8 ms at all 7 locations in Low, Medium and High**; loop CPU p95 1.4–2.9 ms;
    draw calls 92–136 (budget 150); triangles 80.6–91.4 k; 82–87 geometries, 7–20 textures, 44–47 programs;
    heap 21–30 MB; ~890 DOM nodes. Against the 11G baseline: Δ FPS 0 and Δ p99 0 everywhere; CPU p95 0.1–2.2 ms
    lower; compute aisle −16 draw calls / −6.9 k triangles in all presets (other locations within ±1 call).
  - **Load:** main menu ready 615 ms after navigation (baseline 664 ms); DOMContentLoaded 112 ms; 300 KB transferred.
  - **Transitions:** 5 menu ⇄ play cycles: geometries 87→87, textures 20→20, programs 47→47, DOM 923→923,
    listeners 117→117, heap 20.9→20.5 MB.
  - **Long play** (new `tests/browser/t13soak.mjs`, 10.2 min, 19 rounds of arrow-key walking, sprint, jump, a firewall
    wave, a Level 1 start → exit, pause → main menu → play, a navigation arrival and every 3rd round the campus map;
    snapshot after forced GC each round; `docs/screenshots/phase-13/soak.json`): after the first 3 rounds every count
    is **constant** — geometries 89, textures 20, programs 48, DOM 1,044, EventBus handlers 107, one AudioContext with
    the same music oscillators — and the heap after GC stays 20.6–21.5 MB (late − early −0.16 MB).
    - **Analysis correction:** the first run's own verdict was 3/5, because its "early" average still contained
      one-time lazy allocations: one geometry in round 2 and 117 DOM nodes when the campus map was first opened in
      round 3. These never repeat, so they are not leaks. The analysis now excludes a warm-up of one full cycle
      (3 rounds) and checks max − min after it. The saved run re-scored with
      `node tests/browser/t13soak.mjs --from docs/screenshots/phase-13/soak.json`: **5/5**. The raw file keeps the
      first run's `growth` field.
  - **Audio overhead:** measured in Phase 12 (`docs/screenshots/phase-12/perf-ab.json`, same machine and power
    state): no FPS or frame-time change, loop CPU p95 +0.2–0.3 ms, Chrome process tree +6 points of one core.
  - **Not measured:** GPU time per pass (headless Chrome has no reliable GPU timer queries; FPS is display-capped
    at 60, so headroom above 60 is not visible); other machines; mains power (11G.10 still waits for it).
- ✅ **13.5 Glossary and Credits** (existing panels finalised, no new feature):
  - **Glossary** (`src/content/terminals.js`, pause menu → Glossary, terms unlock per info terminal): 35 terms. Added
    Internet gateway, Network traffic, Web server, Redundancy, High availability, Database, Public subnet, Explicit
    deny, Blast radius; Private subnet redefined for beginners; "Default deny" → "Implicit deny (default deny)", the
    term the IAM console and GAME_DESIGN use. New unit tests: every required concept has a term, and the credits'
    library claims match `package.json`.
  - **Credits** (`src/content/credits.js`, new): what FOUYE is, the libraries actually used (three r187 + the four
    add-ons imported, Vite, Web Audio), their licences (MIT; stats.js / lil-gui debug-only), original procedural
    graphics and synthesized audio (no third-party assets, so no CC0 attributions are needed), the campus disclaimer,
    vendor-neutral teaching content, and AI-assisted development (Claude Code by Anthropic).
  - **Bug found and fixed:** the longer credits overflowed a 1280×720 window (Back button at y = 1,114 inside a
    scrolling card). New `panel--credits` variant: two columns (one below 760 px) → everything visible, Back at 665 px.
  - **Bug found and fixed (K86, accessibility):** a keyboard-only player could not scroll the glossary (or the activity
    log): ↑ ↓ moved focus between buttons and Tab reached only Back, so most of the 35 terms were mouse-only. New
    `scrollRegion()` in `Panel.js`: the list is a focusable, labelled region (`role="region"`, focus ring); while it
    has focus ↑ ↓ PgUp PgDn Home End Space scroll it natively, Tab moves on. The glossary opens with the list focused.
  - **Verified** with new `tests/browser/t13panels.mjs` on the release build: **15/15**, 0 console warnings (keyboard
    open/close, sections, AI disclosure, fit at 1280×720, empty-glossary hint, 35 terms alphabetical after reading
    every terminal, list focused on open and scrolled 538 px by ↓ ×4 + PgDn, Tab → Back, focus stays in the panel, no
    movement while open). Screenshots:
    `docs/screenshots/phase-13/credits.jpg`, `glossary.jpg`.
- ✅ **13.2 Rendering and bundle optimisation** (only measured changes):
  - **Rendering audit:** static batching (525 parts → 8 meshes), instancing (racks, light strips, ≤ 400 packets in one
    call) and the shared sign atlas are in place; the 13.1 profile shows 92–137 draw calls (budget 150), 81–92 k
    triangles and 60 FPS in every preset at every location, so no further merging would change a measured number.
    Quality presets: Low / Medium / High each verified at all 7 locations (13.1 on battery, 11G.10 on AC).
  - **K80 investigated:** a source-map attribution of the 783 kB main chunk showed ~55–60 % three.js (its WebGL
    renderer plus shader strings) and ~370 kB of game code; the only lazy-load candidates are audio (29 kB) and
    Challenge Mode (~25 kB), 5–8 % of the first download, while menu-ready time is dominated by shader compilation,
    not download → **no lazy loading** (no measurable gain, added risk).
  - **Change:** `vite.config.js` puts three's core build in its own chunk (`codeSplitting` group limited to
    `three/build`, so stats.js / lil-gui stay in the lazy Debug chunk — a first attempt that grouped all of `three/`
    pulled them into the eager chunk and was rejected). First-load JS unchanged (290.3 → 289.4 kB gzip; 2 files);
    after an update that changes only game code, the re-download drops from 226.8 to 142.8 kB gzip (−37 %).
  - **Verified:** build ✓ (Vite's > 500 kB advisory now refers only to the three.js vendor chunk, 587 kB / 147 kB
    gzip, which cannot be split further); `t11freg` 12/12 on the split build; production load without `?debug`:
    only `index` + `three` fetched, no Debug chunk, `window.FOUYE` undefined, menu ready ≈ 0.4 s (3 loads).
- ✅ **13.3 UI polish** (audit of the existing UI on the release build; no redesign):
  - Layout: `t11gjourney` (29 steps, every HUD/panel state of a first session) at **1280×720, 1366×768 and
    1920×1080: 0 overlaps, 0 clipped texts, 0 off-screen panels**, 0 console warnings (temp output; the committed
    11G evidence is untouched). Accessibility: `t11ga11y` 45/45, `t11fa11y` 25/25 (contrast, focus, 150 % text,
    high contrast, reduced motion); colour is never the only cue (badges carry an icon + word, stars use ★/☆ + an
    aria-label). Fixes found by this phase: the Credits overflow and K86 (13.5).
- ✅ **13.4 Game feel** (only the TASKS items; footstep sync = 12.6, highlight pulse = `Highlighter`, Byte's celebration = 10.7):
  - **Camera ease-in on spawn:** menu → play now glides from 1.8× the distance and +0.16 rad pitch into the chosen
    view (~1 s, `config.thirdPerson.spawnIntro`; `ThirdPersonCamera.introGlide`, `// CG CONCEPT` exponential damping).
    Skipped with "Reduce camera motion"; any manual zoom/tilt, a view preset or C takes over at once. Browser sample:
    7.7 → 5.5 m over ~1.5 s; with reduced motion 5.5 m from the first frame. 2 new unit tests.
  - **Star animation + bug fixed (K87):** the star chimes were timed from `challenge:finished` (1.1 / 1.42 / 1.74 s)
    while the results screen opens 1.6 s later, so the first chimes played before any star was visible. New event
    `challenge:results` (when the screen opens); the chimes and a new star pop (CSS keyframes, off with reduced
    motion) share `STAR_REVEAL` (0.45 s, then every 0.32 s). Browser check: 2 stars hidden at 150 ms, first at
    600 ms, both at 950 ms; the unlock chime follows the last star.
  - **Flaky checks fixed (K88):** `t12audio` M6 asserted "≤ 2 barks" although the arrival bark is random (50 %, 45 s
    cooldown) and the count included the mission-success bark → now counts happy barks apart and checks the rule
    itself (no two arrival barks within the cooldown). D5 sampled voices while Byte was still trotting back from the
    mission (new paw voices) → Byte is placed beside the player first. `t12audio` **48/48 twice** on the dev server.
  - Regression on the release build: `t11gkeys` 22/22, `t11gworld` 43/43, `t10challenge` 61/61, unit 413/413.
- ✅ **13.6 Bug bash** (2026-12-04, release build on :5198 unless noted; one suite at a time; 0 console warnings in
  every run):
  - **Verification of the risk areas:** IAM vault camera + collisions + line of sight (`t11gworld` 43/43), every key
    and WASD rule (`t11gkeys` 22/22), navigation and map (`t11fmap` 13/13, `t11flearn` 9/9, `t11faccept` 33/33),
    regressions (`t11freg` 12/12), challenge isolation / saves / retry / unlocks (`t10challenge` 61/61), audio
    lifecycle + settings + movement sounds (`t12audio` 48/48 ×2, dev server), cleanup (13.1: no growth over 5
    menu ⇄ play cycles and 10 min of play), layout + accessibility (13.3), glossary/credits (`t13panels` 15/15),
    unit 413/413.
  - **Found and fixed in Phase 13:** Credits overflow (13.5), K86 keyboard scrolling (13.5), K87 star chime timing
    (13.4), K88 two luck-dependent audio checks (13.4), the soak's warm-up analysis (13.1).
  - **Classification:** K66 accepted (cosmetic, mitigated, verified); K77 environment (60 FPS on AC and on battery
    without Low Power Mode); K80 investigated and accepted (13.2); K82 **open, needs a listener**; K83 test
    environment; K84 by design; K85 accepted (low). Stale rows updated (K3, K18, K22, K31, K35, K39, K43, K47, K54,
    K55, K59, K64, K65). **K75 needs the user's decision** (university name on a public site; disclaimer present).
  - **No open issue of severity ≥ medium** except K82 (needs a person) and K75 (needs a decision).
- ✅ **13.7 Cross-browser test** (report: `docs/CROSS_BROWSER_REPORT.md`):
  - New `tests/browser/t13browsers.mjs` (the same 16 checks in every browser) and `tests/browser/drivers.mjs`
    (Firefox over its built-in WebDriver BiDi, Safari over macOS safaridriver; no dependencies). On the final
    release build: **Chrome 158.0.8127.108 16/16, Edge 158.0.4370.45 16/16, Firefox 128.0.2 16/16**, each 60 FPS
    at the hub, 134–135 draw calls and 0 console warnings.
  - **Bug fixed:** in Firefox (no `KHR_parallel_shader_compile`), three's `compileAsync` logged "extension not
    supported". The warm-up now uses `compileAsync` only where the extension exists and `compile` otherwise.
  - **Test limitation found:** Firefox driven over BiDi without OS window focus skips a button's native Enter
    activation (a plain control page: 0 activations). The script clicks the focused menu item there and says
    so. The driver had first sent `\uE007`, which is numpad Enter; it now sends `\uE006`.
  - **Safari 26.6.2 not tested:** safaridriver needs "Allow remote automation" (Safari Settings → Developer), a
    setting for the owner to change. Instructions are in the report.
  - **No WebGL:** new `tests/browser/t13nowebgl.mjs` (Chrome with WebGL disabled) passes 4/4. It shows the
    readable "FOUYE could not start" WebGL 2 message (`role="alert"`, on screen, not hidden by the loading screen).
    Screenshot `phase-13/browsers/no-webgl.jpg`.
- ⏸ **13.8 Fresh-player playtest — not done.** No classmates or other people have played the game yet. No
  participants, observations or results are recorded, and none will be invented. This needs 1–3 real players (the
  11G protocol in `docs/USABILITY_TEST_PROTOCOL.md` can be reused). It is listed in the final report as outstanding.
- ✅ **13.9 Production build and deploy** — live at **https://the1keyy.github.io/fouye/** (GitHub Pages):
  - `vite.config.js` `base: './'`: every asset path is relative (`./assets/…`). Nothing names the repository.
  - New `.github/workflows/deploy.yml`, using GitHub's official Pages actions: `npm ci` → `npm test` → `npm run build`
    with `VITE_DEBUG=off` → a check that no Debug chunk was emitted → upload → deploy. It runs on pushes to `main`.
    Until the merge it also runs on `phase-13/release`, so the release candidate could be checked first. The Pages
    environment allows that branch too; remove both after the merge.
  - **No debug-only interfaces on the public site:** `Game.js` compiles the `?debug` gate out when
    `VITE_DEBUG=off`. The Pages build has no Debug chunk, no stats.js or lil-gui and no `window.FOUYE`. Local
    builds keep `?debug`, which the browser test suites use. The credits now say that debug mode is in development
    builds only.
  - Pages settings: build type changed from "legacy (main, /)", which served the unbuilt source, to "GitHub
    Actions". Workflow run 47369913639: build ✔ (413 unit tests inside), deploy ✔.
  - **Checked independently** against the live URL with the new `tests/browser/t13deployed.mjs`, a black-box
    test that uses only the DOM, the network log and the keyboard: **13/13, 0 console warnings**. HTTPS; menu
    after 2.3 s; all 4 files return 200 from the site folder; no Debug chunk; Enter → play with the HUD; Esc →
    pause; N → campus map; `?debug` does nothing (no handle, no chunk, no panels). Screenshots in
    `phase-13/deployed/`. `curl` also checked each asset (index 430 kB, three 586 kB, CSS 52 kB, favicon).
  - Security: the Pages build and the new files contain no emails, tokens, keys or local paths (scanned).
- ✅ **13.10 README.md:**
  - Rewritten for academic reviewers and a portfolio: one-sentence description, the live link (checked: 13.9),
    3 badges (three r187, WebGL 2, 413 tests), a hero image, a missions table, 4 screenshots, controls, CG
    highlights, local setup, a docs table and credits.
  - **511 visible words** (target 400–600). Camera keys and browser support are in collapsed sections.
  - The images are real release-build captures (`tests/browser/t13readme.mjs` writes `docs/screenshots/readme/`)
    and one Phase 10 mission screenshot. No mock-ups and no retouching. Plain Markdown and HTML tables, so it
    reads in light, dark and on mobile. Minimal emoji.
  - Every relative link and anchor in the README and `docs/capstone/` resolves (script check, 0 broken).
  - **Redesigned at the user's request (2026-12-04):** a centred header with the tagline, a "Play now" button and
    stack badges (Three.js, JavaScript, WebGL 2, Vite, Web Audio, tests), then short sections: About, Missions,
    captioned screenshots, a three-column controls table, a **Tech stack** table, Run locally, Documentation and
    Credits. **469 visible words.** Rendered with GitHub's Markdown API and checked in light and dark themes.
  - **"Why I built this" added at the user's request:** a first-person paragraph: learning Three.js by building
    something real, combined with the cybersecurity the user studies on the side, in a playful tone (the user's
    own reasons, nothing invented). About was tightened to make room. About 610 visible words.
  - **Posted to `main` at the user's request (2026-12-04, `3eda4ba`):** the README, its images, the capstone docs
    and the cross-browser report, copied unchanged from this branch. These are docs only; the game code on `main`
    stays at Phase 12 until the approved merge. Not deployed: Pages deploys from this branch's workflow, and `main`
    has none yet. Because of this commit, the final merge will be a merge commit instead of a fast-forward; a trial
    merge (`git merge-tree`) is clean.
- ✅ **13.11 Capstone materials** (`docs/capstone/`):
  - **PROJECT_OVERVIEW:** goals, audience, what was built, scope tiers delivered and not built, CG summary,
    §5 results table (every number from the measurements above), limitations, process.
  - **GRAPHICS_CONCEPTS:** the concept map in 9 sections; every path checked; 66 `CG CONCEPT` comments.
  - **SYSTEM_ARCHITECTURE:** mermaid composition diagram, frame order, states, one firewall decision traced
    through the real events, testing.
  - **PRESENTATION_OUTLINE:** 10 slides with timings and likely questions.
  - **DEMO_VIDEO_SCRIPT:** about 4 minutes.
  - **SUBMISSION_CHECKLIST:** ticked only with evidence. Open items are named with who they wait for: Safari,
    LICENSE, slides and video, the human playtest, the K82 listening check, K75, the merge and the v1.0.0 tag.
  - Stale counts fixed (411 → 413 tests in the outline and the architecture doc).
  - `docs/screenshots/README.md` gained phase-13 and readme sections.
- ✅ **Final decisions (user, 2026-12-05):** report approved; university name removed; MIT license; no Safari test.
  - **Name removed (K75):** `HubZone` letters `UMASS BOSTON` → **`CLOUD CAMPUS`**. It has the same 69-cell width,
    so the plinth, collider and layout are unchanged. The pixel font gains C, D, L and P and drops the unused B, T
    and N. "UMass Boston Plaza" → **"Beacon Plaza"** on the sign, the tutorial step and the map label. Credits:
    "An original, fictional waterfront campus designed for this game." Comments, tests (`pixelLetters`, `signage`,
    `t11faccept`, `t13readme`) and the living docs were updated (CLAUDE.md character-art rule, GAME_DESIGN §6.1/§10.1,
    DESIGN_SYSTEM §5b/§8, ARCHITECTURE concept map, USABILITY_TEST_PROTOCOL, README, capstone docs, release notes).
    Dated history and evidence images were left as they were.
  - **License:** `LICENSE` (MIT, © 2026 The1keyy, the name already on every commit). `package.json` has
    `"license": "MIT"` and version 1.0.0. README has a license badge and section; the release notes have a
    license line.
  - **Safari:** not tested by decision. The report, checklist, overview and release notes say so.
  - **Re-verified on the release build:**
    - Unit tests 413/413.
    - Browser suites, all with 0 console warnings: t11faccept 33/33, t11fmap 13/13, t11freg 12/12, t11gworld
      43/43, t13panels 15/15, t13browsers chrome 16/16.
    - Hub draw calls 135, unchanged: the letters stay in the static batch.
    - That smoke test read 30 FPS because the Mac was on battery at 17 %; a blank page also ran at 30 FPS (the
      K73/K77 pattern). The 60 FPS results above (AC and battery-LPM-off) are unaffected: the change adds no
      draw calls and only reshapes merged boxes.
    - README screenshots re-captured (`t13readme`): the hero shows CLOUD CAMPUS, the map shows Beacon Plaza.
- ✅ **13.12 Release v1.0.0 (2026-12-05, approved by the user):**
  - **Merge:** `phase-13/release` → `main` as merge commit `d1feee2`. Eleven add/add conflicts, all from the
    docs-only README commit `3eda4ba`, which held older copies of the same files. They were resolved to the
    release branch's versions, and the merged tree is identical to `phase-13/release`. Unit tests 413/413.
  - **Deploy cleanup:** the workflow now triggers on `main` only, and the `phase-13/release` branch policy was
    removed from the github-pages environment, which allows `main` only again.
  - **Deploy from `main`:** run 47514264787 succeeded (tests, build, deploy).
  - **Live check:** `t13deployed` 13/13 with 0 warnings on the live URL. The live bundle contains "CLOUD CAMPUS"
    and "Beacon Plaza" and no university name. Screenshots are in `phase-13/deployed-v1.0.0/`; the 13.9 ones are
    kept.
  - **Tag and release:** annotated tag `v1.0.0` and a GitHub release with `docs/RELEASE_NOTES_v1.0.0.md`, its links
    made absolute for the release page.
- (History) **13.12 as first prepared on 2026-12-04:** The notes are in `docs/RELEASE_NOTES_v1.0.0.md`. No tag and
  no GitHub release exist. Both wait for the user's approval of the final report. Proposed steps after approval:
  1. Merge `phase-13/release` into `main`: a merge commit, because `main` has the README commit `3eda4ba`; clean.
  2. Remove the temporary branch trigger and the environment branch policy.
  3. Push; the deploy runs from `main`.
  4. `git tag -a v1.0.0`, push the tag, and `gh release create v1.0.0 --notes-file docs/RELEASE_NOTES_v1.0.0.md`.

## Known issues and limitations

| ID | Issue | Severity | Status / planned fix |
|---|---|---|---|
| K1 | Vite template boilerplate present | Low | ✅ Fixed in 1.1 |
| K2 | No `test` script | Low | ✅ Fixed in 1.4 |
| K3 | No git remote, so there is no off-machine backup | Medium | ✅ Resolved: GitHub remote `The1keyy/fouye` (pushed; public since 2026-12-04) |
| K4 | Template CSS `color-scheme: light dark` | Low | ✅ Fixed in 1.1 |
| K5 | Browser verification so far is **headless Chrome only** (Apple M2). Firefox, Safari, Edge untested | Medium | Mostly resolved 13.7: Chrome, Edge and Firefox pass 16/16 (scripted); **Safari untested** (needs "Allow remote automation"); no human tests in other browsers. **2026-12-05:** the user decided a Safari test is not needed for v1.0.0 |
| K6 | Headless Chrome caps at 60 FPS, so real performance headroom is unknown | Low | Re-measure on a real display; profiling pass in 12.1 |
| K7 | DPR watcher (moving the window to a monitor with a different pixel density) not exercised on real hardware; only the DPR-3 cap was verified | Low | Manual check if you have two monitors |
| K8 | `DevTestScene` is temporary placeholder content | — | Removed in Phase 4 (4.2–4.6) |
| K9 | Stats panel's first reading (~1 s) includes page startup, so it shows low FPS briefly | Cosmetic | Expected behavior of Stats |
| K10 | Debug grid lines are faint against the lighter test ground | Cosmetic (debug only) | Revisit when the Phase 4 palette exists |
| K11 | No collision yet | ✅ Fixed in Phase 3 (3.2, 3.6) |  |
| K12 | Keyboard + captured mouse *at the same time* can't be automated (headless Chrome drops pointer lock on synthetic keys) | Test gap (smaller since 2.9: the mouse is now optional) | Manual check |
| K13 | The character's front is darker than its back: the test sun shines from behind the default camera, and there's no environment lighting yet | Cosmetic | Phase 4 lighting (4.3) and an environment map |
| K14 | Shadow edges may shimmer slightly while walking (the shadow frustum follows the player without texel snapping) | Cosmetic | Phase 4 (4.3) |
| K15 | After pressing Esc, Chrome blocks re-capturing the mouse for about 1 s (browser security rule); a click during that window does nothing (logged at `debug` level) | Browser behavior | ✅ Mitigated in 5.4: Esc now opens the pause menu, so the player clicks Resume first |
| K16 | Movement keys work even while the mouse isn't captured | ✅ By design since 2.9 (keyboard-first; mouse optional) | ✅ Gated by game state since 5.3 (off in menus/pause/panels) |
| K17 | `ControlsHint` is a temporary overlay | — | ✅ Deleted in 5.5; replaced by the Controls guide (5.3) and HUD (5.5) |
| K18 | Bound but not yet implemented: `W` `E` `A` `S` `D` `F`, `Tab`, `M` mute (jump ✅ 3.4, `Esc` pause ✅ 5.4). Pressing them does nothing yet; the Controls guide marks them "coming soon" | Expected | ✅ All bound actions implemented (Phases 6–12); `available: true` for every control |
| K19 | Some keyboards can't register certain 4+ simultaneous keys (hardware rollover/ghosting), e.g. `↑`+`←`+`Shift`+`Q`+`E` | Hardware limit | Documented in GAME_DESIGN §4.5; layout keeps the common combos to ≤ 3 keys per hand |
| K20 | In Chrome, the `Esc` keydown that exits pointer lock may not reach the page | Browser behavior | ✅ 5.4 also pauses on pointer-lock loss during play (verified) |
| K21 | Colliders are axis-aligned: rotated hexagonal pillars use square boxes (small gaps or overhangs of ≤ 0.1 m near corners); the spinning cube uses a rotation-covering box (~0.3 m larger than the cube when its faces are axis-aligned) | Low (approximation by design) | Phase 4 props can add several boxes per shape where it matters |
| K22 | Camera collision uses a single ray (no sphere cast): when the camera passes a thin edge diagonally, a corner can briefly clip the near plane | Low | ✅ Improved in 11G.10 (G18): a second, parallel waist ray; line of sight to the body kept at every vault arrival |
| K23 | Step-up onto ≤ 0.3 m ledges is instant (a 1-frame height snap) | Cosmetic | Could smooth the model's visual height in Phase 12 |
| K24 | No slopes/ramps: ground is flat boxes only | By design for the low-poly world | Add ramp support only if Phase 4 layout needs it |
| K25 | Face dim at gameplay distance | ✅ Fixed in Phase 4 (lighting rig + scene-wide IBL) | |
| K26 | Gold had no metallic sheen | ✅ Fixed in 3.10 (metalness 1 + PMREM reflections) | |
| K27 | Dog uses steering, not path-finding: it can get pinned behind large obstacles | Low | ✅ Improved in 11G.4 (G16): stuck detection on real displacement + a lag check (> 6 m behind and not closing → rejoins beside you); worst lag 4.9 m at 60 FPS. Path-finding still not used (by design) |
| K28 | Dog can't jump: if the player jumps onto a platform, Byte waits below (or teleports when > 16 m) | By design (v1) | Could add a hop for ≤ 1 m ledges |
| K29 | The dog's gaits use sine-swing legs (no IK), so paws slide slightly at some speeds | Cosmetic | Could reuse the player's planted-foot approach |
| K31 | Pendant states can only be previewed (debug panel / events) until the simulations exist | Expected | ✅ Emitters wired (7.3, 8.3, 9.4, Phase 10) |
| K32 | Tattoo ink is near-black on deep skin: realistic, but subtle at a distance | By design | Could add a faint lighter outline or raise contrast if playtesters can't see them |
| K33 | Twists and bandana tails sway as one group (single hair bone) | Cosmetic | Per-strand bones would cost draw calls; acceptable for now |
| K34 | Some collar links sit inside the dog's neck on the underside | Cosmetic | Hidden in normal views |
| K30 | Temporary test scene | ✅ Removed in Phase 4 | |
| K35 | Draw calls peak at ~120 of 150 (characters ~45 + shadows + bloom passes + world) | Watch | ✅ Within budget: 92–137 of 150 in every preset (13.1 / 11G.10) |
| K36 | Colliders are boxes: the hexagonal pedestals/silos and round terminals use inscribed squares (small corner gaps) | Low | Acceptable at walking scale |
| K37 | Stars are procedural (hashed) and don't twinkle over time | Cosmetic | Could animate in the shader |
| K38 | Gateway path strip + cable read as strong yellow lines near the spawn | Cosmetic | ✅ Fixed in 5.5 (gateway glow 1.35 → 0.95) |
| K39 | In `?debug`, the Stats panel (top left) overlaps the HUD objectives box | Cosmetic (debug only) | Accepted (debug only; `?debug` is not part of the release) |
| K40 | Phase 5 UI verified in headless Chrome only; real-monitor checks of pointer lock + pause, and screen-reader announcements, not done | Test gap | Partly open: scripted checks only (13.7); real-monitor pointer lock and screen-reader use still need a person |
| K41 | Glossary panel is a placeholder; Challenges are listed but locked | Expected | ✅ Glossary filled in 6.3 (unlocked terms); levels in Phase 10 |
| K42 | Changing quality to Low/High takes effect immediately but the shadow map is re-allocated (a one-frame hitch) | Cosmetic | Acceptable for a settings change |
| K43 | Shader warm-up pre-compiles scene materials only; shadow-depth and bloom programs may still compile on the first rendered frame (not measured) | Low | ✅ Measured: no first-use stutter visible in 11G.7 / 13.1 frame p99 (16.8 ms everywhere) |
| K44 | Bloom flashed on/off every ~4.8 s (breathing neon straddled a hard bloom threshold; whole-frame haze at the peak) — Phase 4 bug, found in 6.1 | Medium (visual) | ✅ Fixed in 6.1: soft-knee bright-pass (`smoothWidth`), lower strength |
| K45 | (Could, 6.1) Byte doesn't turn toward / sniff the highlighted interactable | Cosmetic | Optional polish (Phase 12) |
| K46 | Infrastructure on/off state isn't saved: a reload brings every component back online | By design (sandbox) | Revisit if challenges need it (Phase 10) |
| K47 | The `failed` state is reachable only from the debug panel until simulations cause failures | Expected | ✅ Failures driven by Level 1 and the sandbox (E) |
| K48 | Optional one-question check per terminal (GAME_DESIGN §7, Could) not implemented | Could | Phase 12 if time allows |
| K49 | Standing in the server aisle, the target ring surrounds the player (the servers' interaction spot is the aisle) | Cosmetic | ✅ Fixed in 7.3 (one server per rack row, used at the row's end) |
| K50 | Packets are an abstraction: one packet ≈ 150 requests, ~9 m/s; responses don't wait for their database reply | By design (readability) | Documented in the legend and §5.5 |
| K51 | Turning a server off loses the packets already on its own cable (≤ ~1.3 s of travel); new traffic reroutes at once | By design (realistic) | Shown as red bursts; card explains |
| K52 | Network-view labels don't avoid each other: far-away labels can overlap (e.g. the four servers seen from the hub) | Cosmetic | Labels shrink/fade with distance; could add simple overlap culling (Phase 12) |
| K53 | The gateway cable passes ~1.2 m from the spawn point, so the pendant shows 'traffic' (blue) right away | Expected | Matches the 7.3 rule; tune `pendantRange` if it feels too frequent |
| K54 | The sandbox Security Console (S) is a placeholder; the Tab objectives action is Phase 10 (the first-steps list is shown without Tab) | Expected | ✅ Security Console and Tab objectives built (Phases 8–10) |
| K55 | In `?debug`, the Stats panel overlaps the first-steps box (top left) — same as K39 | Cosmetic (debug only) | Accepted (debug only), same as K39 |
| K56 | Firewall sources are named groups (Internet / Admin office / Known-bad range), not IP ranges (CIDR); replies are stateful; rules are ordered first-match | By design (simplification, stated in the console) | — |
| K57 | The firewall protects only the protected app (east); web traffic to the load balancer doesn't cross the gate | By design (layout) | Level 2 (Phase 10) uses the same gate |
| K58 | With legitimate traffic flowing, the gate field is green much of the time even when attacks also get through; the red pendant/toast and the console scores carry the warning | Expected | Could add a persistent red tint while breaches are recent (Phase 12) |
| K59 | The Security Console's Identity tab is disabled until Phase 9; the Level 2 waves/stars are Phase 10 | Expected | ✅ Identity tab (Phase 9) and Level 2 waves/stars (Phase 10) built |
| K60 | On short screens (≤ 720 px tall) the console body scrolls a few lines (footer always visible) | Cosmetic | — |
| K61 | Team avatars walk fixed waypoint paths and pass through the player and the dog (no character collision) | Low | Fine for ambient NPCs; revisit if it bothers playtesters (11G) |
| K62 | IAM is simplified: trailing `*` wildcards only; no conditions, groups, permission boundaries or temporary sessions | By design (stated in the console) | — |
| K63 | Name tags can overlap when two avatars stand at the same door | Cosmetic (sev 1) | ✅ Fixed in 11B.3 (`labelLayout.js`: stack or hide; HUD panels as obstacles) |
| K64 | The team only tries the doors its jobs need, so denials appear only after the player removes a needed policy, adds `NoDatabase`, or runs an access test | By design (sandbox) | ✅ Breach drill built in Level 3 (Phase 10) |
| K65 | Level 3 "stolen Intern credentials" breach and the Challenge-mode wiring of the consoles are not built | Deferred | ✅ Built in Phase 10 |
| K66 | The IAM Terminal plate partly hides the centre vault door when seen from directly behind the terminal | Cosmetic | Accepted (cosmetic, 13.6): mitigated in 11G.4 / 11G.10; `t11gworld` keeps the player in view at all 14 arrivals incl. the vaults (43/43 on the release build) |
| K67 | Directory and exit-sign back faces are close-reading panels: rows are 9 px tall at 15 m (17 px at 8 m); titles of all other signs ≥ 13 px at 15 m | By design | Full map on N (11F) for far-away overview |
| K68 | Sign atlas runs at 0.76 scale (titles ≈ 44 px in a 2048² texture): crisp at gameplay distance, slightly soft when the camera is within ~2 m of a sign | Cosmetic | Second atlas page (+1 draw call) only if 11G testing asks for it |
| K69 | Walking under an overhead sign briefly pulls the camera in (it now stops in front of the panel instead of seeing through it) | By design | Smoothed by 11D camera comfort work |
| K71 | Headless Chrome occasionally hangs a test script (seen once in t11dviews; no CPU use, did not reproduce) | Test environment | 11G.4: failed runs also left headless Chromes rendering for hours (throttling later runs) → `cdp.mjs` now kills Chrome on exit, crash or signal; no orphans since |
| K72 | Settings has no FOV slider or invert-X option (not in the 11D brief) | Low | Revisit after 11G usability testing |
| K73 | Late regression FPS readings were 30 because the Mac switched to battery + Low Power Mode mid-run (a blank page also ran at 30 FPS) | Environment | ✅ Confirmed 2026-12-04: on AC every zone runs 60 FPS (t11faccept). Measure performance on AC only |
| K74 | From directly at the spawn, the Beacon's lantern and cloud sit just above the default view (the fins and UMASS BOSTON fill it); T or V shows the top | Cosmetic | Revisit in 11G usability testing |
| K75 | UMASS BOSTON lettering: user-approved exception; check the university's name guidelines before any public release (no seal or logo copied) | Licensing | **Resolved 2026-12-05 — removed at the user's decision:** the monument reads CLOUD CAMPUS, the hub is Beacon Plaza, the credits call the campus fictional; the game, README, capstone docs, release notes and living design docs name no real institution. Dated history (this log, finished TASKS items, the 11E/11C audit rows and evidence screenshots) is kept unchanged as the record |
| K76 | At 1280×720 the docked inspect card's bottom edge (Close row) overlaps the help strip | Cosmetic | ✅ Fixed in 11G.8: the gameplay key strip hides while any panel is open (`data-panel-open`; its keys don't apply then) |
| K70 | The acceptance walkthrough turns the camera programmatically toward the next chevron (as a player would with Q/R or the mouse); key timing of a real human isn't simulated | Test limitation | Human usability sessions in 11G |
| K77 | High preset (pixel ratio 2) on **battery with Low Power Mode**: 47–60 FPS at the vaults and overview (GPU fill rate; CPU ≤ 5 ms) | Environment | Environment (13.6): on AC 60 FPS in all 21 preset × location runs (11G.10, 2026-12-04); on battery without Low Power Mode also 60 (13.1) |
| K78 | Browser scripts used to overwrite the committed evidence screenshots on every run (phase-11f) | Test hygiene | ✅ Fixed in 11G.8: `cdp.evidence()` writes into `docs/` only with `FOUYE_SHOTS=1`, otherwise to a temp folder |
| K79 | t11faccept pressed A + S while the player was still decelerating after a guided walk (the wrong-key hint is for standing players) → intermittent failure | Flaky check | ✅ Fixed in 11G.4: waits until speed < 0.05 |
| K82 | No one has listened to the Phase 12 audio yet: every audio result is automated (state, event counts, offline renders, analyser levels). Loudness balance, pleasantness and fatigue (e.g. Byte's paw taps, packet ticks during long waves) are unverified | Medium | **Open — needs a person** (13.6): listening protocol in `docs/AUDIO.md` §7; no listening results exist |
| K83 | Headless Chrome reports an AudioContext as `running` ~1 s before its clock starts (`currentTime` 0), so gains read 0 right after the first gesture | Info (test environment) | Info (test environment), 13.6: no game impact |
| K84 | M works only during play (Free Roam, missions): in menus and panels gameplay keys are disabled by design (CLAUDE.md panel rule) | Low (by design) | Accepted by design (13.6) |
| K85 | At 125 % / 150 % text the Settings card scrolls (it fits 1280×720 only at 100 %; with four columns since Phase 12) | Low | Accepted, low (13.6): Settings scrolls only at 125/150 % text; all controls keyboard-reachable |
| K87 | Results star chimes played before the stars were on screen (timed from the mission end, the screen opens 1.6 s later) | Low (game feel) | **Fixed 13.4** (`challenge:results`, shared `STAR_REVEAL`) |
| K88 | `t12audio` M6 / D5 could fail by chance (random bark; Byte still walking) | Info (test) | **Fixed 13.4** (rule-based M6, Byte placed before D5); 48/48 twice |
| K86 | Glossary and activity log could not be scrolled with the keyboard (only Back was reachable) | Medium (accessibility) | **Fixed 13.5** (`scrollRegion`, `t13panels` 15/15) |
| K81 | Elements hidden with the `hidden` attribute stayed visible when their class sets `display`: Free Roam pause menu listed Restart/Exit mission; failed results listed Next mission; the Level 3 console showed the "Least privilege" solution preset; the IAM "effective permissions" grid showed while its toggle said "Show" (pre-existing since Phase 9) | Medium | **Fixed** (Phase 10): global `[hidden] { display: none !important }` in `base.css`; an in-browser audit of 11 screens showed it changes only these intended-hidden elements; asserted by `t10challenge` |
| K80 | `npm run build` prints Vite's advisory that a chunk is > 500 kB | Low | **Investigated 13.2:** the chunk is now the three.js vendor build only (587 kB, 147 kB gzip), split from the game code for caching; lazy loading game modules would save ≤ 8 % of the first download with no measurable load-time gain → advisory accepted |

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
| 2026-12-01 | Collision resolved inside `PlayerController` via `CollisionWorld.moveCharacter` | Animator and camera see a collision-free position in the same frame; controller stays testable with a fake or real world |
| 2026-12-01 | Exact `½·a·dt²` vertical integration | Jump height must not depend on frame rate (Euler lost 2–10%) |
| 2026-12-01 | Gravity 22 m/s², 1.2 m jump designed by *height* | Snappy game feel; levels can rely on "1 m ledges are jumpable" |
| 2026-12-01 | Coyote time + jump buffer | Standard forgiveness windows; tiny code, big feel improvement |
| 2026-12-01 | Animation split into `CharacterAnimator` (user requirement: separate rendering/animation/input/movement) | Model reusable for NPCs with other logic; animation testable on its own |
| 2026-12-01 | Blend animation *targets* before IK (not joint angles) | Every blended pose stays valid (feet never through the floor) |
| 2026-12-01 | Collider debug view as one merged `LineSegments` | 1 draw call instead of one `Box3Helper` per box |
| 2026-12-01 | Invisible bounds don't block the camera (`blocksCamera: false`) | Otherwise the camera would push in at the map edge with nothing visible in the way |
| 2026-12-01 | **Player redesign: young Black streetwear cloud engineer with dreadlocks** (user decision) | Strong, memorable identity; respectful, school-appropriate representation; keeps the neon accent tie-in |
| 2026-12-01 | Redesign implemented as Task 3.8 on the **same bone rig** | All gait/jump/landing animation and tests carry over unchanged; numbering preserved |
| 2026-12-01 | **Dog companion "Byte"** (user decision; name is a placeholder) as Task 3.9, in `src/companion/` | Same separation as the player; logic unit-testable; can be disabled via `config.companion.enabled` |
| 2026-12-01 | Shared procedural kit `utils/lowpoly.js` | Player, dog and future NPCs share bake/merge/primitives instead of duplicating code |
| 2026-12-01 | Separate glossier "skin" material for the head | Dark skin under dim, cool light needs specular highlights to show facial structure |
| 2026-12-01 | Dog's expression designed friendly (raised inner brows, tongue out, wagging) | Loyal and warm, not intimidating; avoids breed stereotypes |
| 2026-12-01 | Steering ("arrive" + separation) instead of path-finding for the dog | Tiny, smooth, frame-rate independent; collision sliding + teleport cover the edge cases |
| 2026-12-01 | **Premium redesign (user decision):** athletic shirtless tattooed engineer, barrel twists + red bandana, black cargo, black/red sneakers, gold Cuban chain, cloud-shield-keyhole pendant | Distinctive identity; respectful, school-appropriate; supersedes the 3.8 hoodie look (Task 3.10, same rig) |
| 2026-12-01 | Sculpted surfaces (`sculpt`) instead of stacked primitives | User asked to avoid a "collection of cubes"; one smooth mesh per part with clean UVs for tattoos |
| 2026-12-01 | Procedural tattoo atlas (software rasterizer → DataTexture) instead of image files | No asset pipeline or licensing; works in Node tests; one material for skin + tattoos + bandana |
| 2026-12-01 | Reflection map per metal material now (not `scene.environment`) | Metals need IBL to look like gold; per-material keeps the rest of the scene unchanged until Phase 4 |
| 2026-12-01 | Pendant states driven only by the `security:indicator` event | Decouples simulations from the character; the event contract is documented before the emitters exist |
| 2026-12-01 | Player budget raised to ≤ 18k triangles, dog ≤ 7k | Smooth anatomy, real chain links and an extruded pendant; still ~16% of the per-frame triangle budget incl. shadows; 60 FPS measured |
| 2026-12-01 | Dog gait blend trot → gallop by per-leg phase offsets | One oscillator system covers both gaits with a smooth transition |
| 2026-12-01 | Static batching of all scenery (merge per material) | 525 parts → 8 draw calls; the main reason the world fits the draw-call budget |
| 2026-12-01 | Texel-snapped following shadow map (36 m area, 2048²) | Sharp, shimmer-free shadows around the player instead of a blurry map over 120 m |
| 2026-12-01 | Scene-wide IBL (`scene.environment` at 0.3) from the same PMREM map as the metals | Soft ambient + highlights on every PBR surface; fixed the dark faces (K25) at no extra cost |
| 2026-12-01 | Glow materials are unlit HDR colors (×1.35) + bloom threshold 0.92 | Neon reads as glowing without washing out the night scene |
| 2026-12-01 | Dog stuck recovery = reappear in slot after 1.5 s of no progress | Simple and robust with steering-only movement; never fires during normal following (tested) |
| 2026-12-01 | Game states as a whitelisted `StateMachine` owned by `modes/GameFlow.js`; systems gated by predicates (`living`, `gameplay`) at registration | Pausing = not ticking: no per-system `paused` flags, nothing drifts, and later states (CHALLENGE, RESULTS) are one table entry each |
| 2026-12-01 | Opening a panel inside play is an overlay, not a state; only Esc / pointer-lock loss pauses | Consoles (Phases 8–9) must keep the simulation running behind them (ARCHITECTURE §4.2) |
| 2026-12-01 | Player and dog keep animating in the MENU (idle) behind the menu | The menu's orbiting camera shows a living campus; costs nothing extra |
| 2026-12-01 | HTML/CSS panels with native `<button>`s + `role="dialog"` and arrow-key focus | Keyboard and screen-reader support for free; no WebGL UI |
| 2026-12-01 | Settings persisted in one versioned `localStorage` key `fouye:v1`, validated against a schema, never throwing | Corrupt or old saves can't stop the game from starting |
| 2026-12-01 | Three quality presets instead of individual graphics toggles | Simple for players; each preset changes the four most expensive knobs (pixel ratio, bloom, shadow map, particles) |
| 2026-12-01 | Loading screen markup + critical CSS inlined in `index.html`; shaders pre-compiled with `compileAsync` during BOOT | Visible from the first paint; the first-frame shader-compile hitch moves behind the loading screen |
| 2026-12-02 | Interaction targeting = distance to the object's edge + dot-product facing test (+ screen-side test), not ray picking | Keyboard-first: the character, not a cursor, approaches things; cheap, forgiving, works without a mouse |
| 2026-12-02 | One shared highlight rig (HDR ring + marker) instead of brightening each prop's material | Props are static-batched; un-merging terminals would add ~16 draw calls |
| 2026-12-02 | InteractionSystem only emits events (`interact:use`, …); terminals/resources handle them | The system stays generic; Phase 8–9 consoles plug in the same way |
| 2026-12-02 | Soft-knee bloom threshold (`smoothWidth` 0.6) | Pulsing glow modulates bloom smoothly instead of switching it on/off |
| 2026-12-02 | Team avatars are lightweight instanced figures, not recolored `CharacterModel` copies (TASKS 9.3 wording) | Four sculpted player models would add ~150 draw calls with shadows (budget 150) and clone the player's signature look; the instanced rig costs 10 calls for the whole team |
| 2026-12-02 | **Roadmap confirmed:** 11A–11G → Phase 10 Challenge Mode → Phase 12 Audio (renumbered from 11) → Phase 13 final optimization/testing/deployment (absorbs old 12 polish) | Removes the numbering conflict: "11" now means only the UI/UX milestones |
| 2026-12-02 | **Approved keys** Z/X zoom, T/G tilt, V overview, N full map (built in 11D/11F) | Keyboard-first camera and map control; arrows/Space/QWER/ASDF unchanged; no WASD movement |
| 2026-12-02 | **Hub = futuristic UMass Boston interpretation** (11E): Beacon-inspired blue monument with the floating cloud, "UMass Boston" lettering (user-approved exception to no-real-brands), circular plaza, signage | Central navigation landmark; references recorded in TASKS 11E |
| 2026-12-02 | **Roadmap revised (user decision):** finish 8 → 9, defer "Phase 10", then 11A UI/UX audit + design system, 11B interface redesign, 11C arrows/signage/waypoints, 11D camera zoom/movement/comfort, 11E UMass Boston-inspired plaza + blue monument + landscape, 11F minimap/onboarding/accessibility, 11G usability testing + polish, return to Phase 10 when approved, Phase 12 final testing/deployment/submission | Open question recorded in TASKS.md: the user called Phase 10 "Sound and Audio", but TASKS numbers Challenge Mode as 10 and Audio as 11 — both treated as deferred until confirmed |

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

### 2026-12-01 — Session 4 (Phase 3)
- Verified Phase 2, committed it (`66510f2`), created `phase-3/collision`.
- Completed Tasks 3.1–3.7, plus the Phase 3 character requirements (animator split, jump/landing
  animation, cloud-engineer details). Existing numbering preserved.
- Testing note: the user's own dev server (port 5173) kept running; tests used a separate server
  on port 5199 (`--bypass-lock`) and `vite preview` on 5198.
- Character direction update (user request): implemented Task 3.8 (player redesign) and Task 3.9 (dog
  companion v1) within Phase 3, since character work belongs to this phase; future companion
  reactions added as optional tasks in Phases 6, 10, 11.
- Premium character direction (user request): Task 3.10 (sculpted redesign, tattoos, signature
  security pendant) and Task 3.11 (dog refinement: idle/walk/run, path clearing). Pendant emitters
  scheduled in 7.3, 8.3, 9.4, 10.1.
### 2026-12-01 — Sessions 5–6 (Phase 4)
- Phase 3 committed and pushed to GitHub (private). Phase 4 started on `phase-4/world`; interrupted by
  the usage limit after 4.5; resumed after verifying each file, completed 4.6–4.9.
- **Next:** wait for user approval → Phase 5, Task 5.1.

### 2026-12-01 — Sessions 7–8 (Phase 5)
- Phase 4 verified, committed and pushed (`6abd48d`); Phase 5 on `phase-5/game-flow`. Context limit
  reached after 5.6 code; resumed from the tracker, verified 5.6 in the browser, completed 5.7–5.8.
- Regression harness updated for the menu (scripts enter Free Roam with Enter, like a player) and the
  HUD (the deleted `.controls-hint` selectors now point at `.hud`).
- Phase 5 approved 2026-12-02 ("commit … and begin Phase 6").
