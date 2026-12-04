# FOUYE — Final UI/UX evaluation report (Phase 11G)

Phase 11G.10 · 2026-12-04 · build: branch `phase-11g/polish`

**Scope.** Phase 11G polished and validated the existing game; it added no major features (no WASD movement;
Challenge Mode and Audio stay deferred). This report summarises what was examined, what was found, what was fixed,
how it was measured, and what is still open.

**Evidence levels.** Every claim below is one of:
- **Measured:** automated browser checks with real key input, or the performance harness.
- **Expert review:** a heuristic evaluation by the developer.
- **Not done yet:** human testing.

**No participant has played the game in a test session yet**, so this report contains no user-testing
results. The study is prepared in [USABILITY_TEST_PROTOCOL.md](USABILITY_TEST_PROTOCOL.md).

Related documents:
- [USABILITY_EVALUATION.md](USABILITY_EVALUATION.md): the HCI heuristics in detail.
- [UI_UX_AUDIT.md §12](../UI_UX_AUDIT.md): every finding with its ID.
- [ARCHITECTURE.md §6](../ARCHITECTURE.md): the performance budget and baseline.
- [screenshots/README.md](screenshots/README.md): an index of the evidence.

---

## 1. Problems found and fixed

There are 30 findings: G1–G18 from the journey and world audits, E1–E8 from the educational review, and A7–A10 from
the accessibility review. Severity is rated 0–4 (4 = catastrophic). **No finding is rated 4.**

| Severity | Found | Fixed | Kept on purpose / n/a |
|---|---|---|---|
| 3 (major) | 7: G1, G2, G3, G14, G15, G18 (G15 reopened), A7 | 7 | 0 |
| 2 (minor) | 17 | 17 | 0 |
| 1 (cosmetic) | 5 | 4 | 1 (G11) |
| 0 | 1 | — | 1 (G12, auditor false positive) |

The severity-3 problems, in short:

| ID | Problem | Fix |
|---|---|---|
| G1 | On the first frame three instruction sources competed: the tutorial, two toasts and floor arrows | One voice at a time: the tutorial alone speaks until it is done or skipped |
| G2 | The pause menu had 11 equal entries, and at 720 px "Quit to Menu" was below the fold | 4 primary "where am I" actions plus a grid of 6; Navigate merged into Campus map |
| G3 | When inspecting a web server, the camera pushed into the rack row and the view was black | The inspect view frames the end of the row, so the sign and the rack are visible |
| G14 | "You are here" named the wrong place after walking (Harborwalk, district entrances) | A Harborwalk exception for the neighbouring zones' border buffer; entrance arrival 1.2 m inside the border |
| G15 / G18 | At the Vault Doors the floating "IAM Terminal" plate hid the player | The plate is camera-solid. The camera also casts a second ray from the waist, so no thin sign can hide the body: hidden placements went from **17/252 to 0/252** |
| A7 | Tab moved keyboard focus out of every open panel to the inactive page behind it | Tab and Shift+Tab wrap inside the open panel |

The minor fixes include:
- Toasts no longer stack.
- The waypoint slides clear of HUD panels.
- The Harborwalk has its own name.
- Byte rejoins you when it falls behind.
- The checklist guide re-picks the nearest target.
- Seven teaching-text corrections (E1–E7): for example, the request path includes the database, blocked packets
  are dropped rather than quarantined, every request is checked against the IAM policies, and the replica is
  described honestly.
- Visible focus on map places.
- The colour-vision-safe palette now also recolours traffic packets (A8).

The full list is in [UI_UX_AUDIT.md §12](../UI_UX_AUDIT.md).

## 2. HCI basis

Each change is tied to a principle in [USABILITY_EVALUATION.md](USABILITY_EVALUATION.md). That document covers
Nielsen's 10 heuristics, Fitts, Hick, Jakob, Gestalt, cognitive load, recognition vs recall, progressive
disclosure, affordances/signifiers, feedback, error prevention and recovery, user control, spatial orientation and
accessible interaction. Each entry gives the problem, the solution, the remaining limitation and the evidence.

