# FOUYE — System Architecture

A short tour of how the code is organised and how one frame runs. The detailed reference, with every module
and interface, is [ARCHITECTURE.md](../../ARCHITECTURE.md).

## 1. Stack

| Layer | Choice |
|---|---|
| Rendering | Three.js r187 `WebGLRenderer` (WebGL 2) — the only runtime dependency |
| Language | Vanilla JavaScript (ES modules); no framework, no TypeScript |
| UI | HTML and CSS panels over the canvas |
| Audio | Web Audio API; every sound synthesised in code |
| Build | Vite (development dependency only) |
| Tests | Node's built-in test runner (413 unit tests) and scripted headless-Chrome checks |

About 140 source modules (≈ 19,500 lines) in `src/`, grouped by responsibility:

```
src/
  core/        Renderer, Loop, EventBus, InputManager, StateMachine, Settings, Progress, Debug (lazy)
  world/       Campus, lighting, environment, static batching, props
  player/      Character model, animator (IK), controller, third-person camera, camera modes
  companion/   Byte: model, animator, steering controller
  physics/     Collision maths (pure) and the collision world
  interaction/ Targeting, highlights, terminals, and controllers for each simulation
  simulation/  Pure logic: network graph, traffic, infrastructure, firewall, IAM, challenge missions, scoring
  visuals/     3D views of simulation state: packets, gate effects, vault doors, team avatars, signs
  navigation/  Waypoint graph, A* pathfinding, route guidance
  modes/       GameFlow (state machine), menu, Free Roam, tutorial, Challenge Mode
  ui/          HUD, panels, minimap and campus map, overlays
  audio/       AudioManager, voices, synthesised effects, ambience, music, event wiring
  content/     All teaching text, glossary, controls, credits (no text in systems)
```

## 2. Principles

1. **Layers.** Core → world and player → systems → simulations → modes → UI. A lower layer never imports a higher one.
2. **One lifecycle.** Every system has `constructor(ctx)` → `update(dt, elapsed)` → `dispose()`.
3. **Context, not globals.** Shared services travel in one `ctx` object. `window.FOUYE` exists only with `?debug`.
4. **Events, not reach-ins.** Systems publish and subscribe on an `EventBus`.
5. **Logic apart from presentation.** Firewall, IAM, traffic and scoring are pure JavaScript with no Three.js or
   DOM imports, so they are unit tested in Node. The 3D and UI layers only show their results.
6. **Data-driven content.** Terminals, rules, policies, missions and the glossary are plain data in `src/content/`.

## 3. Composition

`Game.js` is the composition root: it builds `ctx`, creates every system and registers it with the loop, with an
order and a condition saying in which game states it runs.

```mermaid
flowchart LR
  subgraph Core
    Loop --> Input[InputManager]
    Loop --> Flow[GameFlow<br/>state machine]
    Bus[(EventBus)]
  end
  subgraph Play
    Player[Player<br/>controller · animator · IK] --> Collision[CollisionWorld]
    Camera[Third-person camera] --> Collision
    Byte[Companion]
    Interaction[InteractionSystem]
  end
  subgraph Simulation["Simulation (pure JS)"]
    Infra[CloudInfrastructure]
    Traffic[Network graph + traffic]
    FW[FirewallEngine]
    IAM[IAMEngine]
    Missions[Challenge missions + scoring]
  end
  subgraph Views
    Visuals[Packets · gate FX · doors · avatars]
    UI[HUD · consoles · map]
    Audio[AudioManager]
  end
  Interaction -- interact:* --> Bus
  UI -- commands --> Simulation
  Simulation -- results --> Bus
  Bus --> Visuals
  Bus --> UI
  Bus --> Audio
  Missions -- challenge:* --> Bus
```

## 4. One frame

`renderer.setAnimationLoop` calls the loop with a high-resolution timestamp.

1. `dt = min(elapsed since last frame, 0.1 s)` — the clamp stops a background tab from teleporting the player
   through walls.
2. Systems update in a fixed order:

| Order | System | Notes |
|---|---|---|
| −100 | Input | Collects this frame's held and pressed actions |
| −90 | GameFlow | Pause, menus, tutorial, Challenge Mode |
| 0 | Player | Controller → collision → animator, so later systems see a collision-free position |
| 5 | Companion | Follows this frame's player position |
| 8 | Interaction | What the player is facing and can act on |
| 10 | Camera | After the player, so there is no one-frame lag; camera collision included |
| 20 | World, simulations, visuals, HUD | Infrastructure, traffic, firewall, IAM, navigation, minimap |
| 21 | Audio | Listener follows the camera at 10 Hz |
| 1000 | Debug | Only with `?debug` |

3. Render: `composer.render()` when bloom is on, otherwise `renderer.render(scene, camera)`.

## 5. Game states

`BOOT → MENU ⇄ FREE_ROAM ⇄ PAUSED`, enforced by a state machine that rejects any other transition. A Challenge
mission is a layer inside Free Roam, not a separate state, so movement, camera, map and consoles behave the
same in missions. Missions snapshot the sandbox at start and restore it on exit. In PAUSED only input, flow and
rendering run, so the world freezes and resumes without a jump.

## 6. Example: one firewall decision

1. The player edits a rule in the Security Console. The UI calls the pure `FirewallEngine` (`add`, `update`,
   `move`, `remove`), which reports the change; the controller emits `firewall:rulesChanged`.
2. A packet from the traffic simulation reaches the gate. `FirewallController` asks `engine.check()`: rules are
   tested top to bottom, the first match decides, and anything no rule matches is denied.
3. The controller adds a line to the console's "Recent decisions", plays the gate effect it owns (the packet
   passes, or shatters against the field), and emits `firewall:verdict`. If an attack reaches the app it also
   emits `firewall:breach`, `security:indicator` and a warning toast.
4. Other systems react on their own: the audio plays the allow or block sound, the pendant turns red on a
   breach, and Mission 2 (if running) counts the decision towards the wave score.

None of these listeners knows about the others. Starting the game with `?noaudio`, for example, changes nothing
else.

## 7. Resources and performance

- Every system that allocates GPU memory frees it in `dispose()`.
- Hot loops reuse module-level scratch vectors; nothing is allocated per frame.
- Scenery is merged per material (`StaticBatch`), repeated objects are instanced, and 48 signs share one texture
  atlas.
- Budget: 60 FPS, at most 150 draw calls, under 300 k triangles, no memory growth. The release build stays within
  it (see [PROJECT_OVERVIEW §5](PROJECT_OVERVIEW.md#5-results)).

## 8. Testing

| Kind | What | How |
|---|---|---|
| Unit | Simulation, maths, collision, input, state machine, settings, content accuracy, audio (with a fake Web Audio) | `npm test` |
| Browser | Real key presses in headless Chrome: journey, every key, world walk, accessibility, challenges, audio, performance, a 10-minute soak | `node tests/browser/<script>.mjs <url>` |
| Human | Usability protocol with first-time players | [USABILITY_TEST_PROTOCOL.md](../USABILITY_TEST_PROTOCOL.md) (not yet run) |
