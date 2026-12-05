# FOUYE — Technical Architecture

## 1. Technology stack

| Layer | Choice | Version | Notes |
|---|---|---|---|
| Rendering | Three.js `WebGLRenderer` (WebGL 2) | `three@0.187.0` | Only runtime dependency |
| Language | Vanilla JavaScript, ES modules | — | No TypeScript, no framework |
| Build/dev | Vite | `vite@8.4.0` | HMR dev server, production bundling |
| UI | HTML + CSS overlay | — | DOM panels above the canvas |
| Audio | Web Audio API (own `PannerNode`s and listener; no `THREE.Audio*`) | — | Everything synthesized live (Phase 12): no audio files |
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
    │   ├── StateMachine.js    # generic finite state machine (enter/exit/update, allowed transitions)
    │   ├── Settings.js        # settings schema + validation, quality presets, persisted via utils/storage.js
    │   ├── Progress.js        # discovered terminals → glossary terms; persisted (6.3)
    │   ├── Assets.js          # loaders + cache (textures, glTF, audio buffers)
    │   └── Debug.js           # ?debug: Stats, lil-gui, helpers, window.FOUYE (dynamic import → own chunk)
    │
    ├── world/
    │   ├── reflectionMap.js   # PMREM studio environment: metal reflections + scene-wide IBL ambient
    │   ├── World.js           # builds the campus: lighting, environment, zones, bounds; anchors; animation
    │   ├── StaticBatch.js     # merges all static scenery into one mesh per material
    │   ├── Environment.js     # sky shader (gradient + stars), fog, platform (tiled floor, edge, underside), GPU dust
    │   ├── Lighting.js        # hemisphere + moon key (texel-snapped following shadows) + fill + IBL + point lights
    │   ├── materials.js       # shared palette: structure, metal, rack, HDR glow per zone color
    │   ├── props/             # WorldKit.js (block, cylinder, railing, strip, cable, terminal, stairs, sign, planter,
    │   │                      #   instanced racks; colliders + anchors) · infrastructure.js (cloud core, load
    │   │                      #   balancer, DB silos, storage, firewall gate shader, towers, vault doors, gateway arch)
    │   └── zones/             # HubZone (+ gateway), ComputeZone, SecurityZone, IdentityZone
    │
    ├── player/
    │   ├── Player.js          # composes controller + model + animator; emits player:jumped/landed
    │   ├── CharacterModel.js  # RENDERING: sculpted athletic streetwear engineer; bones incl. hair/eyes/pendant
    │   ├── CharacterAnimator.js # ANIMATION: idle, IK gait, jump, landing, twist sway + pendant swing (springs), blink
    │   ├── SecurityPendant.js # gold cloud + shield + keyhole (extruded); security-state glow (idle/secure/traffic/threat)
    │   ├── tattooAtlas.js     # procedural texture atlas: skin + tattoos + bandana paisley (software rasterizer)
    │   ├── PlayerController.js# MOVEMENT: camera-relative, collision, gravity, jump (pure logic)
    │   └── ThirdPersonCamera.js # spherical orbit, Q/R/C, damping, zoom, camera collision
    │
    ├── companion/             # the dog (same separation as the player)
    │   ├── Companion.js       # composes controller + model + animator
    │   ├── DogController.js   # BEHAVIOR: follow slot (arrive), personal space, path clearing, collision, sit, catch-up
    │   ├── DogModel.js        # RENDERING: sculpted muscular street dog, vintage metal chain + glowing cloud tag
    │   └── DogAnimator.js     # ANIMATION: idle (breathe/look/sniff/sit), walk (trot), run (gallop), wag, ears, panting
    │
    ├── physics/
    │   ├── CollisionWorld.js  # static AABB registry: moveCharacter (sub-stepped), ground/ceiling, raycast, debug lines
    │   └── collide.js         # pure math: circle-vs-AABB (MTV), ray-vs-AABB (slab), unit tested
    │
    ├── interaction/
    │   ├── InteractionSystem.js # per frame: pick target, highlight, HUD prompt; E/W/D → events
    │   ├── Interactable.js      # pure data: id, kind, position, footprint, verbs, inspect text
    │   ├── targeting.js         # pure: distance-to-edge + dot-product facing (+ screen side) + hysteresis
    │   ├── Highlighter.js       # one shared HDR ring + floating marker (additive), moved to the target
    │   ├── worldInteractables.js # info terminals from the world anchors
    │   ├── TerminalReader.js    # E on a terminal → discover + Info Terminal panel
    │   ├── InfrastructureController.js # 8 components (4 web servers): E power, D live card; model ↔ visuals ↔ HUD
    │   ├── TrafficController.js # traffic sim ↔ PacketRenderer; F test request + result toast; pendant 'traffic'
    │   ├── FirewallController.js # firewall engine ↔ traffic (judged at the gate) ↔ gate FX ↔ console; S / E; pendant
    │   └── IAMController.js     # IAM engine ↔ team routine ↔ avatars ↔ vault doors ↔ Identity tab ↔ name tags; pendant
    │
    ├── simulation/            # PURE LOGIC — no three, no DOM
    │   ├── infrastructure/
    │   │   └── CloudInfrastructure.js # request chain, online/offline/failed, live metrics (6.4)
    │   ├── network/
    │   │   ├── NetworkGraph.js  # nodes + links with lengths, Dijkstra findPath (directed hops)
    │   │   └── trafficGen.js    # TrafficSimulation: pooled packets, per-arrival decisions, probe (F), prewarm
    │   ├── firewall/
    │   │   ├── FirewallEngine.js # ordered rules, first-match, default deny, validation, hit counters
    │   │   └── attackPatterns.js # AttackScheduler: ambient legit traffic + attack bursts, test waves
    │   ├── iam/
    │   │   ├── IAMEngine.js      # policies, evaluate (explicit deny > allow > implicit deny), effective permissions
    │   │   └── accessRoutine.js  # the team's day: walk to the door a job needs, try it, walk back; access tests;
    │   │                         #   tour() walks a chain of doors (work shift / stolen-badge drill, Phase 10)
    │   └── challenges/           # Phase 10 (pure; driven through injected services)
    │       ├── Mission.js        # base: sequential objectives, progress, strikes, finish → result
    │       ├── BringItOnline.js  # Level 1: request path, DB access choice, 60 s watch + failure twist
    │       ├── HoldTheLine.js    # Level 2: reach gate, demo wave, console, 3 judged waves (legit ≥ 90 % AND blocked ≥ 90 %)
    │       ├── LeastPrivilege.js # Level 3: review, work shift (every job), stolen-badge drill (no unneeded door)
    │       └── scoring.js        # star criteria per level + bestResult (saved best)
    │
    ├── visuals/               # 3D presentation of simulations
    │   ├── InfrastructureVisuals.js # instanced status beacons, rack-strip colors, landmark lights
    │   ├── PacketRenderer.js  # ONE pooled InstancedMesh of packets on the cable curves (arc-length)
    │   ├── FirewallGateFX.js  # allowed ring + green flash / denied shard burst + red flash (instanced particles)
    │   ├── VaultDoorFX.js     # granted: slide open + green doorway / denied: shake + red padlock
    │   └── NpcCrowd.js        # the team's avatars: every body part one InstancedMesh (6 draw calls)
    │
    ├── modes/
    │   ├── GameFlow.js        # BOOT → MENU ⇄ FREE_ROAM ⇄ PAUSED: owns the state machine, UIManager,
    │   │                      #   menu panels, which systems tick when; applySettings()
    │   ├── MenuMode.js        # attract camera behind main menu (slow orbit around the Cloud Core)
    │   ├── FreeRoamMode.js    # A network view, first-steps checklist, (S console placeholder)
    │   └── ChallengeMode.js   # Phase 10: level select → briefing → mission (a layer inside FREE_ROAM) → results;
    │                          #   snapshot/restore of the sandbox, mission hooks, objective → arrows, Tab hints
    │
    ├── audio/                 # Phase 12 (see §5.9 and docs/AUDIO.md)
    │   ├── AudioManager.js    # one lazy AudioContext, buses master/music/ambience/sfx → makeup → limiter, mute (M),
    │   │                      #   pause duck, hidden-tab suspend, listener at the player, module host, ?noaudio
    │   ├── setupAudio.js      # builds the manager + modules from ctx (the only audio import in Game.js)
    │   ├── voices.js          # one-shot voice pool: envelopes, priorities, voice limit, cleanup, positional output
    │   ├── synth.js           # panner / LFO / noise-loop helpers, shared deterministic noise buffer
    │   ├── sfx.js, sfxBody.js # 48 synthesized recipes (UI, infrastructure, security, missions, movement, Byte)
    │   ├── soundEvents.js     # EventBus → sounds: cooldowns, UI slot, packet rate limit, latest IAM decision wins
    │   ├── movementSounds.js  # footsteps / paws on the gait-phase foot plants, jump, landing, bark, pant
    │   ├── ambience.js        # five positional district beds, culled by distance
    │   └── music.js           # one generative pad (gliding chords + plucks), moods menu / play / focus
    │
    ├── ui/
    │   ├── UIManager.js       # panel stack, Esc handling, input gating, pointer-lock handoff
    │   ├── HUD.js             # 5 default areas: guide (TL, compact while A), counter (TR), notifications v2 (BL, max 2,
    │   │                      #   routine → Activity log), ActionBar (BC: target, verbs, near-miss hint, confirmations), help strip (BR)
    │   ├── components.js      # KeyCap, Button, IconButton, StatusBadge (+ STATUS_OF vocabulary), Chip, caption (11B)
    │   ├── labelLayout.js     # non-overlapping world labels (greedy stack/hide, HUD panels as obstacles), pure
    │   ├── LoadingScreen.js   # drives the BOOT loading screen (markup + critical CSS in index.html)
    │   ├── ResourceCard.js    # live resource info card (D), part of the HUD
    │   ├── NetworkOverlay.js  # network view (A): node labels projected from 3D (overlap-free) + grouped legend
    │   ├── panels/            # Panel.js (base dialog), menus.js (main, pause, challenges, controls,
    │   │                      # credits, glossary), SettingsPanel.js, InspectPanel.js (W),
    │   │                      # TerminalPanel.js (E on a terminal), SecurityConsole.js (S: tabs Firewall /
    │   │                      # Identity & access), IamTab.js; challengePanels.js (level select, briefing,
    │   │                      # results, Level 1 database-access dialog, Phase 10)
    │   ├── ChallengeCard.js   # HUD mission card: objective + key + progress; Tab = full list + hint (Phase 10)
    │   ├── NameTags.js        # HTML tags projected above the team's avatars (role + last result)
    │   └── styles/            # tokens.css (design tokens, see DESIGN_SYSTEM.md), components.css, base.css, hud.css, panels.css,
    │                          # network.css, security.css, iam.css
    │
    ├── content/               # educational text and definitions (data only)
    │   ├── controls.js        # controls guide data + key labels + HUD prompt helper
    │   ├── terminals.js       # 16 info terminals: title, summary, body, see-it hint, glossary terms
    │   ├── infrastructure.js  # the 5 interactive components: names, types, inspect text
    │   ├── zones.js           # zone display names
    │   ├── freeRoam.js        # first-steps checklist text
    │   ├── firewall.js        # field labels, traffic types, presets, simplifications, verdict explanations
    │   ├── iam.js             # identities + jobs, doors, policies, presets, simplifications, explanations
    │   └── challenges.js      # the 3 levels: scenario, learn, keys, objectives (text/place/hint/help), stars, concepts
    │
    └── utils/
        ├── math.js            # clamp, lerp, smoothstep, dampFactor/damp, wrap/lerp/dampAngle
        ├── lowpoly.js         # procedural character kit: sculpt (radius-function surfaces), sculptLimb, ellipsoid,
        │                      #   twistStrand, bake (+atlas uvRect), attachParts (merge per bone & material)
        ├── dispose.js         # deep dispose of Object3D trees
        └── storage.js         # versioned localStorage wrapper (key fouye:v1; never throws on bad data)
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
        ├── GameFlow (StateMachine): BOOT → MENU ⇄ FREE_ROAM / CHALLENGE ⇄ PAUSED → RESULTS
        ├── Settings ──(settings:changed)──► applySettings (input, camera, renderer quality)
        ├── AudioManager ◄── listens to EventBus
        └── UIManager / HUD ◄── listens to EventBus
