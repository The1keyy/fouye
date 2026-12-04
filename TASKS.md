# FOUYE — Development Tasks

**How to use:** Work top to bottom, one task at a time. A task is complete only when every
acceptance criterion (AC) holds **and** the definition of done in `CLAUDE.md` is met. Tick
`[x]` when done and log it in `PROGRESS.md`. Stop for approval at the end of each phase.

**Milestones**
- 🟢 **M1 — Walkable world** (end of Phase 4): the character explores a lit, collidable campus.
- 🟡 **M2 — Playable Free Roam / MVP** (end of Phase 7): menu, HUD, interactables, live traffic.
- 🟠 **M3 — Feature complete** (end of Phase 10): firewall, IAM, all 3 challenge levels.
- 🔵 **M4 — Submission ready** (end of Phase 13): redesigned UI (11A–11G), challenge levels (10), audio (12), optimized, deployed, documented.

Effort estimates are in **sessions** (about 2–3 hours of focused work each).

### Roadmap (user decisions 2026-12-02, confirmed)
Order from here: **Phase 11A–11G (UI/UX redesign) → Phase 10 (Challenge Mode) → Phase 12 (Audio) → Phase 13
(final optimization, testing, deployment, submission).** Phases 10 and 12 are **deferred, not started, not complete**.

| Phase | Content | Status |
|---|---|---|
| 11A | UI/UX audit and design system | ✅ |
| 11B | Professional interface redesign | approved, in progress |
| 11C | Navigation, signage and wayfinding | done (committed `3f70ec1`) |
| 11D | Camera zoom, tilt, presets, overview, movement, comfort (keys Z/X/T/G/V approved) | done |
| 11E | UMass Boston campus identity: Beacon monument with the floating cloud, plaza, architecture, waterfront | done |
| 11F | Interactive map (minimap + N), tutorial, learning help, accessibility | done (committed `64aa71f`) |
| 11G | Usability testing, optimization and final polish | done (11G.10 gate passed on AC 2026-12-04; merged into main) |
| 10 | Challenge Mode, 3 levels | done (merged into main 2026-12-04) |
| 12 | Audio (formerly numbered 11) | done (merged into main 2026-12-04) |
| 13 | Final optimization, testing, deployment, submission (absorbs the former Phase 12 polish list) | planned |

"Phase 11" now means only the UI/UX redesign milestones 11A–11G; audio is Phase 12.

---

## Phase 0 — Project inspection and planning ✅
- [x] 0.1 Inspect the existing Vite + Three.js project
- [x] 0.2 Create `CLAUDE.md`, `GAME_DESIGN.md`, `ARCHITECTURE.md`, `TASKS.md`, `PROGRESS.md`
- [x] 0.3 User reviews and approves the plan → **gate for Phase 1** (approved 2026-12-01)

---

## Phase 1 — Core engine foundation (≈2 sessions) ✅
Goal: a clean, full-screen Three.js app with a robust loop, resizing, debug tooling, and tests.

- [x] **1.1 Remove the template boilerplate**
  - Delete `counter.js`, `assets/hero.png`, `javascript.svg`, `vite.svg`, and the template CSS
  - Set `index.html` `<title>FOUYE</title>`, add `#app` (canvas host) and `#ui-root`
  - Write a minimal `style.css` reset (full-viewport, no scrollbars, dark background)
  - **AC:** page shows a dark full-window background; no template content remains; build passes
- [x] **1.2 `config.js` + `core/Renderer.js`**
  - WebGLRenderer with sRGB output, ACES tone mapping, shadows enabled, pixel ratio ≤ 2
  - PerspectiveCamera (FOV 60, near 0.1, far 500); window resize handling
  - **AC:** resizing the window never stretches or distorts; no WebGL warnings in the console
- [x] **1.3 `core/Loop.js`**
  - `renderer.setAnimationLoop`, `Clock`, clamped `dt`, ordered updatable registry (add/remove)
  - **AC:** a test cube rotates at the same angular speed at 30 Hz and 144 Hz (frame-rate independent)
- [x] **1.4 `core/EventBus.js` + unit test setup**
  - `on/off/once/emit`; add `"test": "node --test \"tests/**/*.test.js\""` to `package.json`
  - `tests/EventBus.test.js` (+ `tests/Loop.test.js`, added for the 1.3 frame-rate criterion)
  - **AC:** `npm test` runs and passes; unsubscribing works; a handler that throws doesn't break other handlers
- [x] **1.5 `core/Debug.js`** (only with `?debug`)
  - Stats panel, lil-gui folder hook, `AxesHelper`, `GridHelper`, `window.FOUYE = ctx`
  - **AC:** without `?debug`, no debug UI and no debug code runs; with it, the FPS panel and GUI show
- [x] **1.6 `Game.js` + `main.js` composition root**
  - Build `ctx`, create the systems, start the loop; test scene with ground plane + cube + basic light
  - **AC:** the scene renders with a visible shadow from the cube; `ctx` holds every shared service
- [x] **1.7 Phase 1 review:** explain the render pipeline (scene → camera → renderer), color
  spaces, and tone mapping; update the CG concept map
  - **AC:** all definition-of-done checks pass → request approval

---

## Phase 2 — Input, character, and third-person camera (≈3 sessions) ✅
Goal: a low-poly character moves with the arrow keys (keyboard-first layout, see GAME_DESIGN §4);
the camera rotates with Q/R/C, and optionally with the mouse.

- [x] **2.1 `core/Input.js`** (renamed `core/InputManager.js` in 2.9)
  - Key state (`isDown`, `wasPressed`), mouse delta, wheel, pointer-lock request/exit and events
  - Ignores input while a text field is focused (needed later for consoles)
  - **AC:** clicking the canvas locks the pointer; `Esc` releases it; mouse deltas are logged in debug mode
    (shown live in the `Input` lil-gui folder rather than spamming the console)
- [x] **2.2 `utils/math.js`** — `clamp`, `damp`, `dampAngle`, `lerpAngle` + unit tests
  - **AC:** tests cover angle wrap-around (e.g. 350° → 10° turns the short way)
- [x] **2.3 `player/CharacterModel.js`**
  - Hierarchical primitive model (hips, torso, head, emissive visor, arms, legs), shared materials,
    casts shadows; `dispose()`
  - **AC:** the character reads clearly as a figure, is ~1.8 m tall, and faces −Z; triangle count < 2k
- [x] **2.4 `player/ThirdPersonCamera.js`**
  - Spherical orbit (yaw/pitch/distance) around a pivot, pitch clamp, wheel zoom clamp, damping,
    sensitivity from config
  - **AC:** camera orbits smoothly; can't flip over the top; zoom stays within limits
- [x] **2.5 `player/PlayerController.js`**
  - Camera-relative movement (WASD at first, arrow keys since 2.9), acceleration and friction via damping, sprint (Shift), facing via slerp
  - **AC:** W always moves away from the camera; diagonal movement isn't faster; turning is smooth
