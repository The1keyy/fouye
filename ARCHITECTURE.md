# FOUYE — Technical Architecture

## 1. Technology stack

| Layer | Choice | Version | Notes |
|---|---|---|---|
| Rendering | Three.js `WebGLRenderer` (WebGL 2) | `three@0.187.0` | Only runtime dependency |
| Language | Vanilla JavaScript, ES modules | — | No TypeScript, no framework |
| Build/dev | Vite | `vite@8.4.0` | HMR dev server, production bundling |
| UI | HTML + CSS overlay | — | DOM panels above the canvas |
| Audio | Web Audio API (+ `THREE.AudioListener`/`PositionalAudio`) | — | Mostly synthesized SFX |
| Tests | Node built-in test runner (`node --test`) | Node 24 | Pure-logic modules only |
| Debug | `stats.module.js`, `lil-gui` (bundled in `three/addons/libs`) | — | Loaded only with `?debug` |
| VCS | Git | — | Repo root is `fouye/` |

**Dependency policy:** no physics engine, UI framework, state library, or test framework.
Everything not provided by `three` is written by hand at a size a student can explain.

## 2. Architectural principles

1. **Layered.** Core → World/Player → Systems → Simulations → Modes → UI. Lower layers never
   import higher ones.
2. **Systems with a lifecycle.** Every runtime system has `constructor(ctx)`, `update(dt, elapsed)`,
   and `dispose()`.
3. **Context injection.** One `ctx` object carries the shared services. There are no singletons,
   which makes systems easy to test and replace.
4. **Event-driven coupling.** Systems publish and subscribe on an `EventBus` instead of calling each
   other directly.
5. **Logic is separate from presentation.** Simulation rules (firewall, IAM, scoring) are pure JS
   and unit tested. The 3D and UI layers only *visualize* their results.
6. **Data-driven content.** Levels, terminals, rules, and policies are plain JS data objects in
   `src/content/` and `src/modes/levels/`.

## 3. Folder structure (target)