```

### 4.1 Game loop (per frame)
1. `dt = clamp((timestamp − lastTimestamp) / 1000, 0, 0.1)` uses the high-resolution timestamp
   that `setAnimationLoop` passes in. The clamp stops a tab switch from making the player jump
   through walls. (`THREE.Clock` is deprecated in r0.187, so it isn't used.)
2. Systems update in ascending `order` (constants in `Game.js` → `ORDER`):
   `input (-100)` → `flow (-90)` (state machine: Esc/pause, menu camera) → `player (0)` (controller → collision → animator) → `companion (5)` (follows this
   frame's player position) → `camera (10)` (incl. camera
   collision) → `world (20)` (campus animation, collision debug sync, HUD, infrastructure model + visuals,
   traffic simulation + packets, Free Roam view) → `debug (1000)`. Infrastructure and traffic tick in MENU too
   (`living`: the attract camera shows live traffic); FreeRoamMode only in FREE_ROAM; in PAUSED packets freeze.
   - Systems are registered with a **predicate** (`Game._register(system, order, when)`): `living`
     (MENU or FREE_ROAM) for player, dog, world and HUD; `gameplay` (FREE_ROAM only) for the
     third-person camera (MenuMode drives the camera in MENU). In PAUSED nothing but input, flow and
     rendering runs, so the world is frozen and resumes without a jump.
   - `Input.update()` turns the events collected since the last frame into this frame's values
     (held keys, pressed/released this frame, mouse and wheel deltas) and resets the accumulators,
     so no separate end-of-frame step is needed.
   - The camera runs **after** the player, so it frames this frame's position (no one-frame lag/jitter).
   - Collision is resolved *inside* `PlayerController.update` (it calls `CollisionWorld.moveCharacter`),
     so the animator and camera always see a collision-free position the same frame.
   - Planned slots: InteractionSystem, simulations, visuals (later phases).
3. `renderer.render(scene, camera)`, or `composer.render()` when bloom is on.

### 4.2 Game states
| State | Ticks | Pointer lock | UI | Built |
|---|---|---|---|---|
| BOOT | `Game.init` build steps + shader warm-up (loop not started) | no | loading screen | 5.7 |
| MENU | menu orbit camera, player/dog idle, ambient visuals | no | main menu | 5.3 |
| FREE_ROAM | everything | optional, mouse look only (released when a panel is open) | HUD | 5.3 |
| PAUSED | input + flow + rendering only (frozen world) | no | pause menu | 5.4 |

**Phase 10 decision:** the planned CHALLENGE and RESULTS states were not added. A mission is a layer inside
FREE_ROAM (`ctx.challenge.active`), and the results screen is a panel. Every Free Roam system (movement, camera
modes, map, navigation, consoles, accessibility) works unchanged in a mission, and the state machine stays the
one already tested.

Allowed transitions (enforced by `StateMachine`, which throws on anything else): `BOOT → MENU`,
`MENU → FREE_ROAM`, `FREE_ROAM → PAUSED | MENU`, `PAUSED → FREE_ROAM | MENU`. Pause triggers: `Esc`
(the `pause` action) when no panel is open, or losing pointer lock during play with no panel open.

Opening a console panel is a **UI overlay inside** FREE_ROAM/CHALLENGE, not a separate state.
The player's input is disabled and the simulation keeps running so the effect of edits is visible.

### 4.3 Events (initial catalog, extended as built)
`state:changed`, `input:pointerlock`, `interact:focus`, `interact:blur`, `interact:use`,
`panel:open`, `panel:close`, `packet:delivered`, `packet:blocked`, `firewall:rulesChanged`,
`iam:accessGranted`, `iam:accessDenied`, `objective:progress`, `objective:complete`,
`level:complete`, `level:failed`, `terminal:discovered`, `settings:changed`, `hud:toast`
({ text, kind, duration }), `game:started`, `interact:inspect`, `interact:resourceInfo`,
`infra:stateChanged` ({ id, from, to }). Implemented so far: `state:changed`, `input:pointerlock`,
`panel:open`, `panel:close`, `settings:changed`, `hud:toast`, `game:started`, `security:indicator`,
`interact:focus`/`interact:blur` ({ id, kind }), `interact:use` ({ id, kind, target }), `interact:inspect`,
`interact:resourceInfo` ({ target }), `terminal:discovered` ({ id, count, total }), `infra:stateChanged`,
`traffic:probe` ({ id }), `network:view` ({ visible }), `firewall:consoleOpened`, `firewall:wave`,
`iam:accessGranted` / `iam:accessDenied` ({ principalId, action, doorId, resource, decision, text }), `iam:test`,
`iam:policiesChanged`, `hud:activity` ({ kind, title, text, routine }, 11B), and in 11C `nav:zone` ({ zone, from, initial }),
`nav:route` ({ id, name, zone, icon, target, radius, points, length, distance, source } | null), `nav:arrived`
({ id, name, source }), `freeRoam:step` ({ id | null }), and in 11D `camera:mode` ({ mode }), `camera:limit`
({ kind, mode }), `player:stuck` ({ x, z }), and in 11F `traffic:answered` ({ seconds, path }), `traffic:blocked`
({ at, reason }), `tutorial:started`, `tutorial:ended` ({ completed }), `tutorial:step` (card view model: index, total, step, phase, hint, praise, result).
Phase 10 adds `challenge:started` / `challenge:ended` ({ level }), `challenge:objective` ({ index, id, completed }),
`challenge:progress` ({ text }), `challenge:finished` (the result), `challenge:results` ({ level, success, stars }; 13.4, when the results screen opens), `challenge:saved`, `firewall:verdict`
({ type, malicious, allowed, text }). 11G adds no events; `hud:toast` gained an optional `tag` (a new toast with the same tag replaces the old one, e.g.
`'nav'` guidance).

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
- **Bloom (4.7):** `Renderer.enableBloom(scene, cfg)` → EffectComposer: RenderPass → UnrealBloomPass
  (threshold 0.92, strength 0.32) → OutputPass (tone mapping + sRGB). `renderer.info.autoReset = false`
  and one reset per frame, so the counters cover all passes. Toggle in the debug panel / config.
- Quality presets change pixel ratio, shadow map size, bloom on/off, and particle counts.

### 5.2 Player and camera
- **Model (`CharacterModel`):** a bone hierarchy of Groups: root → body → hips → leg → knee →
  ankle; body → torso → arm → elbow; torso → head → hair / eyes; torso → pendant (3.10 premium
  redesign; GAME_DESIGN §8.1). Parts are **sculpted** surfaces (`sculpt`: radius function r(u, t) →
  smooth mesh with UVs) for anatomy, face, pants folds and sneakers. Materials: `painted` (skin,
  tattoos and bandana from one procedural atlas), `cloth` and `detail` (vertex colors), `gold`
  (metalness 1 + reflection map), plus the pendant's own gold/shield/backing materials. All primitive parts on the same bone are
  merged into one mesh per material (body material with vertex colors + one emissive "glow"
  material: ~25 meshes and ~17,000 triangles. Faces −Z, feet at y = 0, top of the twists ≈ 1.79 m.
  Rendering only; animation lives in `CharacterAnimator`.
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
  | mute (`M`) | press | 12.1 | `AudioManager` (toast + HUD row; also Settings → Audio) |

- **Debug hook convention:** a system may implement `addDebugControls(debug)`. `Game._register`
  calls it only in `?debug` mode, so systems build their own lil-gui folders and `Game` stays thin.

### 5.2b Camera views and comfort (Phase 11D)
- `player/ThirdPersonCamera.js` (rig): Q/R and T/G eased rates, Z/X + wheel exponential zoom within `limits`,
  `setView()` / `pitchGoal` transitions, `defaultView` (where C returns), `onLimit` (edge-triggered),
  `reducedMotion` (`_sharp()` raises automatic transition sharpness), `collisionEnabled`.
- `player/cameraPlacement.js`: spherical → position, ray-cast collision with the **lift** (probe higher pitches
  when an obstacle would pull the camera below 60 % of the wanted distance), damped recovery.
- `player/CameraModes.js` (runs just before the rig): presets from Settings, the V overview (saves/restores the
  view, swaps limits, collision off), exits on C / inspect / menu; emits `camera:mode`.
- `ui/CameraHud.js`: overview indicator, district labels + "You" (labelLayout, HUD obstacles), limit messages
  (`camera:limit`), one-time camera tip (`tip:camera` flag). `player/StuckWatch.js` emits `player:stuck`;
  `GameFlow.returnToHub()` / `resetPosition()` back the pause-menu options.
- `visuals/VaultDoorFX.js` (11D fix): the latest access decision wins — a grant clears a running denial (padlock,
  shake), a denial while the door is open starts closing it at once, so a door never shows mixed signals.

### 5.2c Campus identity (Phase 11E)
- `world/props/beaconMonument.js` (Beacon + the floating cloud; anchors `cloudCore`, `beacon`),
  `world/props/pixelLetters.js` (5×7 glyph runs → merged boxes; unit tested), `world/props/campusLandscape.js`
  (plaza paving, seating, groves, lamps, `tree()`), `world/props/campusBuildings.js` (corner buildings, Harborwalk
  with the water shader). All built through WorldKit (static batch + colliders); the water is the only extra mesh;
  new `glowBeacon` material (ZONE_COLORS.beacon). Hub ring waypoints sit at r = 12 (diagonals ±9) around the plaza.

### 5.3 Collision, gravity and jumping (custom, no physics engine)
- **Colliders:** static AABBs in `CollisionWorld` (`addBox`, `addFromObject` with optional `shrink`,
  `remove`, `removeByTag`). Rotating/round props get a conservative box (e.g. the spinning test cube
  uses the half-diagonal). `blocksCamera: false` marks invisible walls (world bounds). An implicit floor is at
  `floorY = 0`.
- **Character body:** vertical capsule seen from above as a circle (radius 0.35 m, height 1.8 m).
  A box is a **wall** if it overlaps the body above the step height (`max.y > feet + 0.3` and
  `min.y < feet + 1.8`); lower boxes are steps.
- **Horizontal:** `moveCharacter` splits the move into sub-steps ≤ radius/2 (anti-tunneling; ≤ 32),
  and each sub-step pushes the circle out of overlapping walls along the minimum translation vector
  (3 passes for corners). Contact normals are returned; the controller removes the velocity component
  into each wall, so the remaining sideways part produces **wall sliding**.
- **Vertical (`PlayerController`):** ground = highest box top under a 0.75·radius probe that is
  ≤ feet + step height (else the floor). Grounded → follow steps up/down within the step height;
  otherwise fall. Airborne → exact constant-acceleration step `y += v·dt + ½·a·dt²` (frame-rate
  independent arc), terminal velocity, head-bump check against `ceilingHeight`, touchdown when
  falling below ground. Jump launch speed `v = √(2·g·h)` from the designed height. Coyote time
  (0.1 s) and jump buffer (0.12 s); no double jump. Air control 30%.
- **Camera collision (`ThirdPersonCamera`):** ray from the pivot toward the desired camera position
  (`CollisionWorld.raycast`, slab method), camera placed `collisionPadding` in front of the hit
  (≥ 0.6 m); pulls in instantly, eases back out only after an obstruction. A second, parallel ray from the waist
  (`bodyProbeDrop` 0.6 m below the pivot, not during inspect framing) catches thin overhead signs that the head
  ray passes over while they hide the body; the nearer hit wins (11G.10, G18).
- **Performance:** brute force over ~20–200 boxes per query (≈ µs). A uniform grid is the documented
  upgrade path if counts grow into the thousands.
- **Debug:** `?debug` → Collision → "show colliders": all boxes as ONE merged `LineSegments`
  (orange = solid, red = invisible), drawn on top.

### 5.3b Dog companion (`companion/`)
- **Separation:** `DogController` (behavior, pure logic, unit tested with a fake player) → `DogModel`
  (rendering) ← `DogAnimator` (animation); `Companion` composes them. It reads the player's
  `PlayerController` (`position`, `orientation`, `speed`) and never writes to it.
- **Behavior:** "arrive" steering toward a follow slot (1.5 m behind, 0.85 m to the side the dog is
  already on); desired speed ∝ remaining distance, capped at 7 m/s; separation when closer than 0.9 m;
  **path clearing** (if it stands within 1.1 m of the moving player's path, up to 3.5 m ahead, it
  steps sideways; tested: it never overlaps the player's body);
  moves through `CollisionWorld.moveCharacter` (radius 0.28 m) with wall-sliding; ground following
  with step-up; faces its travel direction, or turns to look at the player when idle; sits after 3 s
  of stillness; teleports to its slot if > 16 m away. No path-finding (documented limit).
  **Recovery (11G.4):** "stuck" is judged on the ground actually covered per frame (velocity flickers when pinned
  in a corner), and a **lag check** also counts: > `lagDistance` (6 m) from the player while the smoothed closing
  speed is < `lagClosingSpeed` (0.5 m/s) for `stuckTimeout` (1.5 s) → it reappears in its slot. `recoveries`
  counts both.
- **Model:** 11 bones (body, neck, head, earL/R, tongue, legFL/FR/BL/BR, tail), 14 meshes, ~6,400
  triangles; sculpted muscular body/head/legs (smooth); vintage metal chain (metalness 1 + reflection
  map) + glowing cloud tag.
- **Animation:** gait = per-leg phase-offset oscillators; offsets blend from trot (diagonal pairs) to
  gallop (front pair, then back pair) with a damped run weight (3.6 → 5.4 m/s), spine flex and bigger
  strides; phase advanced by distance. Idle: breathing, look-around, occasional sniff, sit with a head
  tilt. Tail wag, ear flop/pin-back, panting.
- **Config:** `config.companion` (`enabled`, name, palette, follow/steering, animation).

### 5.3c Signature pendant = security indicator (event contract)
- `SecurityPendant` (player/SecurityPendant.js) owns the pendant meshes and the shield material;
  `setState(state, { duration? })` + `update(dt)` animate an emissive glow (fade, per-state pulse); a
  lit state darkens the gold base and dims reflections so the color reads pure.
- **Event:** anything may emit `security:indicator` `{ state: 'idle'|'secure'|'traffic'|'threat', duration?: s }`
  on the EventBus; `Player` forwards it to the pendant. No simulation module touches the character.
- **Planned emitters** (wired in the listed tasks):

  | Source event (future) | Pendant state | Task |
  |---|---|---|
  | packets flowing near the player / `F` sends a request | `traffic` (timed ~1 s, refreshed while flowing) | 7.3 ✅ |
  | `F` test request answered / blocked | `secure` / `threat` (2 s) | 7.3 ✅ |
  | firewall allows legitimate traffic (near the gate or console open) | `secure` (1.6 s; not within 2.5 s of a threat) | 8.3 ✅ |
  | an attack reaches the protected app (near the gate or console open) | `threat` (2 s) + toast | 8.3 ✅ |
  | `iam:accessGranted` / `iam:accessDenied` (within 22 m of the vault or console open) | `secure` / `threat` (1.6 s) | 9.4 ✅ |
  | Level 3 breach reaches a door | `threat` | 10.5 (deferred with Challenge Mode) |
  | objective complete / level failed | `secure` / `threat` | 10.1 |
- **Swing:** the `pendant` bone is a 2-axis damped pendulum in `CharacterAnimator`, driven by apparent
  gravity (forward acceleration, falling, landing kick, turn rate) and the stride bounce.

### 5.4 Interaction (built in Phase 6)
- **Targeting** (`interaction/targeting.js`, pure): a candidate qualifies if the player is within
  `range` (1.6 m) of its **edge** (distance − footprint, so a 3 m tower and a 0.8 m kiosk feel the same),
  it is in front of the player (`dot(forward, toObject) ≥ 0.3`, i.e. within ≈72°), and, for screens,
  the player is on the screen's side (`dot(screenFacing, toPlayer) ≥ 0`). Score = edge distance −
  0.6·facing; the current target gets 0.35 m of hysteresis so the highlight never flickers between two
  neighbors. Exactly one target exists at a time (a single field).
- **Why not ray casting / picking?** Mouse-driven games pick by casting a ray from the camera through
  the cursor and intersecting triangles or bounding volumes. FOUYE is keyboard-first: the *character*
  approaches things, and the mouse is optional. The proximity + dot-product test is O(n) over ~21
  objects with no ray–triangle work, needs no aiming at small screens, and behaves identically with
  or without the mouse. (Ray casting is still used for camera collision, `rayVsAABB`.)
- **Highlight:** one shared rig (HDR ring + floating diamond, additive, fading) moves to the target.
  The props are static-batched, so brightening one prop's material isn't possible without un-merging it.
- **Actions → events:** `E` → `interact:use`, `W` → inspect card + camera framing (`ThirdPersonCamera.focusOn`)
  + `interact:inspect`, `D` → `interact:resourceInfo`. `InteractionSystem` doesn't know what objects do:
  `TerminalReader` and `InfrastructureController` subscribe. Single-press actions use
  `wasActionPressed` (key repeat never re-fires). It runs only in FREE_ROAM and is idle while a panel is
  open. Panels that close on an action key (`Panel.closeOnKeys`) stop that keydown so it can't re-open them.
- **Infrastructure (6.4):** `CloudInfrastructure` models gateway → load balancer → web servers →
  database/storage. A component serves traffic only if it and everything upstream is online;
  `blockedBy(id)` names the first broken link, which the resource card turns into a sentence.

### 5.5 Network traffic (built in Phase 7)
- **Layout** (`world/network/campusNetwork.js`, pure data): 13 nodes (internet, gateway, load balancer,
  front switch, web1–web4 = the four rack rows, private switch, database, replica, storage) and 14 cable
  routes as point lists. `World._buildNetwork` draws each link as a Catmull-Rom tube (static glow batch) and
  keeps the curve + arc length; the graph uses those lengths. One source → packets follow cables exactly.
- **Graph** (`NetworkGraph`, pure): Dijkstra by cable length → nodes + directed hops (`dir −1` walks a link
  backwards for responses).
- **Simulation** (`TrafficSimulation`, pure): packets `{ type, leg, route, hop, s, state }` from a pool of 400.
  Spawn rate = demand ÷ 150 requests per packet. Decisions happen on **arrival**: down component → drop
  (red burst there); load balancer → round-robin over healthy servers (requests still at the switch are
  retried); overloaded server → drops its excess share (`CloudInfrastructure.dropFraction`); served →
  response (green) or error (orange, a needed backend is down) + data packets (blue); every 3rd DB write
  replicates. `sendProbe()` (F) follows one request end to end and reports trace / where + why blocked.
  `prewarm(25 s)` at boot fills the cables before the first frame.
- **Rendering** (`PacketRenderer`): one pooled `InstancedMesh` (`mesh.count` = live packets, dynamic
  matrix + color buffers), positions by `curve.getPointAt(s)` (arc-length → constant speed), color/size by
  type. 300 packets = 1 draw call (measured: +1 call, 60 FPS).
- **Model** (`CloudInfrastructure`): gateway → load balancer → web1–4 (load split over online servers,
  420 req/s each) → database (45 %) / storage (25 %); live load, throughput, drops, connections.
- **Network view** (A, `NetworkOverlay`): node labels projected to the screen each frame (NDC → pixels),
  text refreshed 4×/s, plus the color legend.

### 5.6 Firewall (built in Phase 8)
```js
rule   = { id, action: 'ALLOW'|'DENY', protocol: 'TCP'|'UDP'|'ANY',
           port: 22|80|443|3306|'ANY', source: 'INTERNET'|'ADMIN_OFFICE'|'BAD_RANGE'|'ANY' }
