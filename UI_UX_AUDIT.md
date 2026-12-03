# FOUYE — UI/UX Audit (Phase 11A)

**Date:** 2026-12-02 · **Build audited:** Phase 9 (`phase-9/iam`), production build · **Auditor:** expert review
(heuristic evaluation + cognitive walkthrough + measurements). No real users yet: Phase 11G adds usability tests.

## 1. Method

| Method | What it covers |
|---|---|
| Heuristic evaluation (Nielsen's 10 usability heuristics, H1–H10) | Every screen, HUD element, panel and in-world feedback |
| Cognitive walkthrough of a first-time player's first 5 minutes | Menu → Free Roam → find and use each system |
| HCI principles | Fitts's law (target size/distance), Hick's law (choice count), Gestalt (grouping, similarity, proximity), progressive disclosure, recognition over recall, Lynch's wayfinding elements (paths, edges, districts, nodes, landmarks) |
| Measurements | WCAG 2.2 contrast ratios computed from the CSS colors over their real backgrounds; font-size inventory of all stylesheets; HUD element count; draw calls per zone from the automated regression |
| Evidence | Screenshots and logs from the headless-Chrome regression scripts (Phases 5–9) |

**Severity scale (Nielsen):** 0 not a problem · 1 cosmetic · 2 minor (fix if time) · 3 major (important to fix) · 4 catastrophic.

## 2. Measurements

| Metric | Value | Target |
|---|---|---|
| Distinct font sizes in the UI | **23** (10.6 px – 21.6 px, plus 48 px logo); 40 % of declarations < 12.5 px | ≤ 7 sizes on a modular scale; HUD text ≥ 13 px |
| Body text on HUD cards | 14.2 : 1 | ≥ 4.5 : 1 ✅ |
| Dim text (`#7d8ba1`) on HUD cards / panels | 5.3 : 1 / 5.2 : 1 | ≥ 4.5 : 1 ✅ (thin margin) |
| HUD controls strip (dim text at 80 % opacity over the scene) | **3.4 : 1** | ≥ 4.5 : 1 ❌ |
| "Not allowed" cells in the IAM grid | **2.2 : 1** | ≥ 3 : 1 for non-text UI ❌ |
| Simultaneous HUD regions possible | up to **10** (+ pendant) | ≤ 5 visible by default |
| Network-view legend entries | **11** colors | ≤ 6–7 categories, each with a shape cue |
| Draw calls (with all Phase 9 systems) | hub 136, edge 138, identity 126, compute 118, security 117 | ≤ 150 — **only ~12 calls of headroom at the hub** |
| Smallest click target | IAM chip ✕ 21.6 px | ≥ 24 × 24 px (WCAG 2.5.8) |
| Camera zoom range | 2.5–9 m, **mouse wheel only** | keyboard zoom (keyboard-first requirement) |

## 3. Findings

| ID | Area | Finding | Evidence | Heuristic / principle | Sev | Fixed in |
|---|---|---|---|---|---|---|
| N1 | Navigation | No map, compass or "you are here". The 120 × 120 m campus has four areas; the only orientation cues are colored floor strips and three signposts. | Spawn screenshots; no map UI exists | H6 recognition, H1 visibility; Lynch: districts/landmarks | **3** | 11C, 11F |
| N2 | Signage | The hub signposts are **blank glowing panels** — no text, no arrows. | `HubZone.sign()` draws an empty glow box | H2 match with real world; H6 | **3** | 11C |
| N3 | Navigation | Destinations are coded **only by color** (cyan/red/purple/amber strips); the color↔zone mapping is explained only inside the "Campus map" terminal. Fails color-blind players. | `floorStrip` colors; terminal `hub-zones` | H6; WCAG 1.4.1 use of color | **3** | 11C |
| N4 | Navigation | First steps say *what* to do but not *where* ("Read a glowing info terminal" — which one, where?). No waypoint or off-screen indicator. | `content/freeRoam.js` | H1, H6; progressive guidance | **3** | 11C, 11F |
| N5 | Navigation | Entering a zone gives no feedback (zone name, purpose). | — | H1 visibility of system status | 2 | 11C |
| I1 | Infrastructure | What a building *is* is discoverable only by walking up and pressing W/D. No nameplates on the load balancer, server rows, database, storage, protected app or the three vault doors. Labels exist only in the hidden network view (A). | Screenshots of compute/identity zones | H6 recognition; H10 help | **3** | 11C |
| I2 | Infrastructure | The firewall gate protects only the protected app (east); why web traffic goes west and attack traffic goes east isn't explained in the world. | K57 | H2; mental model | 2 | 11C (labels), 11F (guide) |
| I3 | Infrastructure | Badge readers at the vault look interactive but aren't (the GAME_DESIGN Level 3 text says "E at the badge reader"). | `IdentityZone` badge readers | H4 consistency | 2 | 11B |
| X1 | Interaction | Targeting needs the player to face the object (≈72°) within ~1.6 m of its edge and, for screens, stand in front. Nothing explains why no prompt appears (e.g. standing behind a terminal). | `targeting.js` rules | H9 recover from errors; H1 | 2 | 11B (near-miss hint) |
| X2 | Interaction | **Nine action keys** (Q R C W E A S D F) with abstract mappings (A = network view, S = security, D = info, F = execute). The HUD strip shows only move/camera/menu; action keys appear only in context. | `hud-strip`, controls guide | H6 recognition over recall; Hick's law | **3** | 11B (action bar), 11F |
| X3 | Interaction | **W = Inspect** collides with the near-universal WASD habit: newcomers press W to walk forward. (Approved layout — mitigate, don't change.) | Approved controls | H2; H5 error prevention | 2 | 11F (wrong-key hint) |
| X4 | Interaction | Toggle states (network view A, info card D) are visible only by their presence; no "on" indicator. | — | H1 | 1 | 11B |
| C1 | Camera | Zoom is **mouse-wheel only**; keyboard-only players cannot zoom (the game is keyboard-first). | `ThirdPersonCamera` | H7 flexibility; accessibility | **3** | 11D |
| C2 | Camera | No keyboard pitch control: keyboard players can't look up at landmarks (future monument) or down at the ground. | Pitch only via mouse | H7 | 2 | 11D |
| C3 | Camera | Camera collision pulls in to ~1.2 m in tight spots (measured 1.17 m at the vault building); the character fills the screen. | t4 "camera collision" | Comfort | 2 | 11D |
| C4 | Camera | No overview/orientation view for a 120 m campus. | — | H6; wayfinding | 2 | 11D, 11F |
| C5 | Movement | Crossing the campus takes ~20 s sprinting, ~40 s walking, with nothing guiding the route. | 3.2 / 6.2 m/s, 120 m | Efficiency (H7) | 2 | 11D |
| R1 | Readability | 23 font sizes, many 10.6–12 px; no text-size setting. | Font inventory | H8 aesthetic/minimalist; legibility | **3** | 11A tokens, 11B |
| R2 | Readability | Contrast failures: controls strip 3.4 : 1, IAM "not allowed" cells 2.2 : 1. | Computed | WCAG 1.4.3 / 1.4.11 | 2 | 11B |
| R3 | Readability | World labels (network view, name tags) overlap and shrink to 55–60 % (~9 px). | K52, K63 | Gestalt proximity; legibility | 2 | 11B, 11C |
| L1 | Cognitive load | Up to 10 HUD regions at once (first steps, discovery counter, info card, legend, prompts, ≤ 4 toasts, controls strip, crosshair, name tags, network labels) + the pendant. No hierarchy rule decides what wins. | Screenshots t8/t9 | H8; Gestalt figure–ground | **3** | 11B |
| L2 | Cognitive load | Toasts are long (up to ~150 characters), stack 4 deep, and mix trivia ("Web Server 3 back online") with warnings. | HUD toasts | H8; H1 | 2 | 11B |
| L3 | Cognitive load | The network legend has **11 colors**; several share hue families (red/crimson/orange/gold). | t8types | Hick's law; color discrimination limits | 2 | 11B |
| L4 | Cognitive load | The Security Console shows every field at once (9-column rule table, presets, scores, feed, note; IAM grid). Dense for beginners. | Console screenshots | Progressive disclosure; H8 | 2 | 11B |
| A1 | Accessibility | **Meaning by red vs green** in the world: gate flash, door ring, status beacons, pendant. ~8 % of men have red–green color-vision deficiency. (Shape cues exist for some: shards, padlock.) | FX screenshots | WCAG 1.4.1; H6 | **3** | 11B, 11F |
| A2 | Accessibility | No reduced-motion option for in-world motion (glow breathing, door shake, camera eases, dust); only CSS honors `prefers-reduced-motion`. | — | WCAG 2.3.3 | 2 | 11F |
| A3 | Accessibility | No text size / UI scale, no high-contrast mode. | Settings panel | WCAG 1.4.4 | 2 | 11F |
| A4 | Accessibility | No key-remapping UI (the bindings table supports it). | `config.input.bindings` | H7 | 1 | 11F (optional) |
| A5 | Accessibility | Prompt bar is an `aria-live` region that changes often — noisy for screen readers. | `HUD.promptBar` | ARIA practice | 1 | 11B |
| A6 | Accessibility | IAM chip ✕ is 21.6 px (< 24 px minimum target). | iam.css | Fitts's law; WCAG 2.5.8 | 1 | 11B |
| D1 | Consistency | No shared design tokens: colors and sizes are hard-coded in 8 stylesheets; accents vary per panel (cyan, red, purple, zone colors). | CSS review | H4 consistency | 2 | 11A, 11B |
| D2 | Consistency | Three key-hint styles: "[E] Read" text, "E / Esc" hints, `<kbd>` caps. | HUD/panels | H4 | 1 | 11B |
| D3 | Consistency | Status vocabulary and icons differ per system (serving/idle/offline/failed; allowed/blocked; granted/denied/explicit/implicit; ✓ ✗ ⛔ ⚠ ●). | UI review | H4; H2 | 2 | 11B |
| D4 | Consistency | Accent borders on cards differ (top on terminal/console, left on inspect/resource card). | Panels | H4 | 1 | 11B |
| F1 | First time | First frame of Free Roam doesn't say "use the arrow keys"; the welcome toast says "follow the glowing paths", which are unlabeled colors. | t5/t7 screenshots | H10 help; H6 | **3** | 11F |
| F2 | First time | The sandbox problems (wide-open firewall, over-privileged team) surface only through proximity hints; the first steps don't mention security at all. | content/freeRoam.js | H1; learnability | 2 | 11F |
| F3 | First time | Once the first steps are done they're gone; there's no way to bring back a guide later (except the static Controls guide). | Progress flag | H10 | 2 | 11F |
| P1 | Performance (constraint) | Draw calls are at 136–138 / 150 at the hub and edge. New signage, the monument and the minimap must be batched/instanced; the minimap must be a 2D canvas, not a second 3D render. | t4 tour | Budget (CLAUDE.md) | — | All of 11B–11G |

**37 findings + 1 planning constraint (P1): 11 major (severity 3) — N1, N2, N3, N4, I1, X2, C1, R1, L1, A1, F1 — 20 minor (2), 6 cosmetic (1).**
The navigation group (N1–N4) and C1 are the most visible to first-time players.
**Catastrophic (4): none.** Every system works and is keyboard-reachable; the problems are findability, learnability and readability.

## 4. Cognitive walkthrough — a first-time player, first 5 minutes

| Step | What the player sees / tries | Breakdown | IDs |
|---|---|---|---|
| 1. Press Free Roam | Character from behind, a welcome toast, a 6-item checklist top-left, counter top-right, controls strip bottom-right | Knows to "follow glowing paths", doesn't know which path leads where | F1, N2, N3 |
| 2. Try to move | Many press **W** (WASD habit): nothing happens unless near something | Arrow keys are only mentioned in the small strip (3.4 : 1 contrast) | X3, R2 |
| 3. Look around | Q/R rotate; no zoom without a mouse wheel; can't tilt up | Can't get an overview of the campus | C1, C2, C4 |
| 4. "Read a glowing info terminal" | Has to wander; terminals look alike; prompt appears only when facing within ~1.6 m | Where is one? Why no prompt from behind? | N4, X1 |
| 5. "Inspect a cloud machine" | Doesn't know which shapes are machines; no nameplates | Recall burden: what was the inspect key? | I1, X2 |
| 6. Network view (A) | 11-color legend, many labels at once | Overload; labels overlap far away | L3, R3 |
| 7. Wander to the Security zone | Sees red/green gate flashes; hint toast if within 22 m | Red/green meaning unclear for CVD players; why is the gate wide open? | A1, F2 |
| 8. Open the console (S) | Dense rule table, presets, feed | Beginner doesn't know where to start; advanced fields always visible | L4 |

## 5. What already works (keep)

Keyboard-first input with action names; consistent Esc behavior; dialog roles and focus management; live,
explained feedback in both consoles; explanations in plain language; recognition aids already present
(contextual prompts, key caps from live bindings, first steps); strong in-world cause-and-effect
(rerouting, shattering packets, doors); performance at 60 FPS everywhere.

## 6. Known issues reviewed in this audit (K61–K65)

| ID | Issue | Severity (0–4) | Decision |
|---|---|---|---|
| K61 | Avatars pass through the player and dog | 1 (cosmetic) | Keep; revisit in 11G if testers notice |
| K62 | IAM simplified (trailing wildcards, no conditions/groups/sessions) | 0 (by design, disclosed) | Keep; disclosed in the console |
| K63 | Name tags overlap at a shared door | 1 (cosmetic) | Fix in 11B (label stacking, shared with R3) |
| K64 | Denials appear only after the player changes something or runs a test | 0 (by design) | Keep; 11F guided task shows it |
| K65 | Level 3 breach / Challenge wiring not built | n/a (deferred) | Phase 10 (deferred) |

## 7. Status after Phase 11B (interface redesign)

| Finding | Status | How |
|---|---|---|
| R1 font sizes | ✅ fixed | 21 → 5 sizes (12/14/16/20 + logo); HUD text ≥ 14 px except 12 px uppercase captions (browser-measured) |
| R2 contrast | ✅ fixed | 57 → 0 text nodes below 4.5 : 1 across 7 screen states (browser-measured) |
| R3 / K63 overlapping labels | ✅ fixed | `labelLayout.js`: labels stack or hide, never overlap each other or HUD panels |
| L1 HUD density | ✅ fixed | 5 default areas; card/legend on demand; guide compacts while the network view is open; 0 overlaps at 3 sizes |
| L2 toasts | ✅ fixed | Notification v2: icon + title + one line (≤ 80 chars), max 2, routine → action-bar confirmation + Activity log |
| L3 legend | ✅ fixed | two groups ≤ 6 rows, shape + color + words |
| L4 console density | ✅ fixed | beginner views + Advanced / Details (progressive disclosure), presets first |
| X1 targeting feedback | ✅ fixed | ActionBar near-miss hints (face / stand in front / get closer) |
| X2 recall of action keys | ✅ fixed (HUD) | ActionBar verbs for the target + help strip with the global verbs; onboarding in 11F |
| X4 toggle states | ✅ fixed | help strip lights A while the network view is on |
| I3 badge readers | ✅ fixed | badge readers open the Identity tab for their door |
| D1–D4 consistency | ✅ fixed | tokens + shared components (KeyCap, Button, StatusBadge, Chip); one accent rule |
| A5 live regions | ✅ fixed | action bar announces on change; notifications use role=status/alert only |
| A6 target size | ✅ fixed | chip ✕ 24 px; buttons ≥ 32 px |
| A1 color-only meaning | ◐ partly | UI statuses now shape + word; world effects + color-vision-safe mode in 11F |
| N1–N5, I1, I2, C1–C5, F1–F3, A2–A4 | ⏳ | 11C–11F as planned (see §8 for 11C) |

## 8. Status after Phase 11C (navigation, signage, wayfinding)

| Finding | Status | How |
|---|---|---|
| N1 orientation | ◐ partly | "You are here" in the status card + zone banner + hub directories ("You are here" + arrows); the full campus map (N) stays in 11F |
| N2 blank signposts | ✅ fixed | 24 signs / 48 faces: pictogram + name + one-line function + computed arrows; titles ≥ 13 px at 15 m (1366×768) |
| N3 color-only destinations | ✅ fixed | every sign, chevron, marker and list item carries a pictogram/shape and words; color only repeats the zone |
| N4 "where" for first steps | ✅ fixed (guide in 11F) | objective guidance: the next step's place (nearest unread terminal, nearest machine, web servers) gets chevrons + marker + distance |
| N5 zone feedback | ✅ fixed | zone banner (name + purpose, 2.6 s) on every district entry, hysteresis at borders |
| I1 nameplates | ✅ fixed | nameplates with function lines on every machine; ActionBar shows name + live status + function |
| I2 traffic split | ◐ partly | gateway/firewall/protected-app/subnet signs explain each part in place; the guided explanation stays in 11F |
| X1 (11B) | ✅ extended | near-miss now previews the object (name, function, dimmed keys) and says what to change |

## 9. Status after Phase 11D (camera, movement, comfort)

| Finding | Status | How |
|---|---|---|
| C1 keyboard zoom | ✅ fixed | Z/X held (exponential, 2.2–16 m) + wheel; Settings camera view + distance |
| C2 keyboard pitch | ✅ fixed | T/G held, eased, −30°…60° |
| C3 camera pulled into the player | ✅ fixed | collision lift: the camera rises over the obstacle (closest camera-to-head in the tightest spots 1.23 m, was 1.17 m with the character filling the view; the view now looks over the obstacle) |
| C4 no overview | ✅ fixed (map in 11F) | V overview with district labels, "You" marker, destination marker and chevrons |
| C5 crossing the campus | ✅ improved | snappier movement (0.18 s to sprint speed), navigation guidance (11C), Return to Central Hub in the pause menu |
| F-11D-1 (new) vault door mixed signals | ✅ fixed | Found while investigating a 1-in-4 regression mismatch: a granted retry within 1.3 s of a denial showed a green ring + opening door **under the red padlock**; a denial while the door was open left it open. Now the latest decision wins (unit tests + t9doors 4/4 runs, 0 mismatches) |

## 10. Status after Phase 11E (campus identity)

| Finding | Status | How |
|---|---|---|
| Landmark (Lynch) at the hub | ✅ built | The Beacon (lantern 9.6 m, cloud 11.9 m) visible looking back toward the hub from all four zone entrances (128–223 px tall) |
| Hub identity | ✅ built | UMASS BOSTON letters 41 px tall at 25 m (768-px screen), readable from the spawn (kiosks moved out to frame it) |
| N1 orientation | ◐ improved | landmark + overview district labels; the full map stays in 11F |
| Exploration incentive | ✅ new | Harborwalk + Overlook pier as a Navigate destination with its own sign |

## 11. Status after Phase 11F (map, onboarding, learning help, accessibility)

Evidence: automated browser checks (`tests/browser/`, production build) and a heuristic review. **No human
usability sessions yet** — those are Phase 11G; these results show the features work, not that people find
them easy.

| Finding | Status | How |
|---|---|---|
| N1 orientation | ✅ fixed | Minimap (top right, north-up, facing arrow, route) + full campus map on N with places, distances, Guide me |
| C4 no overview | ✅ fixed | Full map complements the V overview |
| F1 first frame | ✅ fixed | 16-step tutorial on the first Free Roam, starting with the arrow keys; one action at a time |
| F2 sandbox problems | ◐ improved | Tutorial walks the player through a request and its result; firewall/IAM remain proximity hints + console (Phase 10 levels) |
| F3 recallable guide | ✅ fixed | Pause menu → Replay tutorial; the first-steps list returns after it |
| X3 W vs WASD | ✅ mitigated | Tutorial wrong-key hint + Free Roam `KeyHelp` ("Move with the arrow keys…") + "Nothing to inspect here" |
| A1 colour-only meaning | ✅ fixed | Colour-vision-safe palette in the UI and in the world (gate, doors); shapes + words unchanged |
| A3 text size / contrast | ✅ fixed | Text size 100/125/150 %, high-contrast interface; 0 HUD overlaps at all three sizes (1280×720) |
| A4 key remapping UI | ⏸ not done | Optional in the plan; the bindings table supports it (11G or later if testers ask) |
| New: learning | ✅ added | Inspect card: what / does / why / how / if it changes, More detail, Try it; failures say what, why, what next |
| New (K76) | open | At 1280×720 the docked inspect card's bottom row overlaps the help strip (cosmetic) |
