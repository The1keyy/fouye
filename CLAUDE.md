# CLAUDE.md — FOUYE Development Instructions

These rules are permanent. They apply to every development session on FOUYE.
Read this file first, then `PROGRESS.md` (where we are), then the relevant phase in `TASKS.md`.

## Project in one paragraph

FOUYE is a browser-based, third-person 3D educational game. It teaches cloud computing and
cybersecurity through exploration and hands-on simulations. It is a solo university Computer
Graphics capstone built with **Three.js + vanilla JavaScript (ES modules) + Vite + HTML/CSS +
WebGL + Web Audio API**, versioned with Git. See `GAME_DESIGN.md` for the game and
`ARCHITECTURE.md` for the code structure.

## Document map

| File | Purpose | When to update |
|---|---|---|
| `CLAUDE.md` | Permanent working rules | Only when the user changes a rule |
| `GAME_DESIGN.md` | Vision, mechanics, levels, content | When a design decision changes |
| `ARCHITECTURE.md` | Structure, systems, conventions, CG concept map | When a module is added or an interface changes |
| `TASKS.md` | Phased checklist and acceptance criteria | Tick boxes as tasks finish; add tasks you discover |
| `PROGRESS.md` | Current status, completed work, known issues, decision log | **After every completed task** |
| `UI_UX_AUDIT.md` | Phase 11A usability findings (IDs, severity, fixing phase) | When a finding is fixed or new issues are found |
| `DESIGN_SYSTEM.md` | Visual/interaction rules, tokens, components, wayfinding, accessibility | When a token or component rule changes (tokens live in `src/ui/styles/tokens.css`) |

## Workflow rules

1. **One module at a time.** Work only on the current task in `TASKS.md`. Don't start the next
   task or phase until the current one meets its acceptance criteria.
2. **Get approval at phase boundaries.** Stop at the end of each phase. Summarize what was done
   and wait for the user's approval before starting the next phase.
3. **Don't build the whole game in one go.** Ship a small, working, testable piece each time.
4. **Preserve working functionality.** Never break what already works. If a refactor is needed,
   do it as its own step and re-verify the earlier acceptance criteria it touches.
5. **Test before moving on** (see "Definition of done").
6. **Update the tracker.** After every completed task:
   - tick the task in `TASKS.md`
   - add an entry to `PROGRESS.md` (what changed, how it was tested, known issues)
   - update `ARCHITECTURE.md` if a module or interface was added or changed
7. **Explain the graphics.** When you implement a computer graphics concept, explain it twice:
   - in the code: a short `// CG CONCEPT:` comment block at the point of use
   - in your reply: 2–5 plain sentences on what it is and why it was used
   Then add a row to the "Computer graphics concept map" in `ARCHITECTURE.md`. The student
   will use these explanations in the capstone report and the oral defense.
8. **Git.** At the end of each task, propose a commit message in Conventional Commit style
   (`feat(player): add third-person camera`). Commit only when the user approves. Never commit
   `node_modules`, `dist`, or secrets.
9. **Ask, don't guess** when a design decision isn't covered by `GAME_DESIGN.md`. Offer a
   recommended option.

## Definition of done (every task)

A task is done only when **all** of these hold:

- [ ] `npm run dev` starts, and the browser console has no errors or warnings caused by the change
- [ ] `npm run build` succeeds
- [ ] `npm test` passes (once the test script exists, from Phase 1 onward)
- [ ] the task's acceptance criteria in `TASKS.md` have been checked one by one
- [ ] performance stays within budget: ~60 FPS on a typical laptop, no growing memory/draw-call count
      (check with `?debug` Stats and `renderer.info`)
- [ ] earlier features still work (do a quick smoke test: load, move, look around, open the menu)
- [ ] `TASKS.md` and `PROGRESS.md` are updated

## Technical rules

### Dependencies
- Runtime dependency: **`three` only**. Development dependency: **`vite` only**.
- Use what already ships inside `three` (no install needed): `three/addons/...`
  (e.g. `UnrealBloomPass`, `Capsule`, `GLTFLoader`) and
  `three/addons/libs/stats.module.js`, `three/addons/libs/lil-gui.module.min.js`.
- Unit tests use Node's built-in runner (`node --test`), so no test framework is needed.
- Any new npm package needs the user's explicit approval and a reason written in `PROGRESS.md`.
- No frameworks (React/Vue), no physics engines, no TypeScript migration, no CSS frameworks.

### Code style
- ES modules, vanilla JS, **2-space indent, single quotes, no semicolons** (matches the Vite template).
- One class or one cohesive module per file. Files stay under ~300 lines; split them if they grow.
- `PascalCase.js` for classes (`PlayerController.js`), `camelCase.js` for data/util modules.
- JSDoc on every public class, method, and exported function.
- All tunable numbers (speeds, distances, colors, timings) go in `src/config.js` or the module's
  top-level `const` block. Avoid magic numbers in logic.
- Units: **1 unit = 1 meter**. Y is up. The player is ~1.8 m tall.

### Architecture rules (details in `ARCHITECTURE.md`)
- Systems follow the lifecycle `constructor(ctx)` → `update(dt, elapsed)` → `dispose()`.
- Pass shared services through the `ctx` (context) object. No hidden globals or singletons.
  `window.FOUYE` exists only in debug mode.