header = { protocol, port, source, malicious }          // `malicious` is never read by the engine
evaluate(rules, header) -> { action, ruleId | null, index }   // first match top-down, else DENY (index −1)
```
- **Engine** (`simulation/firewall/FirewallEngine.js`, pure): validation (only listed values; ≤ 8 rules; a
  rejected edit leaves the list unchanged), add-at / update / remove / move / presets, per-rule + default
  hit counters. The firewall judges headers, not intent (a test shows an attack that looks like allowed
  traffic gets through).
- **Simplifications, stated in the console:** named source groups instead of CIDR ranges; stateful (replies
  return automatically); ordered first-match like network ACLs / host firewalls (some cloud firewalls are
  allow-only and unordered).
- **Network:** the gateway feeds an edge router at the hub; web traffic goes west to the load balancer,
  traffic for the protected application goes east **through the firewall gate** (`firewall` node). The
  simulation calls `filters.get('firewall')(packet)` on arrival: deny → the packet bursts at the gate;
  allow → it continues to the app (`onSecurity` 'allowed' / 'denied' / 'delivered' / 'breach').
- **Traffic** (`attackPatterns.js`): HTTPS + admin SSH ambient; port scan / brute force / DB probe bursts
  every 5–9 s; test wave on demand.
- **Console** (`SecurityConsole`, S anywhere or E at the gate): dropdown-only fields, live hit counters,
  presets, last-minute scores (legit delivered %, attacks blocked %), one-sentence explanation per decision.
  Rules persist in the save (`sandbox.firewallRules`). The sandbox starts **wide open** (something to fix),
  with a one-time hint near the gate.

### 5.7 Identity & access (built in Phase 9)
```js
policy    = { id, name, statements: [{ effect: 'Allow'|'Deny', actions: ['storage:Read' | 'storage:*' | '*'],
                                        resources: ['vault:storage' | 'vault:*' | '*'] }] }
