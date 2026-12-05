# Screenshots

Evidence captured by the automated browser tests (headless Chrome, production or dev build, 1366×768 window).
Kept in the repository because the test scratch folder is temporary. One folder per phase.

## phase-11c — Navigation, signage and wayfinding

| File | Shows |
|---|---|
| `00-contact-sheet.jpg` | 12 of the views below on one sheet |
| `01-hub-directory-and-plaza.jpg` | Spawn view: "Central Hub · You are here" directory with arrows, future UMass Boston Plaza kiosk |
| `02-compute-entrance-15m.jpg` | Compute gantry, load balancer plate and exit sign from ~15 m |
| `03-server-aisle-nameplates.jpg` | Web Servers aisle sign + Web Server 1–4 plates with function lines |
| `04-private-subnet-database.jpg` | Private subnet gate, Database Area sign, Database / Replica plates |
| `05-security-firewall-sign.jpg` | Firewall plate beside the gate, protected app plate |
| `06-identity-vault-plates.jpg` | Vault door plates and the IAM Terminal plate |
| `07-internet-gateway-arch.jpg` | Internet Gateway sign on the arch |
| `08-near-miss-actionbar.jpg` | Near-miss: name, function, dimmed keys, "Stand in front of its screen to use it" |
| `09-zone-banner-status-card.jpg` | Zone banner, "You are here" status card, info card stacked below |
| `10-navigate-panel.jpg` | Navigate panel: Back to Central Hub, Stop guidance, 12 destinations by zone |
| `11-guidance-full.jpg` | Full help: floor chevrons, beacon, marker with walking distance |
| `12-guidance-minimal.jpg` | Minimal help: marker and beacon only |
| `13-guidance-off-panel.jpg` | Help Off: Navigate panel explains and offers Settings |
| `14-edge-arrow-behind.jpg` | Destination behind the player: edge arrow on the side to turn toward |
| `15-arrived-database-usable.jpg` | Arrival: "✓ Arrived", the Database targeted with its function and keys |

## phase-11d — Camera, movement and player comfort

| File | Shows |
|---|---|
| `00-before-after-sheet.jpg` | Before (11C build) vs after (11D) on one sheet |
| `01-close-view.jpg` … `03-wide-view.jpg` | The three camera views (Settings → Camera view): Close 3.2 m, Standard 5.5 m, Wide 10 m |
| `04-overview.jpg` | V overview: indicator with the way back, district labels, "You", destination marker and chevrons |
| `05-before-farthest-9m.jpg` / `06-after-farthest-16m.jpg` | Farthest zoom before (9 m, wheel only) and after (16 m, Z/X or wheel) |
| `07-before-tight-spot.jpg` / `08-after-tight-spot-lift.jpg` | Back to the vault wall: before the camera pulled in to 2.3 m; after it rises over the obstacle (3.5 m) |
| `09-limit-feedback-and-tip.jpg` | "Farthest view · press V for the overview" + the one-time camera tip + 3-row help strip |
| `10-settings-two-columns.jpg` | Settings regrouped (Camera / Navigation · Mouse / Graphics), fits without scrolling |
| `11-controls-guide.jpg` | Controls guide with Z/X, T/G, V and N (coming soon) |
| `12-stuck-hint.jpg` | "Stuck?" hint after pushing against a wall |

## phase-11e — UMass Boston campus identity

| File | Shows |
|---|---|
| `00-contact-sheet.jpg` | 12 of the views below on one sheet |
| `01-spawn-beacon-and-letters.jpg` | From the spawn: the Beacon monument and the UMASS BOSTON letters, hub kiosks framing them |
| `02-overview-campus.jpg` | V overview: plaza disc, groves, academic buildings, Harborwalk |
| `03`–`06` | The Beacon seen looking back toward the hub from the Compute, Security, Identity and Gateway entrances |
| `07-letters-25m.jpg` | UMASS BOSTON from 25 m |
| `08-plaza-bench.jpg`, `09-gathering-grove.jpg` | Plaza seating and a Gathering Grove lawn |
| `10-academic-hall-sw.jpg`, `11-campus-center-ne.jpg` | Corner academic buildings (brick base, blue-glass curtain wall, lit floors) |
| `12-harborwalk.jpg`, `13-overlook-pier.jpg` | The Harborwalk (water, quay, boardwalk, benches, lamps) and the Overlook pier |