The most important trade-off is Jakob's law: W/A/S/D are action keys and the arrows move, because of the approved
two-handed layout. This is kept and mitigated:
- The tutorial teaches the arrow keys first.
- A hint appears when a player presses W/A/S/D expecting to walk.
- Key caps are shown everywhere.

Whether this mitigation is enough is the first question for human testing.

## 3. Before / after

The journey has 29 steps at 1280×720 and is re-captured on the final build. Screenshots are in
`screenshots/phase-11g/before/` and `after/`; there is a sheet of 6 pairs in
`screenshots/phase-11g/00-contact-sheet-before-after.jpg`.

| Measure | Before 11G | After 11G |
|---|---|---|
| Journey steps with overlapping HUD elements (1280×720) | 6 | **0** |
| Steps with overlaps, clipped text or off-screen panels at 1366×768 and 1920×1080 | (not measured) | **0** |
| Instruction sources on the tutorial's first frame | 3 | **1** |
| Pause entries visible without scrolling at 720 px | 10 of 11 | **10 of 10** |
| Inspect view of a web server shows the object | no | **yes** |
| Places where "You are here" was wrong after walking | 4 (Harborwalk + 3 entrances) | **0 of 14** |
| Player hidden by a sign at the Vault Doors (camera placement sweep) | 17 of 252 | **0 of 252** |
| Byte's worst lag on long sprints | 15.5 m | **4.9 m** at 60 FPS |
| Panels whose focus escapes on Tab | 6 | **0** |
| Text below 4.5 : 1 contrast (all HUD and panel text, both themes) | (not measured) | **0** |
| Teaching texts that contradicted the simulation | 7 | **0 known** |

## 4. Performance (measured)

This is the production build on mains power at 1280×720 with devicePixelRatio 2, measured at 7 locations × 3
quality presets (`tests/browser/t11gperf.mjs`).

| | Low | Medium | High | Budget |
|---|---|---|---|---|
| FPS (every location) | 60 | 60 | 60 | ~60 |
| Frame time p99 | 16.8 ms | 16.8 ms | 16.8 ms | — |
| CPU work per frame (p95) | ≤ 3.7 ms | ≤ 3.3 ms | ≤ 3.2 ms | < 8 ms |
| Draw calls (with shadow + bloom passes) | 106–121 | 120–136 | 119–136 | ≤ 150 |
| Triangles | ≤ 91k | ≤ 91k | ≤ 91k | ≤ 300k |

- **Load:** the main menu is ready 0.66 s after navigation (277 KB transferred, gzip).
- **Five menu ⇄ play cycles:** no growth in geometries, textures, programs, DOM nodes, event listeners or JS heap.
- **Limitation:** the display caps rendering at 60 FPS, so GPU headroom above 60 cannot be seen.
- **Battery:** with macOS Low Power Mode, the High preset at 2× pixel density drops to 47–60 FPS (GPU fill rate).
  Medium holds 60 FPS. No preset was changed, because on mains power every preset holds 60.
- **Re-check after G18 (11G.10):** the waist-ray camera fix was measured again on the rebuilt production build.
  That run was on battery, so its FPS does not count: Low and Medium held 60, High dipped to 48–60 as in K77. It
  did confirm that draw calls (max 136), CPU per frame (p95 ≤ 3.8 ms) and resources (no growth over 5 cycles) are
  unchanged. **The 60 FPS re-check on mains power is still to be done.**
- **No optimisation was needed.** Every measurement is within budget, and the brief allows only measurable wins.

## 5. Accessibility (measured; not a formal audit)

`tests/browser/t11ga11y.mjs` runs 45 checks; `t11fa11y.mjs` runs 25.

- **Contrast:** 0 text elements below 4.5 : 1 (or 3 : 1 for large text) in the HUD, network view, inspect card, info
  card, campus map, security console, pause menu and settings. This holds in standard and in high contrast. The
  lowest ratio is 6.1 : 1.
- **Text size:** the smallest rendered text is 12 px, or 18 px at the 150 % setting.
- **Keyboard:** the whole game is playable from the keyboard. In every panel, focus stays inside and every stop has
  a visible ring. Every button and field has an accessible name.