principal = { id, name, policyIds: [] }
evaluate(principal, action, resource, policies)
  -> { allowed, reason: 'explicit-deny'|'allow'|'implicit-deny', match: { policyId, policyName, index, effect } | null }
```
- **Engine** (`simulation/iam/IAMEngine.js`, pure): wildcards with a trailing `*` only; explicit deny anywhere
  wins, else any allow, else implicit deny; attached policies merge; `effectivePermissions` for the console grid.
  Simplifications stated in the console: no conditions, groups, permission boundaries or sessions.
- **Content** (`content/iam.js`): Developer, Auditor, Intern, Backup Service (each with real **jobs**), three
  doors (Storage Vault, Database Vault, Log Archive), seven policies incl. `FullAccess` and `NoDatabase`
  (explicit deny). The sandbox starts over-privileged (Developer + Intern have FullAccess).
- **Team routine** (`accessRoutine.js`, pure): idle → walk to the door the next job needs → **attempt**
  (decided by the engine at that moment) → wait → walk home; access tests (F / Run test) jump the queue.
- **Avatars** (`NpcCrowd`): six InstancedMeshes for the whole team (root × local matrices animate the limbs);
  the Backup Service is a drone. Deliberately not copies of the player's `CharacterModel` (draw calls, identity).
- **Doors** (`VaultDoorFX`): each door's leaf is its own mesh group; granted = green ring, quarter-turn unlock,
  slide aside, glowing doorway; denied = red ring, damped shake, padlock.
- **Console** (Identity & access tab): identities with live badges, job ✓/✗, attach/detach, effective-
  permissions grid, access test, presets, explained log. Attachments persist (`sandbox.iamAttachments`).

### 5.8 UI
- One `#ui-root` overlay above the canvas. Panels extend `ui/panels/Panel.js`: a `role="dialog"`
  card (header, body, footer) built with `textContent` (never `innerHTML` for data), exposing
  `show()`/`hide()`/`dispose()`, `addButton()`, and ↑/↓/Home/End focus navigation between its items.
  Long lists inside a panel go through `scrollRegion(node, label)` (13.5): a focusable, labelled region that the
  focus navigation reaches and that ↑/↓/PgUp/PgDn/Home/End scroll while it has focus (glossary, activity log).