```
fouye/
├── index.html                 # canvas container + UI root
├── package.json
├── CLAUDE.md  GAME_DESIGN.md  ARCHITECTURE.md  TASKS.md  PROGRESS.md
├── public/                    # served as-is (no hashing)
│   ├── audio/                 # optional CC0 audio files
│   └── models/                # optional CC0 glTF models
├── tests/                     # node --test unit tests (*.test.js)
└── src/
    ├── main.js                # entry: builds ctx, boots Game
    ├── config.js              # all tunable constants
    ├── Game.js                # composition root: creates systems, owns state machine
    │
    ├── core/                  # engine-level, game-agnostic
    │   ├── Renderer.js        # WebGLRenderer setup, resize, pixel ratio, tone mapping
    │   ├── Loop.js            # requestAnimationFrame loop, dt clamp, updatable registry
    │   ├── EventBus.js        # on/off/emit
    │   ├── InputManager.js    # action bindings (keyboard-first), held vs pressed, optional mouse look
    │   ├── StateMachine.js    # generic finite state machine (enter/exit/update)
    │   ├── Assets.js          # loaders + cache (textures, glTF, audio buffers)
    │   └── Debug.js           # ?debug: Stats, lil-gui, helpers, window.FOUYE (dynamic import → own chunk)
    │
    ├── world/
    │   ├── DevTestScene.js    # TEMPORARY (Phase 1): ground + cube + lights; deleted in Phase 4
    │   ├── World.js           # builds the campus; owns zones; registers colliders
    │   ├── Environment.js     # sky dome, fog, ground platform, data dust particles
    │   ├── Lighting.js        # hemisphere + directional (shadow follows player) + accents
    │   ├── materials.js       # shared material palette (flat-shaded, emissive)
    │   ├── props/             # reusable low-poly factories: ServerRack, Cable, Terminal, Door…
    │   └── zones/             # HubZone, ComputeZone, SecurityZone, IdentityZone
    │
    ├── player/
    │   ├── Player.js          # composes model + controller; exposes position
    │   ├── CharacterModel.js  # bone hierarchy of merged primitives + IK procedural gait
    │   ├── PlayerController.js# camera-relative movement, accel/friction (gravity/jump: Phase 3)
    │   └── ThirdPersonCamera.js # spherical orbit, damping, zoom (camera collision: Phase 3)
    │
    ├── physics/
    │   ├── CollisionWorld.js  # static collider registry, queries
    │   └── collide.js         # pure math: circle-vs-AABB, ray-vs-AABB (unit tested)
    │
    ├── interaction/
    │   ├── InteractionSystem.js # nearest-in-range + facing check, highlight, E to use
    │   └── Interactable.js      # component: {object3D, radius, prompt, onInteract}
    │
    ├── simulation/            # PURE LOGIC — no three, no DOM
    │   ├── network/
    │   │   ├── NetworkGraph.js  # nodes + links, path finding for packets
    │   │   └── trafficGen.js    # packet spawn schedules / waves
    │   ├── firewall/
    │   │   └── FirewallEngine.js # ordered rules, first-match, default deny
    │   ├── iam/
    │   │   └── IAMEngine.js      # principals, policies, evaluate(principal, action, resource)
    │   └── scoring.js            # stars and metric thresholds
    │
    ├── visuals/               # 3D presentation of simulations
    │   ├── PacketRenderer.js  # InstancedMesh packets moving along CatmullRom curves
    │   ├── FirewallGateFX.js  # pass-through / shatter effects
    │   └── VaultDoorFX.js     # door open / deny animations
    │
    ├── modes/
    │   ├── MenuMode.js        # attract camera behind main menu
    │   ├── FreeRoamMode.js
    │   ├── ChallengeMode.js   # objectives, timer, metrics, results
    │   └── levels/            # level1.js, level2.js, level3.js (data + hooks)
    │
    ├── audio/
    │   ├── AudioManager.js    # AudioContext, buses (master/music/sfx), unlock on gesture
    │   └── sfx.js             # synthesized sound recipes
    │
    ├── ui/
    │   ├── ControlsHint.js    # TEMPORARY (Phase 2) controls card; replaced by HUD in Phase 5
    │   ├── UIManager.js       # shows/hides panels, manages pointer-lock handoff
    │   ├── HUD.js
    │   ├── panels/            # MainMenu, Pause, Settings, InfoTerminal, FirewallConsole,
    │   │                      # IAMConsole, Results, Glossary
    │   └── styles/            # base.css, hud.css, panels.css
    │
    ├── content/               # educational text and definitions (data only)
    │   ├── controls.js        # controls guide data + key labels + HUD prompt helper
    │   ├── terminals.js
    │   └── glossary.js
    │
    └── utils/
        ├── math.js            # clamp, lerp, smoothstep, dampFactor/damp, wrap/lerp/dampAngle
        ├── dispose.js         # deep dispose of Object3D trees
        └── storage.js         # localStorage wrapper (settings, progress)
```

The structure is built up gradually. Each phase in `TASKS.md` creates only the files it needs.

## 4. Runtime architecture

```
main.js
  └── Game (composition root)
        ├── ctx = { renderer, scene, camera, loop, events, input, assets,
        │           collision, audio, ui, storage, config, debug }
        ├── World ─────────── zones, props, colliders ──► CollisionWorld
        ├── Player ── PlayerController ──(queries)──► CollisionWorld
        │       └── ThirdPersonCamera
        ├── InteractionSystem ──(emits 'interact:*')──► EventBus
        ├── Simulations (pure) ◄──(commands)── UI consoles
        │       └──(results/events)──► Visuals (PacketRenderer, GateFX, DoorFX)
        ├── StateMachine: BOOT → MENU ⇄ FREE_ROAM / CHALLENGE ⇄ PAUSED → RESULTS
        ├── AudioManager ◄── listens to EventBus
        └── UIManager / HUD ◄── listens to EventBus
```