- **Motion:** the operating system's "reduce motion" preference turns reduced motion on.
- **Colour vision:** the network view stays readable under emulated deuteranopia, protanopia and achromatopsia.
  Status is always shown as a word plus a shape, never by colour alone.
- **Limits:**
  - This is **not a WCAG conformance claim**: no formal audit, no screen-reader session and no testing with
    disabled users.
  - The 3D world itself is not exposed to screen readers.
  - There is no key-remapping UI.

## 6. Tests

These are the quality-gate results on the final build:

| Suite | Result |
|---|---|
| Unit (`npm test`) | **348 / 348** |
| Build (`npm run build`) | ✓ |
| `t11freg` (Phases 1–9 regression with real keys) | 12 / 12 |
| `t11fmap` (minimap + campus map) | 13 / 13 |
| `t11flearn` (learning help) | 9 / 9 |
| `t11fa11y` (settings, persistence) | 25 / 25 |
| `t11faccept` (11F acceptance, tutorial with real keys) | 33 / 33 |
| `t11gkeys` (every bound key with real key events) | 22 / 22 |
| `t11gworld` (walk to all 14 places with arrows + Shift: camera clipping, line of sight, "You are here", dog) | 43 / 43 (player in view on all 14 arrivals) |
| `t11ga11y` (contrast, focus, names, reduced motion, colour vision) | 45 / 45 |
| `t11gjourney` at 1280×720, 1366×768, 1920×1080 | 0 layout issues in 29 steps each |
| `t11gperf` (production build) | 7 / 7 on mains power before G18. After G18: 6 / 7 on battery; only the High ≥ 55 FPS check failed (K77); re-check on mains power pending |
| Console warnings or errors in any browser run | 0 |

During 11G the full suite was run twice in a row with identical results. One flaky check (K79) was found and fixed
at its cause.

## 7. Human testing status

**Not done.** The protocol is ready: [USABILITY_TEST_PROTOCOL.md](USABILITY_TEST_PROTOCOL.md). It covers:
- 3–5 first-time players.
- 10 tasks, with success, time, errors and assists recorded per task.
- SEQ after each task and SUS at the end.
- A worksheet and an observation guide.
- Consent and data handling.

The pass criteria are ≥ 80 % success on the core tasks, mean SUS ≥ 70, and no open severity-4 problem. Until the
sessions take place, nothing in this report shows that real players can learn the game.

## 8. Known issues (open)

| ID | Issue | Severity |
|---|---|---|
| K66 | The IAM plate can cover part of the centre vault door from some angles. It can no longer hide the player | Cosmetic |
| K77 | High preset at 2× density on battery with Low Power Mode: 47–60 FPS | Environment |
| K27 | Byte steers and does not path-find; it can still be pinned briefly, then rejoins you | Low |
| G11 | The access test has two buttons (one for mouse, one with the F key cap); kept on purpose | Cosmetic |
| A4 | No key-remapping UI | Low |
| K80 | The build prints Vite's advisory that the main chunk (709 kB, 203 kB gzip) is over 500 kB. It is not an error, and the menu is ready in 0.66 s | Low |
| — | The 3D world is not available to screen readers | Limitation |

The full table is in [PROGRESS.md](../PROGRESS.md) under "Known issues". **No severity-3 or severity-4 finding is
open.**

## 9. Computer graphics techniques involved in 11G

| Technique | Where it mattered |
|---|---|
| Ray casting against AABBs (slab method), with **two parallel rays** (head and waist) for camera line of sight | G15/G18: the third-person camera stays in front of anything that would hide the player (`player/cameraPlacement.js`) |
| Inspect framing: interpolating the orbit pivot toward a point of interest | G3: framing the end of the server row instead of its middle |
| Projecting 3D points to screen space (view-projection → NDC → pixels) | The waypoint pill and world labels avoid HUD panels (G4, G9, G13) |
| Per-instance colours on an `InstancedMesh` | Colour-vision-safe packet colours with no extra draw calls (A8) |
| Frame-time percentiles, `renderer.info` (calls, triangles, programs), pixel ratio vs GPU fill rate | Performance baseline and the battery finding (K77) |
| Colour science: relative luminance, contrast ratio, alpha compositing, emulated colour-vision deficiencies | Accessibility measurements (§5) |