- [x] **2.6 Procedural animation** — idle bob, and a walk cycle whose phase follows speed
  (implemented with planted-foot targets + analytic two-bone IK; see ARCHITECTURE §5.2)
  - **AC:** legs don't slide visibly at walk and sprint speeds; the character settles to idle on stop
- [x] **2.7 `player/Player.js`** composes the above; register it in `Game`
  - **AC:** the full loop works; with `?debug`, lil-gui tweaks speed and camera distance live
- [x] **2.9 Control layout revision (user request): keyboard-first, two-handed**
  - `InputManager` with a configurable action → keys map (`config.input.bindings`), `isActionDown` /
    `wasActionPressed` / `wasActionReleased` / `actionAxis`, runtime `setBindings`
  - Movement on `↑ ↓ ← →` (camera-relative, normalized diagonals), `Shift` sprint; WASD removed from movement
  - `Q`/`R` smooth keyboard camera rotation (eased turn rate), `C` smooth reset behind the player
  - Mouse look optional (`config.input.mouseLook`); browser defaults blocked for bound keys only while gameplay
    input is enabled; focusing a text field releases keys; blur releases keys
  - All other actions bound now (jump, inspect, interact, network view, security, info, execute,
    objectives, pause, mute) and scheduled in their phases (see ARCHITECTURE §5.2 action map)
  - `content/controls.js` (guide data, key labels, `promptFor`); temporary hint rebuilt from it
  - **AC:** arrows move and WASD don't; held movement + single-press actions work together; Q/R ease
    in/out; C returns behind the player; arrows/Space don't scroll; typing in a field doesn't move the
    player; blur stops movement; docs updated ✅
- [x] **2.8 Phase 2 review:** explain the scene graph, spherical coordinates, damping vs lerp, and
  quaternion slerp; update the concept map → request approval

---

## Phase 3 — Collision detection (≈2 sessions) ✅
Goal: the player can't walk through solid objects and slides along walls.

- [x] **3.1 `physics/collide.js`** (pure math)
  - `circleVsAABB(center, r, box) → {hit, normal, depth}`; `rayVsAABB(origin, dir, box) → t | null`
  - `tests/collide.test.js` covering edges, corners, inside-box, and misses
  - **AC:** all tests pass
- [x] **3.2 `physics/CollisionWorld.js`**
  - `addBox(box3, tag)`, `addFromObject(object3D)`, `remove`, `resolveCircle(pos, r, yMin, yMax)`,
    sub-stepping for large moves
  - **AC:** the player stops at walls and slides along them; no tunneling at sprint speed with
    dt = 0.1
- [x] **3.3 Debug collider visualization** (wireframes under `?debug`; implemented as one merged `LineSegments`
  instead of one `Box3Helper` per box: 1 draw call)
  - **AC:** wireframes match the visible geometry
- [x] **3.4 Gravity, ground, and jump on `Space` (`jump` action; Should tier)**
  - **AC:** jumping lands back on y = 0; no double-jump unless designed; can land on top of low boxes;
    one jump per `Space` press (`wasActionPressed`); set `available: true` for jump in `content/controls.js`
  - Also delivered here (Phase 3 character requirements): animation split into `player/CharacterAnimator.js`
    (CharacterModel is rendering-only), airborne/jump pose and landing dip, cloud-engineer model details,
    coyote time + jump buffer, exact frame-rate-independent jump arc
- [x] **3.5 Camera collision (Should tier)** — ray from the pivot to the camera shortens the distance
  - **AC:** backing into a wall never puts the camera inside it
- [x] **3.6 World bounds** — invisible walls at the platform edge
  - **AC:** the player can't fall off the map
- [x] **3.8 Player character redesign (user request): streetwear cloud engineer**
  - Young Black man with dreadlocks and a visible face (eyes, brows, nose, lips, ears); oversized
    hoodie over a white tee, low-slung cargo pants, chunky high-top sneakers with glowing soles, gold
    chain/watch/loc cuffs, glowing smart band; same bone rig + `hair` and `eyes` bones
  - Shared procedural kit `utils/lowpoly.js`; skin material for the head; loc sway (spring) + blink
  - **AC:** < 2,000 triangles; feet at y = 0; faces −Z; face readable in close-up; all gait/jump tests
    still pass; screenshots front / ¾ / face / walk ✅
- [x] **3.9 Dog companion v1 (user request): "Byte"**
  - `companion/` DogModel (stocky street dog, old chain collar, glowing cloud tag), DogAnimator
    (trot, sit, wag, ears, panting, head turn), DogController (arrive steering, personal space,
    collision, sit, catch-up), Companion; `config.companion`
  - **AC:** follows walking and sprinting player; settles near the slot without jitter; never crowds
    the player; blocked by walls; sits when idle; catches up when far; < 1,200 triangles; 60 FPS ✅
- [x] **3.10 Premium streetwear redesign + signature pendant (user request)**
  - Sculpting kit (`sculpt`, `sculptLimb`, `ellipsoid`, `twistStrand`, atlas `uvRect`, `attachParts`)
  - Athletic shirtless body, detailed sculpted face, barrel twists + red bandana, procedural tattoo atlas,
    sagging black cargo pants, black/red high-tops, thick gold Cuban chain + bracelet (reflective gold)
  - `SecurityPendant`: extruded gold cloud + shield + keyhole; states idle/secure/traffic/threat
    (emissive), `security:indicator` event, debug preview; swing physics in the animator
  - **AC:** recognizable pendant at gameplay distance; swing on move/jump/turn; correct state colors;
    ≤ 18k triangles; all movement/animation tests still pass; 60 FPS ✅
- [x] **3.11 Companion refinement (user request)**
  - Sculpted muscular dog, vintage metal chain collar; idle / walk (trot) / run (gallop) animations;
    path clearing so it never obstructs the player
  - **AC:** follows at a natural distance, never overlaps the player's path; gallop at run speed; ≤ 7k triangles ✅
- [x] **3.7 Phase 3 review:** explain AABBs, the minimum translation vector, tunneling, and ray
  casting → request approval

---

## Phase 4 — World building, lighting, and shadows (≈4 sessions) 🟢 M1 ✅ (awaiting approval)
Goal: the Cloud Campus looks futuristic and low-poly, with dynamic lighting.

- [x] **4.1 `world/materials.js`** — shared flat-shaded palette plus zone accent emissives
  - **AC:** every mesh uses palette materials; no duplicate materials in `renderer.info`
- [x] **4.2 `world/Environment.js`** — floating platform, gradient sky dome (shader or vertex colors),
  exponential fog, `Points` data-dust particles
  - **AC:** the horizon fades smoothly into fog; particles drift; ≤ 3 draw calls for the environment
- [x] **4.3 `world/Lighting.js`** — hemisphere fill, directional key light with a tight shadow
  frustum following the player, tuned shadow bias, landmark point lights, pulsing emissives
  - **AC:** no shadow acne or peter-panning; shadows stay sharp around the player anywhere on the map
- [x] **4.4 `world/props/`** (`WorldKit.js` + `infrastructure.js`) — factories: ServerRack (instanced), Cable (tube along a curve),
  Terminal, VaultDoor, Gate, Tower, Railing; each registers its own colliders
  - **AC:** each prop can be placed with one call and appears in the debug collider view