- `UIManager` keeps a panel stack. Opening a panel disables gameplay input (`input.setEnabled(false)`,
  which also exits pointer lock); `Esc` calls the top panel's `onEscape` or closes it. When the stack
  empties, input is re-enabled; pointer lock returns on the next canvas click (browsers require a
  user gesture). The main menu is not closable; the pause menu's `Esc` resumes.
- The HUD is visible only in FREE_ROAM/CHALLENGE. Prompts are built from `promptFor()` so they always
  show the current key binding.
- The loading screen's markup and critical CSS are inlined in `index.html` so it paints before the
  JS bundle arrives; `LoadingScreen` updates progress from `Game.init({ onProgress })` and fades out
  once the menu is open (or is removed so the fatal-error box can show).

### 5.8b Wayfinding and navigation (Phase 11C)
- **Signage:** `content/signage.js` lists every sign (position, facing, mount, front/back face: pictogram,
  name, one-line function, optional arrow target). `world/props/signMounts.js` builds the physical part
  (posts, kiosks, gantries) into the static batch with colliders (eye-level pylon panels and every overhead
  panel are solid, so the camera never looks through a sign from behind); `visuals/signLayout.js` (pure, unit
  tested) computes each face's quad, arrows, title size and the atlas packing (identical faces share one
  rectangle; the scale shrinks 3 % at a time until everything fits one 2048² texture: currently 0.76 → titles ≈ 44 px
  in the texture); `visuals/SignRenderer.js` paints every face into that canvas atlas and draws them all as one
  merged mesh (1 draw call). Arrows are computed
  from the sign's facing and the target (`arrowAngle`, snapped to 45°/90°), so they are always correct
  for the reader. Pictograms come from `ui/icons.js` (SVG path data shared by canvas and HTML).
- **Navigation (pure, unit tested):** `navigation/campusNav.js` (district regions + hysteresis, waypoint
  graph on walkable ground, the 11E plaza anchor), `navigation/pathfinding.js` (collider-derived floor
  obstacles, segment clearance, A*, `route()` that bends around buildings, `sampleAlong()` for chevrons).
  Destinations and district/function texts live in `content/wayfinding.js`.
- **Runtime:** `navigation/NavigationSystem.js` (gameplay only) tracks the district (`nav:zone`), holds the
  destination (player choice or first-steps objective via `freeRoam:step`), recomputes the route every 0.4 s
  (`nav:route`, walking distance; null at Minimal) and detects arrival (`nav:arrived` + routine confirmation). It
  registers the hub directories as `directory` interactables (E → Navigate panel). The assistance level comes from
  `settings.navAssist` (`getAssist`). Visual consumers listen to the events only: `visuals/NavigationVisuals.js`
  (route chevrons, path chevrons, beacon: 3 draw calls), `ui/WaypointMarker.js` (screen marker / edge arrow),
  `ui/LocationHud.js` (zone banner, "You are here", "Going to"), `ui/panels/NavigatePanel.js` (destination picker).
- **HUD:** the top-right area is a flex column (`hud.status`): status card (location + route + discovery counter),
  then the resource card. `Interactable.purpose` / `status` feed the ActionBar's function line and live badge;
  near-misses preview the object with `available: false`.

### 5.8c Map, tutorial, learning help and accessibility (Phase 11F)

No second navigation system and no second 3D render: everything reads the world's colliders, anchors and the
11C waypoint graph.

