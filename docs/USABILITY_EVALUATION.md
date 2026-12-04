# FOUYE — Usability (HCI) evaluation

Phase 11G.2 · 2026-12-03 · evaluator: development team (expert review)

**What this is:** a heuristic evaluation of the current build against established HCI principles, backed by
automated browser checks and screenshots. **What this is not:** user testing. No participants have played the
game yet; the protocol for that is in [USABILITY_TEST_PROTOCOL.md](USABILITY_TEST_PROTOCOL.md). Findings G1–G12
come from the 11G.1 journey audit ([UI_UX_AUDIT.md §12](../UI_UX_AUDIT.md)); earlier IDs (N1, F1, X3, A1…) from
the 11A audit.

Evidence: `docs/screenshots/phase-11g/before/` and `after/` (29-step journey, 1280×720), browser checks in
`tests/browser/` (`t11gjourney`, `t11gworld`, `t11ga11y`, `t11gkeys`, `t11gperf`, `t11faccept`, `t11fa11y`,
`t11fmap`, `t11flearn`, `t11freg`). Final summary of the whole phase:
[UI_UX_EVALUATION_REPORT.md](UI_UX_EVALUATION_REPORT.md).

---

## 1. Nielsen's 10 heuristics

| # | Heuristic | Problem found | Implemented solution | Remaining limitation | Evidence |
|---|---|---|---|---|---|
| 1 | Visibility of system status | Players couldn't tell where they were (N1); on the tutorial's first frame three messages competed (G1) | Minimap + "You are here / Going to"; zone banner on entry; live Online/Off/Failed badges; tutorial "n of 16" + bar; G1 fixed so one voice speaks at a time | Status of off-screen machines is only visible in the network view (A) | `after/06`, `after/16` |
| 2 | Match with the real world | Technical names without meaning; Harborwalk reported as "Security Zone" (G7) | Beginner card: what it is / what it does / why it matters; real campus places on the map; Harborwalk is its own place | Packets are an abstraction (1 packet ≈ 150 requests), stated in the legend | `after/17`, `after/26` |
| 3 | User control and freedom | No way back from a guide or a wrong destination | Skip / Back / Replay tutorial; Remove waypoint; N or Esc closes the map; Return to Central Hub; Reset position; Reset all settings | No undo for firewall/IAM edits beyond "Recommended / Least privilege" presets | `after/12` |
| 4 | Consistency and standards | "Esc → Navigate" texts after the map replaced it (G6); two ways to pick a place in the pause menu (G2) | One key table feeds every key cap; zone colours identical in world, minimap, map, HUD; outdated texts updated; Navigate merged into Campus map | Directories (E) still open the older destination list (same destinations, different layout) | `after/12`, `after/15` |
| 5 | Error prevention | Map points could land inside buildings or water | `snapToWalkable`; HUD opacity can't go below 50 %; "Wide open" firewall preset warns | Nothing stops a player from switching every server off (by design: it's a sandbox) | `t11fmap` |
| 6 | Recognition rather than recall | WASD habit vs W = inspect (X3) | Help strip with every key; key caps on every button; legend with shapes + words; place list with distances | The help strip is long (3 rows); it can be hidden | `after/16` |
| 7 | Flexibility and efficiency | New and experienced players got the same flow | Tutorial only for new players (saved); N map + Guide me for direct travel; mouse optional | No key remapping UI (A4) | `t11faccept` |
| 8 | Aesthetic and minimalist design | Pause menu with 11 equal entries (G2); waypoint pill over panels (G4) | Progressive disclosure (More detail); pause menu grouped 4 + 6; first steps shrink in overview/network view; markers avoid panels | IAM tab is dense at 1280×720 (it scrolls) | `before/12` vs `after/12` |
| 9 | Recognise, diagnose, recover from errors | "Blocked" without a way forward | Every failure: what happened · why · "Fix: …" (blocked request, failed machine, attack got through); W A S D → "Move with the arrow keys" | Firewall feedback names the rule that matched but not *which* rule to change in plain words for every case | `phase-11f/06` |
| 10 | Help and documentation | Help only in the controls guide | Interactive tutorial, idle hints, glossary, info terminals, beginner card | No searchable help | `phase-11f/09–13` |

## 2. Laws and principles