### 4.1 Game loop (per frame)
1. `dt = clamp((timestamp − lastTimestamp) / 1000, 0, 0.1)` uses the high-resolution timestamp
   that `setAnimationLoop` passes in. The clamp stops a tab switch from making the player jump
   through walls. (`THREE.Clock` is deprecated in r0.187, so it isn't used.)
2. Systems update in ascending `order` (constants in `Game.js` → `ORDER`):
   `input (-100)` → `player (0)` → `camera (10)` → `world (20)` → `debug (1000)`.
   - `Input.update()` turns the events collected since the last frame into this frame's values
     (held keys, pressed/released this frame, mouse and wheel deltas) and resets the accumulators,
     so no separate end-of-frame step is needed.
   - The camera runs **after** the player, so it frames this frame's position (no one-frame lag/jitter).
   - Planned slots: CollisionWorld resolve right after the player (Phase 3); state machine,
     InteractionSystem, simulations, visuals (later phases).
3. `renderer.render(scene, camera)`, or `composer.render()` when bloom is on.

### 4.2 Game states
| State | Ticks | Pointer lock | UI |
|---|---|---|---|
| BOOT | asset loading | no | loading screen |
| MENU | attract camera, ambient visuals | no | main menu |
| FREE_ROAM | everything | optional, mouse look only (released when a panel is open) | HUD |
| CHALLENGE | everything + objectives/timer | optional, mouse look only (released when a panel is open) | HUD + objectives |
| PAUSED | rendering only (frozen world) | no | pause menu |
| RESULTS | ambient visuals | no | results screen |

Opening a console panel is a **UI overlay inside** FREE_ROAM/CHALLENGE, not a separate state.
The player's input is disabled and the simulation keeps running so the effect of edits is visible.

### 4.3 Events (initial catalog, extended as built)
`state:changed`, `input:pointerlock`, `interact:focus`, `interact:blur`, `interact:use`,
`panel:open`, `panel:close`, `packet:delivered`, `packet:blocked`, `firewall:rulesChanged`,
`iam:accessGranted`, `iam:accessDenied`, `objective:progress`, `objective:complete`,
`level:complete`, `level:failed`, `terminal:discovered`, `settings:changed`.

## 5. Subsystem design notes

### 5.1 Rendering
- `WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })`
- `outputColorSpace = SRGBColorSpace`, `toneMapping = ACESFilmicToneMapping`, exposure about 1.0
- `shadowMap.enabled = true`, `type = PCFShadowMap`, softness via `light.shadow.radius`; one 2048²
  map (1024² on Low quality). Note: `PCFSoftShadowMap` was **removed** in three r0.187; it now
  prints a warning and falls back to `PCFShadowMap`, which does the soft (Vogel-disk) filtering itself.
- WebGL context loss: `preventDefault()` on `webglcontextlost` and skip rendering until
  `webglcontextrestored` (three re-uploads resources automatically). Verified in Phase 1.
- Resizing updates `camera.aspect`, `updateProjectionMatrix()`, and `renderer.setSize`
- Quality presets change pixel ratio, shadow map size, bloom on/off, and particle counts.

### 5.2 Player and camera
- **Model (`CharacterModel`):** a bone hierarchy of Groups: root → body → hips → leg → knee →
  ankle; body → torso → arm → elbow; torso → head. All primitive parts on the same bone are
  merged into one mesh per material (body material with vertex colors + one emissive "glow"
  material), so the figure has 19 meshes and 660 triangles. Faces −Z, feet at y = 0, helmet top about 1.81 m.
- **Gait:** the animation chooses ankle *targets*, then solves the hip/knee angles with analytic
  two-bone IK (law of cosines). In stance, the ankle target moves backward at exactly the ground
  speed, so the foot is planted; the body height follows the straight stance leg (inverted
  pendulum bob). In swing, the ankle eases forward on a `sin` arc. The phase advances by distance
  (`speed·dt / (4·halfStep)`). An ankle joint keeps the sole flat. Idle ↔ gait blending scales the
  targets by a damped weight. Unit tests verify the planted foot slides < 0.1 mm/frame at walk and
  sprint, at 30/60/144 Hz.
- **Movement:** input vector → rotate by camera yaw → target velocity. Velocity approaches the
  target with exponential damping (`damp(current, target, λ, dt)`), which is frame-rate
  independent. The character mesh faces the move direction using `Quaternion.slerp`.
- **Camera:** spherical coordinates (yaw, pitch, distance) around a pivot 1.45 m above the
  player. Pitch is clamped to −30°…+60°, and the camera is kept ≥ 0.3 m above the floor. Primary
  control is the keyboard: `Q`/`R` rotate with a turn *rate* damped toward ±2.2 rad/s (ease-in and
  ease-out), and `C` swings back behind the player's facing direction (damped yaw/pitch/distance;
  manual rotation cancels it). Optional mouse rotation is applied directly (responsive); the
  pivot follow and zoom are damped. Planned (Phase 3, Should
  tier): a ray from the pivot to the camera, tested against colliders, shortens the distance so
  the camera doesn't clip into walls.
