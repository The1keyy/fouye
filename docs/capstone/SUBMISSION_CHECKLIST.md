# FOUYE — Submission Checklist

Status on 2026-12-04, branch `phase-13/release`. A ticked box has evidence in the linked file. An open box says
who or what it is waiting for.

## Software

- [x] Runs in the browser from the live site: <https://the1keyy.github.io/fouye/> (13/13 black-box checks,
      `tests/browser/t13deployed.mjs`)
- [x] Builds from a clean clone: `npm ci && npm test && npm run build`. The deploy workflow does this on every
      deployment
- [x] Unit tests: 413/413 (`npm test`)
- [x] Scripted browser suites pass on the release build with 0 console warnings ([PROGRESS.md](../../PROGRESS.md),
      Phase 13)
- [x] Performance budget met: 60 FPS, ≤ 150 draw calls, no growth over 10 minutes
      ([PROJECT_OVERVIEW §5](PROJECT_OVERVIEW.md#5-results))
- [x] Only the approved dependencies: `three` at runtime, `vite` for development
- [x] No credentials, personal data or local paths in the repository or the deployed build (scanned)
- [x] Debug tools compiled out of the public build; `?debug` does nothing there
- [x] Graceful message when WebGL 2 is not available (`tests/browser/t13nowebgl.mjs`)
- [x] Chrome, Edge and Firefox: 16/16 smoke test each ([CROSS_BROWSER_REPORT](../CROSS_BROWSER_REPORT.md))
- [ ] **Safari:** not tested. *Waiting for the owner* to turn on Safari → Settings → Developer → "Allow remote
      automation". Then run `node tests/browser/t13browsers.mjs safari http://localhost:5198/`

## Documentation

- [x] [README](../../README.md): overview, live link (checked), screenshots from the real build, controls, local
      setup, credits
- [x] [PROJECT_OVERVIEW](PROJECT_OVERVIEW.md): goals, audience, scope, results, limitations
- [x] [GRAPHICS_CONCEPTS](GRAPHICS_CONCEPTS.md): the CG concept map, with a source file for each technique
      (and `// CG CONCEPT:` comments in the code)
- [x] [SYSTEM_ARCHITECTURE](SYSTEM_ARCHITECTURE.md): modules, frame order, events, testing
- [x] [GAME_DESIGN](../../GAME_DESIGN.md), [ARCHITECTURE](../../ARCHITECTURE.md), [TASKS](../../TASKS.md) and
      [PROGRESS](../../PROGRESS.md) are up to date
- [x] Credits in the game and the README: no third-party assets, AI assistance disclosed
- [ ] **LICENSE:** the repository has no license file, so by default others may view it but not reuse it.
      *Decision for the owner:* add one (for example MIT) or leave it as all rights reserved

## Presentation

- [x] [PRESENTATION_OUTLINE](PRESENTATION_OUTLINE.md): 10 slides with timings, visuals and likely questions
- [x] [DEMO_VIDEO_SCRIPT](DEMO_VIDEO_SCRIPT.md): about 4 minutes, with a pre-recording checklist
- [ ] **Slides:** to be made by the student from the outline (screenshots are in `docs/screenshots/`)
- [ ] **Demo video:** to be recorded by the student from the script
- [ ] **Rehearsal:** a timed run-through, with the recorded video as the backup for the live demo

## Evaluation with people

- [ ] **Fresh-player playtest (13.8):** no one has played it yet. It needs 1–3 real players;
      [USABILITY_TEST_PROTOCOL](../USABILITY_TEST_PROTOCOL.md) can be reused. Results must come from real
      sessions, never from estimates
- [ ] **Audio listening check (K82):** a person to listen to the mix on speakers and headphones
- [ ] Screen-reader and real-monitor pointer-lock checks (K40): scripted checks only so far

## Decisions before the public release

- [ ] **University name (K75):** keep "UMass Boston" on the hub monument and in the text of a public site, with
      the existing not-affiliated disclaimer, or remove it
- [ ] **Merge:** `phase-13/release` → `main`. Afterwards, remove the temporary branch trigger from
      `.github/workflows/deploy.yml` and the branch from the github-pages environment
- [ ] **Release:** tag `v1.0.0` and publish the GitHub release with the prepared notes. *Waiting for the owner's
      final approval*