| Principle | Problem found | Implemented solution | Remaining limitation |
|---|---|---|---|
| **Fitts's law** (time ∝ distance / size) | Small targets in consoles (A6) | Buttons ≥ 32 px (chips 24 px), primary action largest and nearest (Resume, Guide me next to the selection) | Mouse is optional, so Fitts matters less than key distance; keys are grouped by hand (arrows right, actions left) |
| **Hick's law** (decision time grows with choices) | 11 equal pause entries (G2) | Tutorial teaches one action per step; pause menu 4 primary + 6 secondary; map shows one selection with ≤ 2 actions | Settings has 16 options (grouped in 5 labelled sections) |
| **Jakob's law** (users expect what other games do) | W = inspect breaks the WASD habit (approved layout) | Kept the approved layout and mitigated: arrow keys taught first, wrong-key hints, Esc = pause, Enter = confirm, map on N, standard menu order | Players fluent in WASD games will still try W first — measure in user tests |
| **Gestalt** (proximity, similarity, common region) | Waypoint pill visually merged with the status card (G4) | Labelled groups in Settings/pause; same shape = same kind on the map; colour + border per zone; markers kept off panels | — |
| **Cognitive load** | Three instruction sources at once (G1); long first-steps list | One voice at a time; 2–4 sentence panels; checklist hidden during the tutorial and shrunk in overview/network view | IAM concepts (policies, Deny wins) remain demanding for beginners |
| **Recognition vs recall** | Players had to remember keys | Key caps everywhere, generated from the bindings | — |
| **Progressive disclosure** | Technical text up front | Beginner lines first; "More detail"; Advanced firewall fields hidden by default | — |
| **Affordances and signifiers** | Inspect view of a server showed nothing (G3) | Glowing target ring + action bar with keys; floor chevrons; inspect camera now frames the object | Interactive machines are recognised by the ring only once you are close; from afar they look like scenery |
| **Immediate feedback** | — | "Nice!" per tutorial step, toasts for every request result, door/gate effects, pendant colour + pulse, camera limit chips | Audio feedback is deferred (Phase 12) |
| **Error prevention and recovery** | see H5, H9 | Snapping, presets, "Fix:" lines, Reset position, stuck hint | — |
| **User control and freedom** | see H3 | Skip/replay, remove waypoint, resets | — |
| **Spatial orientation** | No map (N1), wrong place name at the waterfront (G7) | North-up minimap with facing arrow, campus map with districts, Beacon landmark, overview (V), Harborwalk area | Minimap is north-up only (no rotating option) |
| **Accessible interaction** | Colour-only status in the world (A1), no text size (A3) | Keyboard-only operation, visible focus, text 100/125/150 %, high contrast, colour-vision-safe palette in UI and world, status = colour + shape + word | No formal WCAG audit; screen-reader support only for HTML panels, not the 3D world |

## 3. Measurable improvements in 11G.1

| Measure (29-step journey, 1280×720) | Before | After |
|---|---|---|
| Steps with overlapping HUD elements | 6 | 0 |
| Instruction sources on the tutorial's first frame | 3 (tutorial + 2 toasts) | 1 |
| Pause entries visible without scrolling | 10 of 11 (Quit hidden) | 10 of 10 |
| Inspect view of a web server shows the object | no (black) | yes |
| Location name on the Harborwalk | "Security Zone" | "Harborwalk" |

### 3b. Final before / after for Phase 11G (11G.10, final build)

| Measure | Before 11G | After 11G | Source |
|---|---|---|---|
| Journey steps with HUD overlaps / clipped / off-screen, 1280×720 · 1366×768 · 1920×1080 | 6 · – · – | 0 · 0 · 0 | `t11gjourney` |
| Places where "You are here" was wrong after walking there | 4 | 0 of 14 | `t11gworld` (G14) |
| Camera placements at the Vault Doors that hide the player | 17 of 252 | 0 of 252 | sweep (G15/G18) |
| Arrivals where a camera-blocking object hides the player | not measured | 0 of 14 | `t11gworld` |
| Byte's worst lag on long sprints | 15.5 m | 4.9 m (60 FPS) | `t11gworld` (G16) |
| Open panels where Tab lets focus escape | 6 | 0 | `t11ga11y` (A7) |
| Text below 4.5 : 1 contrast, standard and high contrast | not measured | 0 | `t11ga11y` |
| Packet types told apart by colour only (red-green deficiency) | 3 | 0 (safe palette + shapes + legend) | `t11ga11y` (A8) |
| Teaching texts contradicting the simulation | 7 | 0 known | review + unit guards (E1–E7) |
| FPS, every preset × 7 locations (mains power) | – | 60 (p99 16.8 ms) | `t11gperf` |

All of these are measurements by automated checks or expert review. None are human-testing results.

## 4. Limits of this evaluation

- One evaluator who also built the game: expert reviews find many problems but miss others that only real
  players reveal (and can over-report problems players don't mind).
- Automated checks verify layout and behaviour, not understanding, confidence or enjoyment.
- The next step is the protocol in [USABILITY_TEST_PROTOCOL.md](USABILITY_TEST_PROTOCOL.md) with 3–5
  first-time players.

## 5. Challenge Mode (Phase 10, 2026-12-04)

- Reviewed the same way as 11G: one evaluator plus automated end-to-end runs (`t10challenge`) and layout audits.
  The findings are C1–C4 in `UI_UX_AUDIT.md` §13, all fixed.
- **Not yet tested with players:**
  - whether the objectives and hints are enough without help
  - whether the 80 % / 90 % service thresholds feel fair
  - whether the Level 2 failure explanations ("Too strict" / "Too open" + the first wrong decision) lead to a
    fix
  - whether Level 3's work shift and stolen-badge drill make least privilege clear

  The protocol in [USABILITY_TEST_PROTOCOL.md](USABILITY_TEST_PROTOCOL.md) should add one mission per participant
  (Level 1 for everyone; Level 2 or 3 if time allows). No participant results exist yet.