- **Input (`core/InputManager.js`):** gameplay code queries **actions**, never keys:
  `isActionDown(action)` for held controls, `wasActionPressed(action)` for single-press controls
  (one frame per physical press; key-repeat ignored), `actionAxis(neg, pos)`. The action → key
  map is `config.input.bindings` (the only place key codes appear) and can be swapped at runtime
  with `setBindings()`. `KeyboardEvent.code` keeps the layout physical (AZERTY-safe). Per-frame
  latching in `update()` (Loop order −100). Safety: browser defaults are blocked for bound keys
  (except Esc) **only while gameplay input is enabled**; text fields are ignored and focusing one
  releases held keys; blur/hidden tab releases keys; `setEnabled(false)` for panels and pause.
  Mouse look (pointer lock) is optional (`config.input.mouseLook`, `setMouseLook()`). Event
  targets are injected for Node unit tests.
- **Controls guide (`content/controls.js`):** groups of controls with labels, hold/press type, and
  an `available` flag. `resolveControls(bindings)` turns bindings into readable keys (`↑`, `Shift`,
  `E`), so every guide follows rebinding. `promptFor(bindings, action, text)` → `"[E] Open console"`
  for HUD prompts. Flip `available` to `true` in the task that implements an action.
- **Action → implementation map** (bound now; behavior lands in the listed task):

  | Action (default key) | Type | Implemented in | Consumer |
  |---|---|---|---|
  | moveForward/Back/Left/Right (`↑↓←→`), sprint (`Shift`) | hold | ✅ 2.5 / 2.9 | `PlayerController` |
  | cameraLeft / cameraRight (`Q` / `R`) | hold | ✅ 2.9 | `ThirdPersonCamera` (eased turn rate) |
  | cameraReset (`C`) | press | ✅ 2.9 | `ThirdPersonCamera.resetBehindTarget()` |
  | jump (`Space`) | press | 3.4 | `PlayerController` (gravity + ground) |
  | pause (`Esc`) | press | 5.4 | state machine / `UIManager` (close panel first, else pause/resume); losing pointer lock during play also pauses |
  | inspect (`W`), interact (`E`), resourceInfo (`D`) | press | 6.1 / 6.3 / 6.4 | `InteractionSystem` + HUD prompts |
  | toggleNetworkView (`A`) | press | 7.4 | `PacketRenderer` overlay |
  | execute (`F`) | press | 7.3 (send request), 8.5, 10.x | active mode / level |
  | openSecurity (`S`) | press | 8.2 (Firewall tab), 9.2 (IAM tab) | `UIManager` → Security Console |
  | objectives (`Tab`) | hold | 10.1 | HUD objectives panel |
  | mute (`M`) | press | 11.1 | `AudioManager` |

- **Debug hook convention:** a system may implement `addDebugControls(debug)`. `Game._register`
  calls it only in `?debug` mode, so systems build their own lil-gui folders and `Game` stays thin.

### 5.3 Collision (custom, no physics engine)
- Static world colliders are **axis-aligned bounding boxes** (`Box3`), registered by props/zones.
  Rotated props get the AABB of their rotated shape, or a few boxes.
- The player is a vertical **capsule**, simplified to a circle (radius 0.35 m) in the XZ plane plus a
  height range.
- Resolution: for each overlapping AABB, push the circle out along the minimum translation
  vector. Doing this each frame gives natural **wall sliding**. If the per-frame movement is
  bigger than the radius, it is split into sub-steps (anti-tunneling).