| Module | Role |
|---|---|
| `ui/map/mapModel.js` (pure) | Map layers from world data: buildings/props (colliders inside the platform), districts (`DISTRICT_RECTS`), plaza + Beacon, halls, Harborwalk water, walkable paths (waypoint-graph edges), destinations, terminals; `mapTransform` (north-up world ↔ pixels), `districtAt` |
| `ui/map/mapPainter.js` | Shared canvas painter: static layers once, then route, flag, player arrow |
| `ui/Minimap.js` | 176 px canvas at the top of the status column; static layer rasterized once offscreen, each update blits a 64 m window + draws the dynamic marks; ≤ 15 updates/s and only when something changed |
| `ui/panels/CampusMapPanel.js` | Full map (N / Esc → Campus map): zoom, pan, recenter, mark a spot (snapped), A* walking distance (`nav.preview`), Guide me / Remove waypoint, place list, legend |
| `navigation/pathfinding.js` → `snapToWalkable` | Marked spots move to the nearest free ground; `NavigationSystem.setCustomDestination / snap / preview` |
| `content/tutorial.js` + `modes/Tutorial.js` + `ui/TutorialCard.js` | 16-step first-time tutorial (info steps: Enter/Backspace; action steps detected from player, camera, nav and traffic events), idle + wrong-key hints, saved flag `tutorial:done`, Replay/Skip in the pause menu |
| `content/learning.js` | Beginner explanations (`LEARN`, `learnFor`), failure help (`nextStepFor`, `failureHelp`, `breachHelp`), key help text |
| `ui/panels/InspectPanel.js` | W card: five beginner sections, More detail (progressive disclosure), Try it (test request) |
| `modes/KeyHelp.js` | Free Roam wrong-key detection (W A S D used to walk) and "nothing to inspect here" |
| `visuals/statusColors.js` | One switchable allow/deny colour pair for the firewall gate and vault doors |
| `modes/GameFlow.js` → `applyAccessibility` | `<html>` attributes `data-text-size`, `data-contrast`, `data-color-vision`, `data-hide-help`, `--fy-hud-opacity`; in-world palette |

Browser checks live in `tests/browser/` (headless Chrome via the DevTools protocol, no dependency; not part of
`npm test`): `t11fmap`, `t11flearn`, `t11fa11y`, `t11faccept`, `t11freg`. Run `node tests/browser/<name>.mjs [url]`
against `npx vite --port 5199` (default) or `vite preview`.

### 5.8d Usability polish (Phase 11G)

| Where | What changed |
|---|---|
| `modes/Tutorial.js` → `due` | True for a new player before the tutorial starts; Free Roam's checklist and welcome toast stay silent while it is due (one voice at a time, G1) |
| `ui/HUD.js` → `toast({ tag })` | Tagged toasts replace each other (guidance never stacks, G6); first steps compact in the network view and the overview |
| `navigation/campusNav.js` | `harborwalk` location area; the Security and Gateway hysteresis pads exclude it (`inHarborwalk`, G7/G14) |
| `content/wayfinding.js` | District entrances: arrival radius 1.2 m inside the border, so "Arrived" and "You are here" agree (G14) |
| `navigation/NavigationSystem.js` → `_guideStep(rePick)` | Checklist guidance to "the nearest" terminal/machine is re-picked on route refresh when one ≥ 5 m closer exists (G17) |
| `ui/WaypointMarker.js` → `_avoidPanels` | The waypoint pill slides clear of HUD panels, or hides when there is no room (G4, G13) |
| `ui/panels/Panel.js` → `_trapTab` | Tab / Shift+Tab wrap inside the open panel (modal focus trap, A7) |
| `ui/UIManager.js` → `data-panel-open` | `<html>` attribute while a panel is open; the gameplay key strip hides (K76) |
| `visuals/statusColors.js` → `packetColor`, `paletteMode` | The colour-vision-safe palette also recolours success / error / data packets; `PacketRenderer` and the network legend follow it live (A8) |
| `content/learning.js` → `blockedWhy`; `content/infrastructure.js` → `NETWORK_NOTE` | Teaching text moved out of controllers; the legend states the simplifications (E7, E8) |
| `companion/DogController.js` | Displacement-based stuck check + lag check (G16, §5.3b) |
| `ui/panels/CampusMapPanel.js` | No drawing before layout (N N within one frame, A10) |
| `player/cameraPlacement.js` → `castBoth` | Camera collision also casts a parallel ray from the waist (`thirdPerson.bodyProbeDrop`), so a thin overhead plate can't hide the player (G18) |

**Browser check suite** (11G): `t11gjourney` (29-step first-time journey + layout audit at any size), `t11gworld`
(real arrow keys + Shift to all 14 destinations: camera clipping, line of sight to the player, "You are here", dog distance), `t11ga11y`
(contrast, focus, names, reduced motion, colour-vision emulation), `t11gkeys` (every bound key with real key
events), `t11gperf` (production build: frame times, CPU per frame, `renderer.info`, heap, DOM, menu ⇄ play
growth). `cdp.mjs` kills Chrome on exit/crash/signal and writes evidence (screenshots, JSON) into `docs/` only
with `FOUYE_SHOTS=1`; otherwise to a temp folder, so ordinary runs never replace committed evidence.

### 5.8e Challenge Mode (Phase 10)
- **Separation:** `modes/ChallengeMode.js` orchestrates (panels, snapshot, hooks, navigation, results).
  `simulation/challenges/*` decides (pure, unit tested). The levels change the world only through services
  injected by `ChallengeMode._services()` (the infrastructure model, the firewall controller, the IAM controller,
  and callbacks such as `setUseHandler` and `askDatabaseAccess`). They never import three or the DOM.
- **Isolation:** `_takeSnapshot()` runs at the first start. It records machine states, the demand curve, the
  firewall rules and attack ambient, the IAM attachments and the NPC routine settings. `_teardown()` restores
  them quietly, without toasts. During a mission, `firewall.saving` and `iam.saving` are false (the saved
  sandbox is never overwritten), sandbox hints are off, the solution presets are hidden, and
  `traffic.executeHandler` routes F to the level.
- **Traffic profile:** `CloudInfrastructure.demandCurve` (mean + slow + fast wave). Level 1 uses
  `config.challenges.bringItOnline.demand`, so the 3 servers it asks for carry every peak (3 × 420 = 1260 req/s)
  while 2 cannot. The sandbox keeps `DEMAND_CURVE`.
- **Fairness:** stars never depend on time or hints. Failed tests are strikes with an explanation (Levels 2–3 end
  at 3). The best result is kept (`scoring.bestResult`), and level n + 1 unlocks when n is completed
  (`Progress.isLevelUnlocked`).

### 5.9 Audio (Phase 12)
- **One context, created late.** `AudioManager` listens (capture phase) for `pointerdown` / `keydown` on the document
  and creates the single `AudioContext` on the first event that is a real user activation
  (`navigator.userActivation.isActive`; Shift or Esc alone are not, and a context made then would start suspended
  with a console warning). The gesture listeners are removed once the context runs. This is the one documented
  exception to "never listen to keydown in a system": the listener reads no keys, it only satisfies the browser's
  autoplay policy. `?noaudio` (or a browser without Web Audio) → no context at all; the game is unchanged.
- **Mixer:** `music`, `ambience`, `sfx` → `master` → `makeup` (fixed ×3) → `DynamicsCompressor` limiter → speakers.
  Slider value v is heard as gain v² × the bus mix level; every change ramps (`setTargetAtTime`, ~80 ms), so sliders
  and mute never click. Mute ramps only `master` (the bus levels stay, unmute restores them). Pause ducks music and
  ambience to 35 %; the main menu keeps ambience at 25 %; a hidden tab suspends the context.
- **Modules** (`use()`; each gets `{ ac, buses, voices, config, audio }` once the context exists, plus `setMode`,
  `update`, `dispose`): `Music`, `Ambience`, `SoundEvents`, `MovementSounds`. Each builds its loops exactly once per
  context; state changes only move gains and filters (tests check that restarts never add loops).
- **One-shots** (`voices.js`): a recipe adds enveloped partials (`tone`, `noise`) to a voice; every partial starts and
  ends at gain 0 (linear attack, exponential decay to 1e-4, then 0). At `maxVoices` (14) a lower-priority voice is
  faded out in ~20 ms to make room; equal priority → the new detail sound is skipped. When a voice's last source
  ends, all its nodes are disconnected. Positional sounds use a `PannerNode` (equal-power, linear distance); a
  positional sound beyond `maxDistance` from the listener is not scheduled at all.
- **Positional audio without `THREE.AudioListener`.** The plan named three's audio classes; they were not used
  because they attach to the render camera and create one context at construction (before any gesture). Instead,
  `AudioManager` moves the Web Audio listener itself at 10 Hz (glided): position = the character's head, forward =
  the camera's flattened view direction (`camera.matrixWorld` −Z column).