## phase-11f — Interactive map, onboarding and accessibility

Captured at 1280×720 by `tests/browser/*.mjs` (debug overlays hidden). Readings of 30 FPS in this run come from
the Mac's Low Power Mode on battery (a blank page also ran at 31 FPS), not from the game.

| File | Shows |
|---|---|
| `00-contact-sheet.jpg` | All views below on one sheet |
| `01-minimap-hud.jpg` | Minimap at the top of the status column: zones, plaza + Beacon, paths, player arrow |
| `02-campus-map-overview.jpg` | Full campus map (N) at whole-campus zoom: districts, plaza, halls, Harborwalk, places with distances |
| `03-map-marked-spot.jpg` | A spot marked in the water snapped onto the Overlook pier, with its walking distance and Guide me |
| `04-minimap-route.jpg` | Back in play: the minimap shows the dashed route to the marked spot |
| `05-inspect-beginner-card.jpg` | Inspect card: what it is / does / why it matters / how to use it / if it changes, More detail, Try it |
| `06-blocked-request-help.jpg` | Blocked request: what happened, why, and "Fix: walk to it and press E…" |
| `07-settings-accessibility.jpg` | Settings in three groups incl. Accessibility (150 % text, high contrast, colour-vision safe) |
| `08-high-contrast-150.jpg` | Gameplay HUD with high contrast and 150 % text, no overlapping panels |
| `09-tutorial-welcome.jpg` | Tutorial step 1 of 16 with progress bar, Next (Enter) and Skip |
| `10-tutorial-map-open.jpg` | Tutorial map step: the full map opened with N |
| `11-tutorial-follow-arrows.jpg` | Tutorial step 10: follow the floor arrows to the Load Balancer (minimap shows the route) |
| `12-tutorial-function.jpg` | Tutorial: what a load balancer does |
| `13-tutorial-result.jpg` | Tutorial: the test request's result explained |
| `14-map-destination.jpg` | Map: Central Hub (UMass Boston Plaza + Beacon) selected, 44 m walk, Guide me |
| `15-arrived-beacon.jpg` | Arrived at the Beacon after following the arrows |

## phase-11g — Usability testing, optimisation and final polish

Captured by `tests/browser/*.mjs` with `FOUYE_SHOTS=1`: only then are screenshots written into `docs/`; ordinary
test runs write to a temp folder. Debug overlays are hidden. Summary: `docs/UI_UX_EVALUATION_REPORT.md`.

| File / folder | Shows |
|---|---|
| `00-contact-sheet-before-after.jpg` | 6 journey steps before vs after 11G: tutorial first frame (G1), pause menu (G2), inspect a web server (G3), network view, Harborwalk name (G7), action bar |
| `00-contact-sheet-world.jpg` | The 14 map destinations on arrival after walking there with the arrow keys (11G.4, G18) |
| `before/` | 29-step first-time journey at 1280×720 at the start of 11G (`t11gjourney`), plus `layout-audit.json` |
| `after/` | The same 29 steps on the final build: 0 overlaps, clipped text or off-screen panels |
| `world/01–14-*.jpg` | Arrival at every destination (`t11gworld`): "You are here", the arrival chip, player in view |
| `a11y/network-{standard,safe}-{none,deuteranopia,protanopia,achromatopsia}.jpg` | Network view under emulated colour-vision deficiencies, standard and colour-vision-safe palette (A8) |
| `a11y/contact-sheet-colour-vision.jpg` | The 8 views above on one sheet |
| `a11y/contrast-report.json` | Contrast ratio of every visible text element in 8 screens × 2 themes (`t11ga11y`) |
| `perf/*.jpg`, `perf/baseline.json` | High preset at the 7 measured locations; frame times, CPU per frame, `renderer.info`, heap, DOM and menu ⇄ play cycle data for Low/Medium/High (`t11gperf`, production build, mains power) |

## phase-10 — Challenge Mode