- Ground: flat platform at y = 0, plus optional step-up boxes (stairs and ramps can be skipped).
- The collider count is expected to be under 200, so a brute-force check is fine. A uniform grid
  is a documented upgrade path if profiling shows a need.

### 5.4 Interaction
- Every frame, find the nearest `Interactable` within its radius that is also in front of the
  player (`dot(forward, toTarget) > 0.3`). Highlight it by boosting its emissive intensity and
  show the HUD prompt. `E` emits `interact:use`.

### 5.5 Network traffic visualization
- Links are `CatmullRomCurve3` paths between node anchors, drawn as tube or line meshes with an
  emissive material.
- Packets use one `InstancedMesh` per packet shape (max ~500 instances). Each packet has
  `{linkId, t, speed, type, state}`. Each frame, `curve.getPointAt(t)` gives its position and
  `setMatrixAt` + `setColorAt` update the instance. Then `instanceMatrix.needsUpdate = true`.
- Packets cost one draw call per shape regardless of count, which is the key performance idea.

### 5.6 Firewall engine (pure)
```js
rule  = { id, action: 'ALLOW'|'DENY', protocol: 'TCP'|'UDP'|'ANY',
          port: number|'ANY', source: 'INTERNET'|'ADMIN_OFFICE'|'BAD_RANGE'|'ANY' }
packet = { protocol, port, source, malicious: boolean }
evaluate(rules, packet) -> { action, matchedRuleId | null }   // first match, else default DENY
```

### 5.7 IAM engine (pure)
```js
policy = { id, name, statements: [{ effect: 'Allow'|'Deny', actions: ['storage:Read' | 'storage:*' | '*'],
                                     resources: ['vault:storage' | '*'] }] }
principal = { id, name, policyIds: [] }
evaluate(principal, action, resource, policies) -> { allowed, reason: 'explicit-deny'|'allow'|'implicit-deny' }
```
Wildcard matching supports a trailing `*` only. The evaluation order is explicit deny, then
allow, then implicit deny.

### 5.8 UI
- One `#ui-root` overlay above the canvas. Panels are plain classes that build DOM from templates
  and expose `show()`/`hide()`/`dispose()`.
- `UIManager` keeps a panel stack. When a panel opens, it calls `document.exitPointerLock()` and
  disables gameplay input. When the stack empties, it requests pointer lock again on the next click.

### 5.9 Audio
- `AudioManager` creates the `AudioContext` lazily and resumes it on the first user gesture (the
  menu click). It has three `GainNode` buses (master → music, sfx).
- SFX are synthesized from oscillators, filtered noise, and ADSR envelopes. Each recipe in `sfx.js`
  is a function `(ctx, destination, opts) => void`.
- `THREE.AudioListener` sits on the camera. `PositionalAudio` is used for server hum and gate zaps.

### 5.10 Persistence
`localStorage` key `fouye:v1` stores `{ settings, progress: { levelStars }, discoveredTerminals }`.
It is read once at boot and written on change, with a version field for migrations.

## 6. Performance budget

| Metric | Target |
|---|---|
| Frame rate | 60 FPS on an integrated laptop GPU at 1080p, Medium quality |
| Draw calls | < 150 per frame (`renderer.info.render.calls`) |
| Triangles | < 300k per frame |
| Shadow casters | 1 light, 1 shadow map |
| JS heap | stable over 10 minutes of play (no growth = no leaks) |
| Initial load | < 3 s on localhost; total assets < 10 MB |

Techniques: shared materials and geometries, `InstancedMesh`, merged static geometry
(`BufferGeometryUtils.mergeGeometries`) for scenery, frustum culling (on by default), and a
tight shadow camera frustum that follows the player.

## 7. Testing strategy

| Kind | Scope | How |
|---|---|---|
| Unit | `simulation/*`, `physics/collide.js`, `core/EventBus.js`, `core/Loop.js` (injected fake scheduler), `core/InputManager.js` (fake EventTargets), `content/controls.js`, `player/*` (fake input; three.js math runs in Node), `core/StateMachine.js`, `utils/math.js`, `scoring.js` | `npm test` → `node --test "tests/**/*.test.js"` |
| Build | Whole app bundles | `npm run build` |
| Manual | Visual/interactive modules | Acceptance-criteria checklist in `TASKS.md`, run in the browser with `?debug` |
| Smoke | Regressions | Load → menu → Free Roam → move/look/collide → interact → pause → each level start |
| Cross-browser | Final phase | Chrome, Firefox, Safari, Edge |