- [x] **4.5 `world/zones/`** — Hub, Compute, Security, Identity per the GAME_DESIGN layout
  - **AC:** walking hub → each zone takes ≤ 20 s; each zone is recognizable by color and landmark
- [x] **4.6 `world/World.js`** — builds the zones and exposes anchors (node positions for traffic,
  interactable spots)
  - **AC:** ≤ 150 draw calls and 60 FPS on the target machine with `?debug`
- [x] **4.7 Bloom post-processing (Should tier)** — `EffectComposer` + `UnrealBloomPass` + `OutputPass`,
  disabled on Low quality
  - **AC:** neon accents glow without washing out the scene; FPS drop ≤ 10%
- [x] **4.9 Phase 4 request extras (user)**
  - Dog stuck recovery (far from its slot + barely moving for 1.5 s → reappears in its slot, pushed out of colliders)
  - Player fall-safety respawn (below −15 m → spawn point)
  - Camera / collision / jump / dog / controls requirements verified in the real world (they were built in Phases 2–3)
  - **AC:** recovery fires behind the security wall and never during normal following; fall respawn tested ✅
- [x] **4.8 Phase 4 review:** explain lighting models, shadow mapping, emissive + tone mapping,
  fog, instancing, and bloom → request approval

---

## Phase 5 — Game states, menu, HUD shell (≈2 sessions)
Goal: a proper game flow from the menu into play, with pausing.

- [x] **5.1 `core/StateMachine.js`** + unit tests (enter/exit order, invalid transitions)
- [x] **5.2 `ui/UIManager.js`** — panel stack, pointer-lock handoff, input gating (`input.setEnabled`)
  - **AC:** opening any panel frees the cursor and freezes movement; closing it restores both;
    panels are fully keyboard-navigable (Tab/Enter/Space work inside menus)
- [x] **5.3 Main menu + `MenuMode`** — title, Free Roam, Challenges (locked placeholder),
  **Controls guide** (built from `content/controls.js` via `resolveControls`, grouped by hand, shows
  upcoming controls as "coming soon"), Settings, Credits; slow orbiting camera behind it
  - **AC:** the menu is keyboard- and mouse-navigable and looks professional at 1366×768 and at 1920×1080
- [x] **5.4 Pause menu** — Resume, Controls guide, Settings, Glossary (placeholder), Quit to Menu
  - **AC:** `Esc` (`pause` action) closes the top panel if one is open, otherwise pauses/resumes;
    losing pointer lock during play also pauses (browsers may swallow the Esc keydown that exits
    pointer lock); the world freezes; Quit returns to the menu with no duplicated objects (check
    `renderer.info`)
- [x] **5.5 HUD shell** — key-prompt slot (text from `promptFor`), toast system, crosshair, objectives slot;
  replaces the temporary `ControlsHint`
- [x] **5.6 Settings + `utils/storage.js`** — mouse look on/off, mouse sensitivity, invert Y, keyboard
  camera speed, quality preset; persisted
  - **AC:** settings survive a page reload
- [x] **5.7 Loading screen** (BOOT state) — shown until the world is built
- [x] **5.8 Phase 5 review** → request approval

---

## Phase 6 — Interaction system and cloud infrastructure (≈3 sessions)
Goal: the player can walk up to things and learn from them.

- [x] **6.1 `interaction/Interactable.js` + `InteractionSystem.js`** — nearest-in-range plus facing
  check, emissive highlight, context key prompts (`[E] Interact  [W] Inspect  [D] Info`, only the
  verbs the object supports), `E` (`interact`) uses, `W` (`inspect`) focuses the camera and shows an
  inspect card
  - **AC:** exactly one object is highlighted at a time; prompts show the bound keys and disappear
    when out of range; each press triggers once; set `available: true` for interact/inspect
  - (Could) Byte turns toward / sniffs the highlighted interactable
- [x] **6.2 `content/terminals.js`** — ~12 terminal entries (see GAME_DESIGN §7), reviewed for accuracy
- [x] **6.3 Info Terminal panel** — title, explanation, "see it in the world" hint; marks the terminal discovered
  - **AC:** the discovery counter in the HUD increments once per terminal and persists
- [x] **6.4 Interactive infrastructure** — Internet Gateway, Load Balancer, Web Servers, Database,
  Object Storage as interactable props with states (offline/online/failed) and visual feedback;
  `D` (`resourceInfo`) toggles a live resource info card (type, status, load, connections)
  - **AC:** toggling a component visibly changes its lights and emits an event; the info card follows
    the nearest resource and updates live; set `available: true` for resourceInfo
- [x] **6.5 Phase 6 review** (explain ray casting/picking alternatives and the dot-product facing
  test) → request approval

---

## Phase 7 — Animated network traffic + Free Roam (≈3 sessions) 🟡 M2
Goal: data visibly flows through the infrastructure, and Free Roam is complete.

- [x] **7.1 `simulation/network/NetworkGraph.js`** — nodes, links, `findPath(from, to)` + unit tests
- [x] **7.2 `visuals/PacketRenderer.js`** — `InstancedMesh` packets moving along Catmull-Rom links,
  per-instance color by type, pooled (no allocation per packet)
  - **AC:** 300 packets at 60 FPS in 1–2 draw calls; packets follow cables exactly
- [x] **7.3 `simulation/network/trafficGen.js`** — ambient traffic schedules; reacts to component state
  (offline server → no packets routed to it); `F` (`execute`) sends a visible test request along
  the current path
  - **AC:** turning off a web server reroutes traffic to the others within 1 s; `F` launches exactly
    one highlighted request per press; emits `security:indicator` `traffic` while packets flow near the
    player (pendant glows blue)
- [x] **7.4 `modes/FreeRoamMode.js`** — wires world, terminals, ambient traffic, sandbox consoles (placeholder);
  `A` (`toggleNetworkView`) shows/hides the traffic overlay (packet flows, link labels, legend)
  - **AC:** Menu → Free Roam → explore every zone → Pause → Menu works repeatedly without leaks
- [x] **7.5 MVP checkpoint:** full smoke test, performance check, update the concept map → request approval

---

## Phase 8 — Firewall simulation (≈3 sessions)
- [x] **8.1 `simulation/firewall/FirewallEngine.js`** + unit tests (first match, default deny,
  ANY wildcards, rule reorder)
  - **AC:** ≥ 10 test cases pass, including edge cases
- [x] **8.2 Firewall Console panel** — add/remove/reorder rules, dropdown fields, live "rule hit" counters;
  opened with `S` (`openSecurity`) or `E` at the security gate; first tab of the Security Console
  - **AC:** usable with the mouse **or** keyboard only; invalid rules can't be created; typing in fields
    doesn't move the player