Captured by `tests/browser/t10challenge.mjs` with `FOUYE_SHOTS=1` (1280×720, debug overlays hidden). Every level
is played with real keys.

| File | Shows |
|---|---|
| `01-level-select.jpg` | Level select on a fresh save: Level 1 open, Levels 2–3 locked (Play disabled) |
| `02-briefing-level1.jpg` | Level 1 briefing: scenario, what you will learn, keys |
| `03-level1-hint.jpg` | Mission card expanded with Tab: objective list + hint; arrows to the Load Balancer |
| `04-level1-database-access.jpg` | Level 1: who may connect to the database? (Private / Public) |
| `05-level1-twist.jpg` | Level 1: a web server fails during the 60 s watch |
| `06-level1-results.jpg` | Level 1 completed, 3 stars, criteria and concepts |
| `07-level1-failed.jpg` | Level 1 not completed (public database, failure ignored): the reason and Retry |
| `08-briefing-level2.jpg` | Level 2 briefing |
| `09-level2-console.jpg` | Level 2: rules edited with the keyboard (block the known-bad range, allow HTTPS, allow admin SSH) |
| `10-level2-results.jpg` | Level 2 completed, 3 stars |
| `11-level2-failed.jpg` | Level 2 with every rule removed: "Too strict", not completed |
| `12-briefing-level3.jpg` | Level 3 briefing |
| `13-level3-console.jpg` | Level 3: least-privilege policies in the Identity & access tab |
| `14-level3-shift.jpg` | Level 3: the work shift passed, the stolen-badge drill is next |
| `15-level3-results.jpg` | Level 3 completed, 3 stars |
| `16-level-select-after.jpg` | Level select after a reload: 3 × 3 stars saved |

## phase-12 — Audio

Written only with `FOUYE_SHOTS=1 node tests/browser/t12audio.mjs` (ordinary runs go to the temp folder).

| File | Shows |
|---|---|
| `01-settings-audio.jpg` | Settings with the Audio column (four volumes in %, mute, note with the M key, Reset audio) at 1280×720 |
| `02-settings-audio-150-contrast.jpg` | The same at 150 % text with high contrast (scrolls; controls reachable) |
| `03-hud-sound-off.jpg` | The HUD status card's "Sound off · M" row while muted |
| `t12audio-report.json` | Event counts, district bed levels, offline-render measurements of every recipe, settings and movement data |
| `perf-ab.json` | `t12perf.mjs`: audio on vs `?noaudio` (frame time, loop CPU, Chrome process-tree CPU) |

Screenshots show the interface only; sound cannot be captured in an image and has not been listened to (K82).


## phase-13 — Release

Written only with `FOUYE_SHOTS=1` (ordinary runs go to the temp folder). All of these come from the release build.
The `deployed/` images come from the live GitHub Pages site.

| File | Shows | Script |
|---|---|---|
| `credits.jpg`, `glossary.jpg` | The final Credits (two columns) and the Glossary with its keyboard-scrollable list | `t13panels.mjs` |
| `soak.json` | 10-minute long-play snapshots (counts and heap after GC, per round) | `t13soak.mjs` |
| `browsers/<browser>-menu.jpg`, `-hub.jpg`, `-console.jpg`, `<browser>.json` | The cross-browser smoke test in Chrome, Edge and Firefox (versions, GPU string, checks, FPS) | `t13browsers.mjs` |
| `browsers/no-webgl.jpg` | The "FOUYE could not start" message with WebGL disabled | `t13nowebgl.mjs` |
| `deployed/menu.jpg`, `play.jpg`, `campus-map.jpg` | The live site at https://the1keyy.github.io/fouye/ (13.9 release candidate): the menu, a first visit (the tutorial), the campus map | `t13deployed.mjs` |
| `deployed-v1.0.0/…` | The same three views of the live v1.0.0 site, deployed from `main` (CLOUD CAMPUS letters, Beacon Plaza) | `t13deployed.mjs` |

## readme — README images

`menu`, `hero-hub`, `network-view`, `firewall-console`, `campus-map` and `overview` come from the release build as a
returning player, with debug overlays hidden and nothing retouched (`FOUYE_SHOTS=1 node tests/browser/t13readme.mjs`).