- **No audio calls in systems.** Systems only emit events; `soundEvents.js` maps them (a unit test fails if any file
  outside `src/audio/` and `Game.js` imports audio code). Events added for audio in Phase 12:
  `infra:stateChanged.quiet`, `firewall:rulesChanged { byPlayer }`, `firewall:breach { type, near }`,
  `security:warning { source }`, `challenge:unlocked { level }`, `ui:navigate { id }`, `ui:activate { id, kind }`.
- **Accessibility:** every sound has a visual twin (toast, panel, HUD, pendant, door, packet effect); mute status is
  visible in the HUD (`ui/SoundStatus.js`). Full inventory, event map and listening protocol: `docs/AUDIO.md`.

### 5.10 Persistence
`localStorage` key `fouye:v1` stores `{ version: 1, settings, progress: { levelStars }, discoveredTerminals }`
(`settings` since Phase 5; `progress.discoveredTerminals` since 6.3, validated against `content/terminals.js`;
`progress.flags` (first steps, one-time hints) since 7.4; `sandbox.firewallRules` since Phase 8, validated rule by rule;
`sandbox.iamAttachments` since Phase 9, unknown policy ids dropped; `progress.levels` { n: { stars 0–3, completed } }
since Phase 10, validated on load; missions never write the `sandbox` section). `utils/storage.js` reads once at boot and writes per section on
change. A corrupt value, a wrong version or blocked storage (private mode) reads as `{}` and the
defaults apply, so the game never fails to start because of saved data. `core/Settings.js` validates
every value against `SETTINGS_SCHEMA` (type, min/max, allowed options) on load and on `set`.

Quality presets (`QUALITY_PRESETS`, applied by `applySettings`):

| Preset | Max pixel ratio | Bloom | Shadow map | Shadow radius | Dust particles |
|---|---|---|---|---|---|
| low | 1 | off | 1024 | 1.5 | 250 |
| medium | 1.5 | on | 2048 | 2.5 | 450 |
| high (default) | 2 | on | 2048 | 3 | 700 |

## 6. Performance budget

| Metric | Target |
|---|---|
| Frame rate | 60 FPS on an integrated laptop GPU at 1080p, Medium quality |
| Draw calls | < 150 per frame (`renderer.info.render.calls`) |
| Triangles | < 300k per frame |
| Shadow casters | 1 light, 1 shadow map |
| JS heap | stable over 10 minutes of play (no growth = no leaks) |
| Initial load | < 3 s on localhost; total assets < 10 MB |

**Measured baseline (11G.7, production build, AC power, 1280×720 @ 2×, `tests/browser/t11gperf.mjs`):** 60 FPS with
frame p99 16.8 ms at all 7 measured locations in Low, Medium and High; CPU work per frame ≤ 3.7 ms (p95); draw
calls 106–136; triangles 85–91k; 87 geometries, 7–20 textures, 44–47 programs; JS heap 20–26 MB; main menu ready
0.66 s after navigation; no growth of GPU resources, DOM nodes, listeners or heap over 5 menu ⇄ play cycles. On
battery with Low Power Mode, High at 2× density is GPU fill-rate bound (47–60 FPS); Medium holds 60.

Techniques: shared materials and geometries, `InstancedMesh`, merged static geometry
(`BufferGeometryUtils.mergeGeometries`) for scenery, frustum culling (on by default), and a
tight shadow camera frustum that follows the player.

## 7. Testing strategy