- [x] **8.3 `visuals/FirewallGateFX.js`** — allowed packets pass through with a flash; denied packets
  shatter (small particle burst) at the gate; pendant feedback via `security:indicator`
  (`secure` when legit traffic passes the player's rule set, `threat` when an attack gets through)
  - **AC:** the effect clearly reads as allowed vs. denied from 15 m away
- [x] **8.4 Traffic types and attack patterns** — legit HTTPS, admin SSH, port scan, brute force, DB probe
- [x] **8.5 Sandbox integration in Free Roam** → request approval

---

## Phase 9 — IAM simulation (≈3 sessions)
- [x] **9.1 `simulation/iam/IAMEngine.js`** + unit tests (explicit deny wins, wildcard actions,
  no policy = implicit deny, multiple policies merge)
- [x] **9.2 IAM Console panel** — principals list, attach/detach policies, effective-permissions view;
  second tab of the Security Console (`S`); `F` runs an access test
- [x] **9.3 NPC avatars** — simple primitive characters reusing `CharacterModel` (recolored), walking
  waypoint paths to the vault doors
- [x] **9.4 `visuals/VaultDoorFX.js`** — door opens (allowed) or flashes red with a lock icon (denied);
  pendant `secure` / `threat` on `iam:accessGranted` / `iam:accessDenied`
  - **AC:** each NPC's attempt result matches `IAMEngine.evaluate` exactly
- [x] **9.5 Sandbox integration in Free Roam** → request approval

---

## Phase 11 — UI/UX redesign, milestones 11A–11G (runs before the deferred Phases 10 and 12)
Goal: a first-time player always knows where they are, where to go, what each thing does and which keys
work, in a cohesive, readable, accessible interface. Specs: `UI_UX_AUDIT.md` (findings, IDs) and
`DESIGN_SYSTEM.md` (tokens, components, layout). Every sub-phase keeps all gameplay systems, the approved
character/dog/pendant, the approved controls, and the 150 draw-call / 60 FPS budget, and re-runs the full
browser regression before it is marked done. Stop for approval after each sub-phase.

### Phase 11A — UI/UX audit and design system ✅
- [x] **11A.1 Heuristic evaluation + cognitive walkthrough** → `UI_UX_AUDIT.md` (Nielsen's 10 heuristics,
  severity 0–4, Fitts/Hick/Gestalt/progressive disclosure/recognition over recall, Lynch wayfinding;
  measured contrast, font sizes, HUD density, draw calls)
  - **AC:** every finding has evidence, a heuristic/principle, a severity and the sub-phase that fixes it ✅
- [x] **11A.2 Design system** → `DESIGN_SYSTEM.md` (principles, color/type/space/motion tokens, status semantics
  with shapes, HUD safe zones, component specs, wayfinding system, camera comfort, accessibility targets,
  constraints)
  - **AC:** tokens meet WCAG AA on both surfaces (measured); a color-vision-safe palette is defined and
    measured under simulated deuteranopia ✅
- [x] **11A.3 `src/ui/styles/tokens.css`** — the tokens as CSS custom properties (`--fy-*`), imported first;
  no visual change yet
  - **AC:** build, 277 tests and a load smoke test pass; no selector reads the tokens yet ✅
- [x] **11A.4 Master plan 11B–11G** with acceptance criteria (this section) ✅

### Phase 11B — Professional interface redesign (approved 2026-12-02)
Substantial, professional and noticeably easier to use; usability over decoration (DESIGN_SYSTEM principles).
- [x] **11B.1 Apply the design tokens** to every stylesheet (base, hud, panels, network, security, iam, loading):
  7-step type scale, new text colors, 4-pt spacing, radii, one accent rule (cards: left border in zone color)
  - **AC:** ≤ 7 font sizes in all stylesheets; no HUD text < 14 px (captions 12 px uppercase only); all text
    ≥ 4.5 : 1 and UI parts ≥ 3 : 1 (script-measured) [R1, R2, D1, D4]
- [x] **11B.2 Shared components** (`ui/components.js` + `styles/components.css`): KeyCap (the only key-hint style),
  Button / IconButton (≥ 32 px; never < 24 px), StatusBadge (shape + word + color, one vocabulary for
  infrastructure, firewall and IAM), Chip (✕ ≥ 24 px), Notification v2 (severity icon + short title + one line,
  max 2 visible, routine status changes go to an activity log)
  - **AC:** one component per concept, used everywhere it applies; toasts ≤ 80 characters [D2, D3, A6, L2]
- [x] **11B.3 HUD redesign:** DESIGN_SYSTEM §3 safe zones, ≤ 5 default information areas; **contextual ActionBar**
  (every verb for the current target as KeyCap + verb, near-miss hint "Face it" / "Get closer"); help strip
  shows only implemented keys; grouped legend; world-label overlap avoidance (also K63); visible toggle states
  - **AC:** no overlapping HUD regions at 1280×720, 1366×768, 1920×1080; the action bar always equals
    `Interactable.prompts()`; labels never overlap [L1, L3, X1, X2, X4, R3]
- [x] **11B.4 Beginner-friendly consoles + progressive disclosure:** Firewall beginner view (action · port · source,
  plain-language rule sentences, presets first; "Advanced" reveals protocol + hit counts); IAM view leads with
  jobs and attach/detach, grid under "Details"; one-line guidance pinned; tabs follow the ARIA tabs pattern
  (←/→); **vault badge readers become interactables** that open the Identity tab for that door [L4, I3]
  - **AC:** every existing console capability still reachable; keyboard-only and mouse-only walkthroughs pass
- [x] **11B.5 Feedback, accessibility and review:** consistent success / warning / error feedback (StatusBadge +
  Notification); focus order and visible focus everywhere; ARIA live regions announce on change only; full
  browser regression + screenshots at three sizes + contrast/size script
  - **AC:** all Phase 3–9 regressions pass on the production build; 60 FPS; draw calls unchanged (UI is HTML)

### Phase 11C — Navigation, signage and wayfinding (approved 2026-12-02)
Brief: help a new player find any destination without memorizing the layout or the keys. Lynch's
wayfinding elements (paths, districts, nodes, landmarks) in the world; guidance that follows walkable paths;
three assistance levels. Reuse the 11B ActionBar and components; no 11D camera or 11E campus work.
- [x] **11C.1 Environmental signage** (canvas-atlas text, system fonts, ONE draw call; mounts batched with
  colliders): hub directory ("You are here" + arrows), future UMass Boston Plaza, path signs at every hub
  exit (two-sided: zone ahead / Central Hub back), district gantries (Compute, Security, Identity) and the
  gateway arch, nameplates (load balancer, web servers 1–4 + aisle sign, public / private subnet, database
  area + silos, object storage, firewall, protected app, IAM terminal, three vault doors). Each face =
  pictogram + name + one-line function + arrow where it points somewhere [N2, N3, I1, I2]
  - **AC:** ≤ +1 draw call; titles ≥ 12 px tall at 15 m (1366×768); no sign blocks a route (nav tests);
    no overlapping signs in screenshots of every zone
- [x] **11C.2 Function indicators + interaction discoverability:** ActionBar shows name + function line +
  status badge + keys; near-miss shows the object, its function, dimmed keys and *why* it isn't usable yet;
  shared `Interactable.purpose` / `unavailable` [I1, X1]
  - **AC:** one prompt only (no duplicates); function line for every interactable; reasons in plain words
- [x] **11C.3 Location awareness:** district detection with hysteresis, zone banner on entry (name +
  purpose + pictogram, 2.5 s, top center), "You are here" in the status area [N1, N5]
  - **AC:** banner fires once per entry, never flickers at borders; still 5 default HUD areas
- [x] **11C.4 Navigation core:** waypoint graph on walkable ground + A* routes that bend around buildings;
  13 destinations; Navigate panel (pause menu + E at the hub directory); objective-driven guidance from the
  first-steps checklist; "Back to Central Hub" [N4]
  - **AC:** unit tests: every waypoint/edge clear of colliders, graph connected, routes avoid obstacles
- [x] **11C.5 Guidance visuals:** route floor chevrons (instanced, scroll toward the goal; static under
  reduced motion), path chevrons on the four hub paths, destination beacon, screen waypoint marker with
  distance and an off-screen edge arrow, arrival feedback
  - **AC:** ≤ +3 draw calls; direction readable without color (shape); DOM writes only on change
- [x] **11C.6 Assistance levels:** Settings → Navigation help: Full (chevrons, beacon, marker + distance,
  objective guidance, hints) / Minimal (marker + beacon, no distance or auto guidance) / Off (signage only);
  default Full; persisted
- [x] **11C.7 Acceptance + performance + regression:** scripted new-player walkthrough (identify location →
  choose destination → follow arrows around obstacles → find and use the object → return to the hub →
  change assistance), sign legibility and overlap checks, production perf vs the 11B baseline, full
  Phase 3–11C regression, docs, screenshots
  - **AC:** draw calls ≤ 150 everywhere; 60 FPS; 0 console warnings; every check passes

### Phase 11D — Professional camera, movement and player comfort (approved 2026-12-03)
Approved keys: arrows move · Space jump · Shift sprint · Q/R rotate · **Z/X zoom · T/G tilt · V overview** · C reset ·
W E A S D F actions unchanged · Esc pause · Tab objectives · N reserved for the 11F map. Never WASD movement; no
conflicts with menus or text fields (gameplay input is off while a panel is open; typing targets are ignored).
- [x] **11D.1 Camera zoom:** Z/X held (continuous, smooth, exponential), wheel, limits 2.2–16 m, camera collision at
  every distance, Settings "Camera distance" [C1]
  - **AC:** never inside the character, floor or a building at any distance (unit + browser)
- [x] **11D.2 Rotation and tilt:** Q/R (existing), T/G held tilt with eased rate and pitch limits, C resets to the
  chosen view, keyboard camera speed covers Q/R/T/G, mouse optional, no jitter [C2]
- [x] **11D.3 Presets + overview:** Close / Standard / Wide (Settings) and Overview (V): elevated view with district
  labels and "You" marker, destination marker + chevrons kept, previous view restored on exit; no full map (11F) [C4]
- [x] **11D.4 Movement:** responsiveness review (accel/decel/turn/diagonal/jump), predictable at every camera
  angle and zoom, stuck detection hint, pause menu "Reset position" (nearest open spot) and "Return to Central
  Hub"; dog follows every reset
- [x] **11D.5 Camera UI/UX:** help strip camera row, controls guide entries, one-time camera tip, overview indicator
  ("V to return"), limit feedback ("Closest view", "Farthest view · V for overview"), "Reset camera settings" [C5]
- [x] **11D.6 Comfort + accessibility:** "Reduce camera motion" (snappy transitions, no glides, no shimmer; also
  follows the OS setting), no shake, keyboard-only camera, settings persist, input off in menus/consoles [C3, C5]
- [x] **11D.7 Acceptance + performance + regression:** every camera key and preset, collision sweep, navigation
  accuracy at every angle/zoom, prompts, persistence, menus/text fields, character + dog, perf vs 11C,
  repeated transitions (no leaks), full regression, screenshots of Close / Standard / Wide / Overview
  - **AC:** draw calls ≤ 150 everywhere, 60 FPS, 0 console warnings, all checks pass

### Phase 11E — UMass Boston campus identity and environmental redesign (approved 2026-12-03)
Brief (2026-12-02/03): a prominent, stylized UMass Boston-inspired central plaza — **not a replica** — with a
blue Beacon-inspired monument that integrates the floating cloud, large readable **UMass Boston** lettering
(user-approved exception; no official seal or logo copied; check the university's name guidelines before any
public release), modern academic-style architecture, landscaped walkways, trees, benches, planters, a
waterfront edge, all in the futuristic night palette. Preserve every anchor, terminal, collider, route,
sign and simulation; keep 11C navigation accurate.
- [x] **11E.1 Design brief + layout** from the references (Quad, University Hall, Harborwalk; the Project
  Beacon blog returns HTTP 410): forms, materials, palette, plaza zoning, sightlines from each zone (DESIGN_SYSTEM §5b)
- [x] **11E.2 Beacon monument:** tiered blue pedestal, Beacon sculpture (fins + lantern + slow sweeping beam),
  the floating cloud and its rings crowning it, standing **UMASS BOSTON** letters facing the spawn
  - **AC:** letters legible at 25 m; visible from every zone entrance; network/menu anchors intact
- [x] **11E.3 Plaza:** paving rings, ring benches around trees, benches facing the monument, groves, lawns,
  lamps, marked walkways; signage + navigation updated (plaza kiosk, plaza anchor)
  - **AC:** all nav tests (waypoints/edges clear) pass; no prop blocks a route or a terminal
- [x] **11E.4 Campus architecture + waterfront:** academic buildings (brick base, glass curtain wall, light bands)
  in the corners, a Harborwalk-like waterfront (water shader, granite edge, boardwalk, benches, lamps)
- [x] **11E.5 Acceptance + performance + regression:** monument visibility from each entrance (projection +
  screenshots), legibility, navigation walks, perf vs 11D (≤ 150 calls, 60 FPS), full regression, docs, screenshots

### Phase 11F — Interactive map, onboarding and accessibility (approved 2026-12-03)
Brief: make FOUYE understandable without outside help. Reuse world coordinates and the 11C navigation data (no
second navigation system, no second 3D render pass). Keys: **N** opens/closes the full campus map (approved);
**Enter** advances an information step of the tutorial (gameplay never used Enter; menus keep it). Never WASD movement.
- [x] **11F.1 Minimap** (status column, top right): a 2D canvas whose static layer (platform, zone regions, plaza,
  buildings, water, walkable paths from the waypoint graph) is drawn once from world/nav data; per update only the
  player arrow, destination flag, route, Beacon and nearby markers; north-up; Settings → Show minimap [N1, C4]
  - **AC:** ≤ 0.5 ms per update, ≤ 20 updates/s; layout unit-tested from the same data; no HUD overlap
- [x] **11F.2 Full campus map (N):** panel with the same layers at full size: zones, plaza + Beacon, buildings,
  Harborwalk + Overlook, infrastructure, terminals, player + facing, destinations, walkable paths; zoom, pan,
  recenter, select a destination or mark a point, walking distance (A*), Guide me / remove waypoint, Esc/N closes
  - **AC:** marked points snap to walkable ground (never inside buildings or water); keyboard + mouse operable
- [x] **11F.3 First-time tutorial:** one action at a time (welcome → campus → move → jump → Q/R → Z/X → T/G → V →
  minimap + N → navigation → walk to a machine → inspect/interact → its function → test request → success/blocked →
  Free Roam); objective + key caps + progress, completion detected, Back/Next (Enter) on info steps, Skip,
  Replay (pause menu), saved completion; experienced players are not forced through it [F1, F2, F3]
- [x] **11F.4 Learning assistance:** inspect card = what it is / what it does / why it matters / how to use it /
  what happens if it changes, beginner first, "More detail" on demand, a "Try it" demonstration; failures explain
  what happened, why, and what to do next
- [x] **11F.5 Accessibility + comfort settings:** text size, high contrast, colour-vision-safe status colours (UI
  and in-world: doors, firewall gate, beacons), HUD visibility (minimap, help strip, opacity), tutorial hints,
  existing camera/navigation/reduced-motion settings; all persisted; focus indicators everywhere [A1–A4]
- [x] **11F.6 Contextual help (HCI):** wrong-key detection (W A S D pressed to move → "Move with the arrow keys"),
  idle hints in the tutorial, error recovery hints; principles applied in code, listed in DESIGN_SYSTEM
- [x] **11F.7 Acceptance + performance + regression:** scripted first-time-player run (open → Free Roam → tutorial
  complete/skip → camera → minimap → N map → destination → arrows → Beacon → infrastructure → request + result →
  recover → accessibility → reload keeps preferences), perf vs 11E, full regression, screenshots, docs; automated
  checks and heuristic evaluation are not human usability testing (that is 11G)

### Phase 11G — Usability testing, optimization and final polish (approved 2026-12-03)
Brief: polish and validate the existing experience; **no major new features**, no WASD movement, Challenge Mode
and Audio stay deferred. Automated checks + heuristic evaluation are reported separately from human testing;
no participants or results are invented.
- [x] **11G.1 User-journey audit:** a first-time, non-technical player's path (first impression → menu → Free Roam
  → tutorial → controls → destinations → signs → minimap/map → infrastructure → concepts → firewall + IAM →
  feedback → recovery → hub → pause/resume → main menu) captured as screenshots; findings with severity 0–4;
  severity ≥ 3 fixed first