## 8. Computer graphics concept map

This map ties each concept to the file where it is implemented, for the capstone report and the
oral defense. Fill in the "Implemented in" column as phases are completed.

| Concept | Where it appears | Implemented in |
|---|---|---|
| Scene graph and hierarchical transforms, forward kinematics | Character model, props | `player/CharacterModel.js` (bone hierarchy), `Game.js` (scene root) |
| Model / view / projection matrices, perspective camera | Renderer, camera | `Game.js` (frustum, near/far), `core/Renderer.js` (aspect → projection matrix) |
| Render loop, delta time, frame-rate independence | Loop, controller | `core/Loop.js`, `world/DevTestScene.js` (`speed * dt`), proven in `tests/Loop.test.js` |
| Drawing buffer vs CSS size, device pixel ratio | Renderer | `core/Renderer.js` (`resize`, pixel-ratio cap and watcher) |
| Depth buffer precision, z-fighting | Helpers, decals | `core/Debug.js` (helper offsets), `Game.js` (near/far note) |
| Coordinate spaces (local ↔ world ↔ camera) | Camera-relative movement | `player/PlayerController.js` (input rotated by camera yaw) |
| Spherical coordinates; view matrix via `lookAt` | Third-person orbit camera | `player/ThirdPersonCamera.js` |
| Interpolation: lerp, exponential damping, quaternion slerp, smoothstep | Camera, character turning | `utils/math.js` (proved frame-rate independent in tests), `PlayerController.js` (slerp), `ThirdPersonCamera.js` |
| Inverse kinematics (analytic two-bone, law of cosines) | Character legs | `player/CharacterModel.js` (`solveLeg`) |
| Bounding volumes (AABB, capsule), collision response (MTV) | Collision | — |
| Ray casting | Camera collision, interaction | — |
| Lighting models (ambient/hemisphere, directional, point; PBR `MeshStandardMaterial`) | Lighting | `world/DevTestScene.js` (hemisphere, directional, PBR); point lights in Phase 4 |
| Shadow mapping (depth map from light, PCF filtering, shadow acne/bias) | Lighting | `core/Renderer.js` (two-pass, PCF), `world/DevTestScene.js` (ortho frustum, bias, normalBias) |
| Flat vs smooth shading, normals | Low-poly materials | `world/DevTestScene.js` (`flatShading`) |
| Emissive materials, tone mapping, sRGB color space | Materials, renderer | `core/Renderer.js` (sRGB, ACES, exposure); emissive used lightly in `DevTestScene.js` |
| Fog and atmospheric depth | Environment | — |
| Parametric curves (Catmull-Rom splines) | Network cables, packet paths | — |
| GPU instancing | Packets, server racks | First use: `world/DevTestScene.js` pillars (1 draw call for 10). Main use in Phases 4/7 |
| Particle systems (`Points`) | Data dust | — |
| Post-processing (render targets, bloom) | Bloom (Should tier) | — |
| Procedural animation (distance-driven gait, planted feet, idle blending) | Character walk, pulsing lights | `player/CharacterModel.js` (`animate`) |
| Frustum culling, draw-call batching, geometry merging, vertex colors | Optimization | `player/CharacterModel.js` (32 parts → 19 meshes via `mergeGeometries`); more in Phase 12 |
| Following shadow frustum | Lighting | `world/DevTestScene.js` (sun follows player); texel snapping in Phase 4 |
| Spatial (3D) audio | Positional audio | — |

## 9. Conventions recap
- 1 unit = 1 m, Y up, right-handed coordinates; the forward direction of models is −Z.
- Scratch math objects live at module scope (`const _v = new Vector3()`), never `new` inside `update`.
- Each zone and level returns a `dispose()` that removes its objects from the scene and frees GPU
  resources (`utils/dispose.js`).
- Config values come from `src/config.js`. In debug mode, lil-gui can tweak them live.