| Kind | Scope | How |
|---|---|---|
| Unit | `simulation/*`, `physics/collide.js`, `core/EventBus.js`, `core/Loop.js` (injected fake scheduler), `core/InputManager.js` (fake EventTargets), `content/controls.js`, `player/*` (fake input; three.js math runs in Node), `physics/*`, `companion/*` (fake player), `core/StateMachine.js`, `core/Settings.js` + `utils/storage.js` (in-memory backend), `ui/UIManager.js` and `ui/LoadingScreen.js` (fake DOM), `interaction/*` (targeting, prompts, terminals ↔ world), `core/Progress.js`, `simulation/infrastructure/*`, `content/terminals.js` (accuracy rules), `utils/math.js`, `scoring.js` | `npm test` → `node --test "tests/**/*.test.js"` |
| Build | Whole app bundles | `npm run build` |
| Manual | Visual/interactive modules | Acceptance-criteria checklist in `TASKS.md`, run in the browser with `?debug` |
| Smoke | Regressions | Load → menu → Free Roam → move/look/collide → interact → pause → each level start |
| Browser (scripted) | Real key events in headless Chrome: journey, world walk, every key, accessibility, performance, 11F acceptance | `node tests/browser/<script>.mjs [url]` (§5.8c–d) |
| Audio (Phase 12) | Unit: fake Web Audio (`tests/helpers/fakeAudio.js`) records nodes, automation and source start/stop. Browser: `t12audio.mjs` (state, events, loops, offline renders, analyser levels, settings, movement), `t12perf.mjs` (audio on vs `?noaudio`). Automated checks measure state and signals only; listening is a separate manual protocol (`docs/AUDIO.md` §7) | `npm test`; `node tests/browser/t12audio.mjs [url]` |
| Human usability | 3–5 first-time players, 10 tasks, SEQ/SUS | `docs/USABILITY_TEST_PROTOCOL.md` (not yet run) |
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
| Interpolation: lerp, exponential damping, quaternion slerp, smoothstep | Camera, character turning, spawn ease-in (13.4) | `utils/math.js` (proved frame-rate independent in tests), `PlayerController.js` (slerp), `ThirdPersonCamera.js` (incl. `introGlide`) |
| Inverse kinematics (analytic two-bone, law of cosines) | Character legs | `player/CharacterAnimator.js` (`solveLeg`) |
| Bounding volumes (AABB, capsule), collision response (MTV), wall sliding | Collision | `physics/collide.js` (`circleVsAABB`), `physics/CollisionWorld.js`, `PlayerController.js` (velocity projection) |
| Tunneling and sub-stepping | Collision | `physics/CollisionWorld.js` (`moveCharacter`), tested at dt = 0.1 s |
| Projectile kinematics, exact constant-acceleration integration | Jumping | `player/PlayerController.js` (`jumpSpeed`, airborne step) |
| Animation blending (layered, damped weights; blend targets before IK) | Character | `player/CharacterAnimator.js` |
| Secondary motion (damped spring / pendulum) | Twists, pendant | `player/CharacterAnimator.js` (hair + pendant bones) |
| Procedural modeling: surfaces of revolution from radius functions | Character + dog anatomy | `utils/lowpoly.js` (`sculpt`), `CharacterModel.js`, `DogModel.js` |
| Texture atlas, UV mapping, software rasterization with anti-aliasing | Tattoos, bandana | `player/tattooAtlas.js`, `utils/lowpoly.js` (`bake` uvRect) |
| 2D shapes → extruded, bevelled geometry (with holes) | Pendant | `player/SecurityPendant.js` |
| PBR metals + image-based lighting (PMREM) | Gold chain/pendant, dog collar | `world/reflectionMap.js` |
| Emissive materials as state indicators | Pendant shield | `player/SecurityPendant.js` |
| Steering behaviors (arrive, separation) | Dog companion | `companion/DogController.js` |
| Quadruped gaits as phase-offset oscillators (trot ↔ gallop blend) | Dog companion | `companion/DogAnimator.js` |
| Ray casting (slab method) | Camera collision | `physics/collide.js` (`rayVsAABB`), `player/cameraPlacement.js` (head ray + parallel waist ray for line of sight to the body, 11G.10); interaction deliberately uses a proximity + facing test instead (§5.4) |
| Dot product as a facing / side test (cos θ without trigonometry) | Interaction targeting | `interaction/targeting.js` (player facing ≥ 0.3, screen side ≥ 0), unit tested |
| HDR emissive highlight + additive blending, opacity fading | Interaction highlight | `interaction/Highlighter.js` |
| Camera framing: interpolating the orbit pivot toward a point of interest | Inspect (W) | `player/ThirdPersonCamera.js` (`focusOn`, `_applyFocus`) |
| Per-instance attributes (`instanceColor`) | Status beacons, server-rack lights | `visuals/InfrastructureVisuals.js`, `world/props/WorldKit.js` |
| Shader variants depend on light count: dim lights by intensity, never by visibility | Infrastructure lights | `visuals/InfrastructureVisuals.js` |
| Soft-knee bloom threshold (bright-pass `smoothstep` width) | Renderer | `core/Renderer.js` (fixes bloom flashing with pulsing neon, K44) |
| Lighting models (ambient/hemisphere, directional, point; PBR `MeshStandardMaterial`) | Lighting | `world/Lighting.js` (since Phase 4) |
| Shadow mapping (depth map from light, PCF filtering, shadow acne/bias) | Lighting | `core/Renderer.js` (two-pass, PCF), `world/Lighting.js` (ortho frustum, bias, normalBias 0.045) |
| Flat vs smooth shading, normals | Low-poly materials | `world/materials.js` (flat world), `utils/lowpoly.js` (smooth characters) |
| Emissive materials, tone mapping, sRGB color space | Materials, renderer | `core/Renderer.js` (sRGB, ACES, exposure); emissive used lightly in `DevTestScene.js` |
| Fog and atmospheric depth | Environment | `world/Environment.js` |
| Parametric curves (Catmull-Rom splines) | Network cables, packet paths | `world/World.js` (`_buildNetwork`: tubes along `CatmullRomCurve3`), `world/network/campusNetwork.js` |
| Arc-length parameterization (constant speed along a curve) | Packets | `visuals/PacketRenderer.js` (`getPointAt`, high-resolution `arcLengthDivisions`) |
| Shortest path on a weighted graph (Dijkstra) | Packet routing | `simulation/network/NetworkGraph.js` (`findPath`), unit tested |
| Projecting 3D points to the screen (view-projection, NDC → pixels) | Network view labels | `ui/NetworkOverlay.js` |
| Fixed-step simulation, prewarming | Traffic | `simulation/network/trafficGen.js` (`prewarm`) |
| CPU particle system (explicit Euler + gravity, pooled, instanced, additive fade) | Denied packets shatter | `visuals/FirewallGateFX.js` |
| Color crossfade without hue mud (weighted blend instead of linear lerp) | Gate field flash | `visuals/FirewallGateFX.js` |
| Animating a shader uniform from game state | Gate field color | `visuals/FirewallGateFX.js` (`uniforms.color`) |
| Hierarchical transforms per instance (root × local matrices) for animated characters | Team avatars | `visuals/NpcCrowd.js` |
| Procedural animation with easing (smoothstep) and damped oscillation | Vault doors | `visuals/VaultDoorFX.js` |
| Waypoint path following at constant speed | Team avatars | `simulation/iam/accessRoutine.js` |
| GPU instancing | Packets, server racks | `world/props/WorldKit.js` (32 racks + 96 light strips = 2 draw calls), `visuals/PacketRenderer.js` (≤ 400 pooled packets = 1 draw call) |
| Particle systems (`Points`) | Data dust | `world/Environment.js` (`createDust`, GPU-animated; `setDustCount` uses the draw range) |
| Post-processing (render targets, bloom) | Bloom (Should tier) | `core/Renderer.js` (4.7) |
| Procedural animation (distance-driven gait, planted feet, idle, jump, landing) | Character walk, pulsing lights | `player/CharacterAnimator.js` |
| Frustum culling, draw-call batching, geometry merging, vertex colors | Optimization | `player/CharacterModel.js` (~50 parts → 19 meshes via `mergeGeometries`), `CollisionWorld` debug lines (1 call); more in Phase 12 |
| Following shadow frustum + texel snapping | Lighting | `world/Lighting.js` (`snapToTexelGrid`, unit tested) |
| Custom GLSL shaders (sky gradient + procedural stars, GPU-animated particles, energy field) | Environment, firewall gate | `world/Environment.js`, `world/props/infrastructure.js` |
| Exponential fog | Environment | `world/Environment.js` (FogExp2 matched to the horizon color) |
| Static batching (merge per material) | World | `world/StaticBatch.js` (525 parts → 8 meshes) |
| Key / fill / ambient + image-based lighting, point-light falloff | Lighting | `world/Lighting.js`, `world/reflectionMap.js` |
| Mipmaps + anisotropic filtering, repeating textures | Floor | `world/Environment.js` (`createFloor`) |
| Post-processing: render targets + bloom | Renderer | `core/Renderer.js` (`enableBloom`) |
| Shader warm-up (pre-compiling GLSL programs, `KHR_parallel_shader_compile`) | Boot | `Game.js` (`renderer.compileAsync` behind the loading screen) |
| Scalable rendering quality (pixel ratio, shadow-map resolution and PCF radius, bloom on/off, particle count) | Settings | `core/Settings.js` (`QUALITY_PRESETS`), `modes/GameFlow.js` (`applySettings`), `world/Lighting.js` (`setShadowQuality`), `world/Environment.js` (`setDustCount`) |
| Attract-mode camera on a circular orbit (parametric circle, `lookAt`) | Main menu | `modes/MenuMode.js` |
| Texture atlas + text rendered to a canvas texture (mipmaps, anisotropy), merged quads | Campus signage | `visuals/SignRenderer.js` (48 sign faces → 1 draw call) |
| Spherical-coordinate camera with exponential zoom, eased rates and goal transitions; multi-ray collision lift | Camera | `player/ThirdPersonCamera.js`, `player/cameraPlacement.js`, `player/CameraModes.js` |
| World-to-screen projection for HUD labels (overview districts, "You") with overlap-free layout | Overview | `ui/CameraHud.js`, `ui/labelLayout.js` |
| Procedural water (wave field + glints in a fragment shader, with three's fog chunks) | Harborwalk | `world/props/campusBuildings.js` (`waterMaterial`) |
| Geometry by transforming primitives (tilt + turn baked into vertices) and pixel-font meshes | Beacon monument, CLOUD CAMPUS letters | `world/props/beaconMonument.js`, `world/props/pixelLetters.js` |
| Graph search (A*) on a waypoint graph + segment–AABB slab tests for line of sight | Navigation | `navigation/pathfinding.js` |
| 2D raster compositing (offscreen layer + blit) instead of a second 3D render | Minimap | `ui/Minimap.js`, `ui/map/mapPainter.js` |
| Orthographic top-down projection as a 2D viewport transform (and its inverse for picking) | Minimap, campus map | `ui/map/mapModel.js` (`mapTransform`) |
| Closest free point against radius-expanded AABBs (ring search) | Map waypoints never inside buildings/water | `navigation/pathfinding.js` (`snapToWalkable`) |
| Hierarchical transforms + easing for a one-shot procedural animation (parent-bone spin, smoothstep, \|sin\| hops) | Byte celebrates a completed mission (10.7) | `companion/DogAnimator.js` (`celebrate`) |
| Spatial (3D) audio: listener transform from the camera, PannerNode equal-power panning, linear distance attenuation (silent beyond maxDistance) | District beds, packet ticks, doors, power switches, Byte | `audio/synth.js` (`panner`), `audio/AudioManager.js` (`_moveListener`), `audio/ambience.js` |
| Animation-synchronised events: gait phase crossing (foot plants at 0 / 0.5) as sound markers | Footsteps, Byte's paws | `audio/movementSounds.js` |
| Signal envelopes (linear attack, exponential decay) and parameter ramps against discontinuities ("clicks") | Every synthesized sound, volume changes | `audio/voices.js` (`envelope`), `audio/AudioManager.js` (`rampGain`) |

## 9. Conventions recap
- 1 unit = 1 m, Y up, right-handed coordinates; the forward direction of models is −Z.
- Scratch math objects live at module scope (`const _v = new Vector3()`), never `new` inside `update`.
- Each zone and level returns a `dispose()` that removes its objects from the scene and frees GPU
  resources (`utils/dispose.js`).
- Config values come from `src/config.js`. In debug mode, lil-gui can tweak them live.