- [x] **11G.2 HCI evaluation document** (`docs/USABILITY_EVALUATION.md`): Nielsen 1–10, Fitts, Hick, Jakob,
  Gestalt, cognitive load, recognition vs recall, progressive disclosure, affordances/signifiers, feedback,
  error prevention/recovery, control/freedom, spatial orientation, accessible interaction — problem, fix,
  remaining limitation, evidence
- [x] **11G.3 Visual consistency:** typography, colour/contrast, buttons, icons, spacing, HUD positions,
  transitions, signage, arrows, waypoint, status indicators, panels, loading screen, main menu; 0 overlaps /
  clipping at 1280×720, 1366×768, 1920×1080
- [x] **11G.4 World + character polish:** inspect every area for floating objects, broken geometry, shadows,
  lighting, collision, inaccessible areas, misleading signs, movement, camera clipping, dog movement; no redesign
- [x] **11G.5 Educational accuracy:** review all teaching text and simulation feedback; accurate, beginner
  definitions, why it succeeded/failed, simplifications stated, less text
- [x] **11G.6 Accessibility review:** text 100/125/150 %, high contrast, colour-vision safe, reduced motion,
  keyboard + focus, map/menu accessibility, key hints, camera comfort, tutorial skip/replay, persistence;
  measured contrast; no formal WCAG claim
