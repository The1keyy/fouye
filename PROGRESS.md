# FOUYE — Progress Tracker

## Current status

| | |
|---|---|
| **Current phase** | Phase 0 — Planning (complete, awaiting approval) |
| **Next task** | 1.1 Remove the template boilerplate (after approval) |
| **Last milestone reached** | — |
| **Last updated** | 2026-12-01 |

### Phase overview
| Phase | Name | Status |
|---|---|---|
| 0 | Inspection and planning | ✅ Done (awaiting approval) |
| 1 | Core engine foundation | ⏳ Not started |
| 2 | Input, character, third-person camera | ⏳ |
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
- Source is still the **unmodified Vite vanilla template**: `src/main.js` (template markup),
  `src/counter.js`, `src/style.css` (296 lines of template CSS), `src/assets/{hero.png,
  javascript.svg, vite.svg}`, `public/{favicon.svg, icons.svg}`.
- **Three.js isn't imported anywhere yet.**
- `npm run build` succeeds (verified).
- Bundled Three.js add-ons are confirmed available without new dependencies:
  `stats.module.js`, `lil-gui.module.min.js`, `UnrealBloomPass`, `EffectComposer`, `OutputPass`,
  `Capsule`, `Octree`.

---

## Completed work

### Phase 0 — Planning
- **0.1** Inspected the project structure, dependencies, git state, and build.
- **0.2** Created the planning documents: `CLAUDE.md`, `GAME_DESIGN.md`, `ARCHITECTURE.md`,
  `TASKS.md`, `PROGRESS.md`.
- *Tested:* `npm run build` passes on the untouched template. No source code was changed.

---

## Known issues

| ID | Issue | Severity | Planned fix |
|---|---|---|---|
| K1 | Vite template boilerplate still present (counter, hero image, template CSS, title "fouye") | Low | Task 1.1 |
| K2 | No `test` script in `package.json` | Low | Task 1.4 |
| K3 | No git remote, so there is no off-machine backup | Medium | User to add a GitHub remote when convenient |
| K4 | Template CSS uses `color-scheme: light dark`, which could tint UI in light mode | Low | Removed in Task 1.1 |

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

---

## Session log

### 2026-12-01 — Session 1
- Inspected the project and wrote the full documentation set and roadmap.
- Committed the planning documents (user approved).
- **Next:** wait for user approval → Phase 1, Task 1.1.
