# FOUYE — Progress Tracker

## Current status

| | |
|---|---|
| **Current phase** | Phase 1 — Core engine foundation (complete, awaiting approval) |
| **Next task** | 2.1 `core/Input.js` (after approval of Phase 2) |
| **Branch** | `phase-1/core-engine` |
| **Last milestone reached** | — (M1 is at the end of Phase 4) |
| **Last updated** | 2026-12-01 |

### Phase overview
| Phase | Name | Status |
|---|---|---|
| 0 | Inspection and planning | ✅ Done (approved 2026-12-01) |
| 1 | Core engine foundation | ✅ Done (awaiting approval) |
| 2 | Input, character, third-person camera | ⏳ Not started |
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
- **Not covered by automation:** real mouse/keyboard interaction, real monitors at other refresh
  rates, and browsers other than Chrome. These are listed as manual checks.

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

**Phase 1 test totals:** 22/22 unit tests pass · build passes · 0 console warnings/errors in dev and
production (except the intentional context-loss warning and the expected errors in the no-WebGL
test).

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

---

## Session log

### 2026-12-01 — Session 1
- Inspected the project and wrote the full documentation set and roadmap.
- Committed the planning documents (user approved).

### 2026-12-01 — Session 2 (Phase 1)
- Fast-forward merged `docs/development-plan` → `main`; created `phase-1/core-engine`.
- Completed Tasks 1.1–1.7 (details above).
- **Next:** wait for user approval → Phase 2, Task 2.1.