- [x] **11G.7 Performance:** baseline before changes (FPS, frame-time p95/p99, calls, triangles, GPU resources,
  heap, DOM updates, listeners, load time, menu ⇄ play cycles) at hub, Beacon, compute, security, identity
  vault, Harborwalk, overview; all three quality presets; optimize only measurable wins
- [x] **11G.8 Regression:** Phases 1–9 + 11A–11F with real key input; investigate known issues and flaky checks
- [x] **11G.9 Human usability protocol:** 3–5 first-time players, 10 tasks, metrics (completion, time, errors,
  assists, confidence, SEQ/SUS), worksheet + observation guide; results only if sessions really happen
  - **AC (when run by the user):** ≥ 80 % success on core tasks; SUS ≥ 70; no open severity-4 issue
  - [ ] **Sessions with 3–5 first-time players** (run by the user with `docs/USABILITY_TEST_PROTOCOL.md`; not done — no results exist yet)
- [x] **11G.10 Documentation + quality gate:** TASKS, PROGRESS, ARCHITECTURE, GAME_DESIGN, UI_UX_AUDIT, README;
  final UI/UX evaluation report (problems, fixes, HCI, before/after screenshots, performance, accessibility,
  tests, human-testing status, known issues, CG techniques); screenshots in `docs/screenshots/phase-11g/`
  - **AC (11G):** 0 console warnings; ≤ 150 draw calls everywhere; 60 FPS on mains power (re-check); no open
    severity ≥ 3 finding from the heuristic audit; all regression checks pass
  - [x] Docs (TASKS, PROGRESS, ARCHITECTURE, GAME_DESIGN, UI_UX_AUDIT, USABILITY_EVALUATION, screenshots README),
    final report `docs/UI_UX_EVALUATION_REPORT.md`, final evidence + contact sheets
  - [x] Quality gate on the final build: unit, build, every browser check, 0 console warnings, ≤ 150 calls, no
    open sev ≥ 3 (G18 found and fixed during the gate)
  - [x] 60 FPS re-check on mains power after G18 (`t11gperf` 7/7); the gate ran on battery
    (done 2026-12-04 on AC, Low Power Mode off, frozen build `ad86bda`: 7/7, 60 FPS in all 21 preset × location runs;
    `docs/screenshots/phase-11g/perf/after-g18/`)

---

## Phase 10 — Challenge Mode, 3 levels (≈4 sessions) 🟠 M3 ✅ DONE (approved and committed 2026-12-04; design as built: GAME_DESIGN §5.4)
- [x] **10.1 `modes/ChallengeMode.js`** — level loading/unloading, objectives (full list while `Tab`
  is held, `objectives` action), timer, metrics, results
  screen, Retry / Back to Campus *(done: elapsed time is recorded, never scored; results offer Retry / Next
  mission / Free Roam / Main menu; pause menu: Restart / Exit mission)*