- Systems talk through the `EventBus`, not by reaching into each other.
- **Simulation logic** (firewall rules, IAM evaluation, scoring, objectives) is pure JS with no
  `three` or DOM imports, so it can be unit tested in Node.
- UI is HTML/CSS overlaid on the canvas, not drawn in WebGL.
- Everything that allocates GPU resources must free them in `dispose()`
  (`geometry.dispose()`, `material.dispose()`, `texture.dispose()`).
- Don't allocate objects in hot loops (`update`). Reuse scratch `Vector3`/`Quaternion`s declared
  at module scope.
- Clamp the frame delta: `dt = Math.min(dt, 0.1)`.
- Debug tooling: a system exposes tweakables by implementing `addDebugControls(debug)`. Never
  import `core/Debug.js` statically; it must stay in its own lazily loaded chunk.
- Smoothing: use `damp`/`dampFactor` from `utils/math.js` (frame-rate independent), never a fixed
  per-frame `lerp(a, b, 0.1)`.

### Controls (keyboard-first, two-handed; full table in GAME_DESIGN.md §4)
- Right hand moves: `↑ ↓ ← →` (camera-relative), `Shift` sprint, `Space` jump.
  Left hand acts: `Q`/`R` rotate camera, `W` inspect, `E` interact, `A` network view, `S` security
  config, `D` resource info, `F` execute. Also `Tab` objectives (hold), `Esc` pause/close, `M` mute,
  `C` camera reset. **WASD never moves the character.** The mouse is optional.
- Approved additions (2026-12-02, built in 11D/11F): `Z`/`X` zoom, `T`/`G` tilt, `V` overview camera,
  `N` full campus map.
- Key codes appear **only** in `config.input.bindings`. Gameplay code uses action names through
  `InputManager`: `isActionDown()` for held controls, `wasActionPressed()` for single-press ones.
  Never hard-code a key or listen to `keydown` directly in a system.
- Any on-screen key text comes from `content/controls.js` (`resolveControls`, `promptFor`), so
  rebinding updates every guide. When a task implements an action, set its `available: true` there.
- New UI panels must call `input.setEnabled(false)` while open (restores browser keyboard
  behavior and stops movement) and must be fully keyboard-navigable.

### Rendering defaults
- `WebGLRenderer` (not WebGPU) with `antialias: true`, `outputColorSpace = SRGBColorSpace`,
  `ACESFilmicToneMapping`, and pixel ratio capped at `Math.min(devicePixelRatio, 2)`.
- Shadows: `PCFShadowMap` with `light.shadow.radius` for softness (`PCFSoftShadowMap` was removed
  in r0.187). Use the `setAnimationLoop` timestamp, not `THREE.Clock` (deprecated in r0.187).
- One shadow-casting directional light, whose shadow camera follows the player (texel-snapped).
  Other lights don't cast shadows.
- World scenery goes through `WorldKit`/`StaticBatch` (merged per material; every solid prop registers a
  collider). Draw calls are measured per frame including shadow and bloom passes; keep ≤ 150.
- Low-poly look: `flatShading` and simple materials. Share and reuse geometries and materials.
  Use `InstancedMesh` for repeated objects (packets, server racks, props).

### Character art rules (details in GAME_DESIGN.md §8.1–8.3)
- The player is an athletic, dark-skinned adult streetwear cloud engineer (shirtless, tattooed,
  barrel twists + red bandana, black cargo pants, black/red sneakers, gold Cuban chain with the
  cloud-shield-keyhole pendant); the companion is the muscular dog Byte with a vintage chain.
  Keep representation respectful and natural, and the content school-appropriate; no real brands or
  institution names (the 11E university-name exception was withdrawn by the user on 2026-12-05).
- Build characters with `utils/lowpoly.js` (`sculpt` smooth surfaces, merged per bone). Budgets:
  player ≤ 18,000 triangles, dog ≤ 7,000. Keep bone names stable (animators depend on them).
- Keep rendering (`*Model`), animation (`*Animator`), behavior/movement (`*Controller`) and input separate.
- Simulations drive the pendant ONLY via the `security:indicator` event (ARCHITECTURE §5.3c).

### Educational content rules
- Keep all teaching text in `src/content/`, never hard-coded in systems.
- Keep it vendor-neutral and factually correct: generic terms ("object storage", "load balancer"),
  no AWS/Azure/GCP logos or branding.
- Keep explanations short (2–4 sentences per panel) and tied to what the player just saw.

## Commands

```bash
cd fouye
npm run dev       # dev server (http://localhost:5173)
npm run dev -- --open
npm run build     # production build to dist/
npm run preview   # serve the production build
npm test          # unit tests (node --test "tests/**/*.test.js")
```

Debug mode: open `http://localhost:5173/?debug` for the FPS stats panel, the lil-gui tweak panel,
collider wireframes, and `window.FOUYE`.

## Scope guard

This is a solo student project. Prefer the simplest thing that works and looks good. If a feature
would take more than about 2 sessions, propose a smaller version first. The Must/Should/Could
tiers in `GAME_DESIGN.md` decide what gets cut when time is short.