- [x] **10.2 `simulation/scoring.js`** + unit tests (star thresholds per level) *(as `simulation/challenges/scoring.js`; tests in `tests/challenges.test.js`)*
- [x] **10.3 Level 1 — Bring It Online** (infrastructure path + server-failure twist) *(own traffic profile so the 3 servers asked for are enough and 2 are not; verified end to end)*
- [x] **10.4 Level 2 — Hold the Line** (firewall waves) *(3 judged waves; block-all and allow-all both fail)*
- [x] **10.5 Level 3 — Least Privilege** (IAM jobs + breach phase) *(work shift + stolen-badge drill)*
- [x] **10.6 Level select** with stars, locks, persistence
- [x] **10.7 (Could) Byte celebrates on level complete** (spin + tail wag burst) *(hop + wag only with reduced motion)*
  - **AC (phase):** each level can be completed, failed, and retried; stars save; replaying a level
    doesn't leak objects or listeners → request approval
    - ✅ All three levels completed (3 stars each) and failed with real keys:
      - L1: public database + failure ignored → 78 %, not a pass
      - L2: every rule removed → "Too strict"
      - L3: a missing job is explained; an over-privileged badge is a strike
      Retry, Restart and Exit work. Stars persist across a reload. 18 start/restart/exit cycles: listeners
      69 → 69, scene objects 145 → 145, interactables 30 → 30, geometries 81 → 82, DOM flat (872 nodes after 6, 12, 18 and 24 missions once toasts expire; the +12 seen in the test were on-screen toasts)
      (`t10challenge` 61/61).
    - ✅ Free Roam is restored exactly after every mission, and the saved sandbox is untouched.
    - ✅ The 11F/11G regression suites all pass. Unit 363/363. Build ✓.
    - ⏳ Human testing not done (protocol extension in `docs/USABILITY_EVALUATION.md` §5).

---

## Phase 12 — Audio (≈2 sessions) ✅ DONE (approved 2026-12-04; committed `f3d64d8` on `phase-12/audio`, pushed)
Brief: original synthesized audio only (no files, no copyrighted music); every sound has a visual twin; no WASD movement;
11G.10 was still open during this phase and is **not** affected by it (closed 2026-12-04 on mains power). Automated audio-state checks are kept apart from listening
tests (no claim that anything was heard unless someone actually listened).
- [x] **12.1 `audio/AudioManager.js`** — one lazy AudioContext created on the first real user activation
  (`navigator.userActivation`; Shift/Esc do not count, so no autoplay warning), master → limiter, music / ambience / sfx buses,
  perceptual (squared) ramped gains, instant mute (`M`, toast tagged `sound`), persisted volume/mute settings, pause
  ducking, hidden tab suspends the context, listener follows the player (10 Hz), `?noaudio` disables everything,
  `dispose()` removes listeners and closes the context. Voice pool (`voices.js`): limit + priority stealing with a fade,
  enveloped partials, every node disconnected when a voice ends.
  - ✅ Unit: `tests/AudioManager.test.js` 17/17 (one context, lazy unlock, activation gate, no-Web-Audio fallback, gains,
    mute persistence, reset audio keys, ducking, visibility, listener rate, module lifecycle, envelopes 0→0, no leaked
    nodes, voice limit, panner). All unit 380/380. Build ✓.
  - ✅ Browser (Chrome headless, automated state only): no context before a gesture, Shift creates none, Enter creates one
    running context, gains ramp to target, M mutes/unmutes, one context after play; 0 console warnings.
- [x] **12.2 Sound recipes** (`sfx.js`, `sfxBody.js`) — 48 synthesized recipes: UI (9 + toggle), infrastructure (9),
  security (11), Challenge Mode (7), navigation (2), movement/Byte (8). One palette (sine/triangle tones in A-minor
  pentatonic / C major); good news rises, problems fall; opposite outcomes differ in timbre and pitch; frequent sounds
  are < 0.3 s and priority 1, results priority 3.
  - ✅ Unit `tests/sfx.test.js` 5/5 (whole inventory exists, durations, priorities, opposite outcomes differ, scheduling).
  - ✅ Offline render in Chrome (`OfflineAudioContext`, every recipe): first/last audible sample ≤ 0.0003, peaks
    0.02–0.19 (no clipping, before bus gains), largest sample-to-sample step 0.042 (click proxy). Doors were too quiet
    (peak 0.016) → raised to 0.05–0.09. *Not listened to yet.*
- [x] **12.3 Ambience + music** (`ambience.js`, `music.js`, `synth.js`) — five positional district beds (Hub beacon tone,
  Compute server hum + fan hiss + random relay ticks, Security gate fifth with a slow pulse, Identity airy shimmer + faint
  bell, Harborwalk water) with linear falloff (silent beyond `reach`; beds beyond reach + 3 m fade out and are
  disconnected); one generative pad (Am7 → Fmaj7 → C → Em7, original, gliding voices, sparse pentatonic plucks) with
  moods menu / play / focus; fixed makeup gain before the limiter.
  - ✅ Unit `tests/audioLoops.test.js` 5/5: built once, 20 cycles of state changes + repeated `start()`/`unlock()` add no
    loops, chords glide on schedule, moods follow the state (pause keeps a mission's mood), culling per district,
    ≤ 2 beds overlap anywhere (grid check), dispose stops every loop. Unit 390/390.
  - ✅ Browser (analyser on the limiter, automated level only): exactly one bed connected in each district and none
    between districts; music + ambience ≈ −29 dBFS RMS (peaks ≤ 0.134), ambience alone at the hub ≈ −38 dBFS RMS;
    music/ambience sliders at 0 → exactly 0; 0 console warnings. *Not listened to yet.*
- [x] **12.4 Event wiring** (`soundEvents.js`) — EventBus → sounds only (a unit test fails if any file outside
  `src/audio/` and `Game.js` imports audio code). New small emits: `infra:stateChanged.quiet`, `firewall:rulesChanged
  { byPlayer }`, `firewall:breach`, `security:warning`, `challenge:unlocked`, UIManager `ui:navigate` / `ui:activate`.
  Cooldowns per group, one UI sound per frame (close > open > select > move), packet ticks ≤ 1 per kind per 0.16 s at
  the gate (quietly everywhere while a console is open), latest IAM decision wins, doors mirror VaultDoorFX, toasts get
  a generic severity sound only when no specific sound just played, positional sounds out of earshot are not scheduled.
  - ✅ Unit `tests/soundEvents.test.js` 11/11 (+1 culling test in AudioManager.test.js). Unit 402/402.
  - ✅ `t10challenge` 61/61 with audio active (missions unchanged, 0 warnings, leak probe flat).
  - ✅ `tests/browser/t12audio.mjs` sections A–F, H: 30/31 (the open check is B3 = 12.5's HUD row). Real keys for
    entering play, M, Esc, walking up to a server and E; wave → 15 ticks for 34 verdicts; 4 IAM decisions in one frame →
    last sound = last decision; 4 mission restarts + 4 menu/play/pause cycles → 1 context, 1 pad (10 osc), 1 bed set.
- [x] **12.5 Settings + HUD** — Settings → Audio (4th column): Master / Music / Ambience / Sound effects in %, "Mute all
  sound", a note with the mute key (from the bindings) and "nothing important is shown only by sound", **Reset audio**
  in the footer (audio keys only). Sliders announce "70 %" (`aria-valuetext`). HUD `SoundStatus` row "Sound off · M"
  (crossed-speaker pictogram) only while muted. Main-menu hint now "Camera · audio · accessibility". Settings rows
  0.3 → 0.2 rem padding so the four columns fit 1280×720 at 100 % text (656/656 px).
  - ✅ `t12audio` G1–G11 (keyboard only: ←/→ on sliders, Space on mute, Enter on Reset audio; live bus targets;
    150 % text + high contrast: no clipping, controls reachable; HUD row in Free Roam and Challenge Mode, no HUD
    overlap; Settings from the mission pause menu). `t11fa11y` 25/25. Unit 402/402.
- [x] **12.6 Character + Byte sounds** (`movementSounds.js`, `sfxBody.js`) — footsteps on the animator's foot plants
  (gait phase crossing 0 / 0.5) while grounded and > 0.4 m/s, walk vs run variant (> 4.7 m/s), random pitch ±8 %;
  jump whoosh; landing thud weighted by touchdown speed (step-downs < 2.5 m/s silent); Byte's paws on his trot phase
  (positional at the dog; none when sitting or celebrating), a bark on some arrivals (≤ 1 per 45 s, 50 % chance),
  4 pants after ≥ 3 s of running (≤ 1 per 20 s), a happy double bark on mission success. Silent outside gameplay.
  - ✅ Unit `tests/movementSounds.test.js` 7/7. Unit 409/409.
  - ✅ `t12audio` M1–M6 with real keys: standing → 0 steps; ↓ 3 s → 14 steps for 15 animator foot plants (9.6 m);
    Shift + ↑ → run steps; Space → 1 jump, 0 steps while airborne, 1 landing; Byte paws while following; ≤ 2 barks in
    the whole run. Full suite **48/48**, 0 console warnings.
- [x] **12.7 Verification + docs** — `t12audio.mjs` (state transitions, restarts, reload, no loop duplication, offline
  render click/peak checks), audio on/off performance A/B (`t12perf.mjs`, new file only; baselines untouched), regression
  suites, ARCHITECTURE / GAME_DESIGN §9 / DESIGN_SYSTEM, `docs/AUDIO.md` (inventory, event map, listening protocol,
  licensing).
  - ✅ Regression, one at a time on the dev server: t10challenge 61/61, t11freg 12/12, t11fmap 13/13, t11flearn 9/9,
    t11fa11y 25/25, t11faccept 33/33, t11gkeys 22/22, t11gworld 43/43, t11ga11y 45/45, t11gjourney 29 steps / 0 layout
    issues, t12audio 48/48 — all with 0 console warnings. Unit 409/409. Build ✓.
  - ✅ Performance A/B (production preview, Medium, 4 spots × 15 s, off/on/on/off; Apple M2 8 GB, macOS 26.6.2, Chrome
    158 headless, 1280×720, **battery, Low Power Mode off**): 60 FPS and frame p95 16.7 ms both ways; draw calls
    identical; loop CPU p95 +0.2–0.3 ms; Chrome process-tree CPU +5.6–6.5 points of one core (≈ 26–29 % → 31–35 %).
    `docs/screenshots/phase-12/perf-ab.json`.
  - ⏳ Not done: human listening (K82, protocol in `docs/AUDIO.md` §7).
  - **AC:** ✅ no console autoplay warnings; ✅ muting is instant (master ramp, 0 within 0.4 s); ✅ no clicks or pops at
    sound start/end by the offline-render proxy (envelopes; perceptual confirmation pending K82)

---

## Phase 13 — Final optimization, testing, deployment, submission 🔵 M4
*(13.1–13.6 = the former Phase 12 polish list; most UI items now land in 11B–11G)*
- [x] **13.1 Profiling pass** — `renderer.info`, Chrome Performance tab, memory snapshot before/after 10 min
  (done 2026-12-04: `t11gperf` p13-release 7/7 on battery, `t13soak` 10 min 5/5 after warm-up; see PROGRESS)
- [x] **13.2 Merge static geometry and audit instancing**; quality presets verified
  (done 2026-12-04: batching/instancing already within budget, ≤ 137 calls; three.js vendor chunk for caching; see PROGRESS)
- [x] **13.3 UI polish** — transitions, consistent spacing/typography, color-blind-safe cues
  (done 2026-12-04: audit on the release build, 0 layout issues at 3 sizes, a11y suites pass; credits layout fixed in 13.5)
- [x] **13.4 Game feel** — camera ease-in on spawn, footstep sync, highlight pulse, star animations
  (done 2026-12-04: spawn glide, star pop synced with the chimes; footsteps (12.6) and highlight pulse (6.x) existed)
- [x] **13.5 Glossary panel and Credits** (CC0 asset attributions)
  (done 2026-12-04: 35 beginner terms incl. every required concept; credits verified against package.json and the
  code — no third-party assets to attribute; AI-assisted development disclosed; `t13panels` 12/12)
- [x] **13.6 Bug bash** — fix all known issues logged in `PROGRESS.md`
  (done 2026-12-04: all suites pass on the release build; every open issue classified; K75 and K82 need the user / a person)
  - **AC:** meets the performance budget in `ARCHITECTURE.md` §6 → request approval
- [x] **13.7 Cross-browser test** — Chrome, Firefox, Safari, Edge; log the results
  (done 2026-12-04: Chrome, Edge, Firefox 16/16; Safari untested (owner must allow remote automation); no-WebGL 4/4)
- [ ] **13.8 Fresh-player playtest** (1–3 classmates) — collect feedback; fix the top issues
  (outstanding 2026-12-04: no real players yet; nothing recorded or invented; needs 1–3 people)
- [x] **13.9 Production build and deploy** — `vite build` with the correct `base`; deploy to GitHub Pages or Netlify
  (done 2026-12-04: https://the1keyy.github.io/fouye/ via Actions; debug compiled out; `t13deployed` 13/13 on the live URL)
- [x] **13.10 README.md** — overview, controls, run/build instructions, screenshots, credits
  (done 2026-12-04: 511 visible words, real release-build screenshots, live link checked, details in docs/linked sections)
- [x] **13.11 Capstone materials** — finalize the CG concept map, architecture diagram, demo video script
  (done 2026-12-04: `docs/capstone/` PROJECT_OVERVIEW, GRAPHICS_CONCEPTS, SYSTEM_ARCHITECTURE, PRESENTATION_OUTLINE,
  DEMO_VIDEO_SCRIPT, SUBMISSION_CHECKLIST; all links and anchors checked; slides and video are the student's to make)
- [ ] **13.12 Tag release `v1.0.0`**
  (prepared 2026-12-04: notes in `docs/RELEASE_NOTES_v1.0.0.md`; **not tagged or published — waiting for the user's final approval**)

---

## Scope-cut plan (if behind schedule)
Cut in this order, from GAME_DESIGN §11 "Should" and "Could": day/night → gamepad → glossary →
loading screen → bloom → camera collision → jump → Level 1 failure twist → positional audio.
**Never cut:** the three simulations, the three levels, collision, lighting/shadows, menu/HUD.
