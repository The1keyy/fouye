# FOUYE — Design System (Phase 11A)

The single reference for how FOUYE's interface looks, reads and behaves. Phase 11B applies it to every
screen; 11C–11G build on it. Tokens live in `src/ui/styles/tokens.css` (CSS custom properties, prefix `--fy-`).
Findings that motivate each rule are in `UI_UX_AUDIT.md` (IDs in brackets).

## 1. Principles

1. **The world explains itself.** Every important place has a readable name; every effect has a cause
   the player can see. Panels add detail; they are not the only way to learn. [N2, I1]
2. **Recognition over recall.** Show the keys and verbs that work *right now*; never require memorizing
   the nine action keys. [X2]
3. **Calm HUD, loud world.** The HUD is quiet and stable; important events happen in the world (gate,
   doors, packets) and are echoed briefly in the HUD. Default HUD shows at most 5 regions. [L1]
4. **Color + shape + words.** Meaning is never carried by color alone: every status has an icon shape and
   a word. [N3, A1]
5. **Progressive disclosure.** Beginners see the essential controls; advanced fields appear on request. [L4]
6. **Keyboard-first, mouse-friendly.** Everything works from the keyboard (incl. zoom and tilt); every target
   is big enough to click. [C1, A6]
7. **Short, kind, precise text.** Verb first, ≤ 20 words per toast, define jargon on first use, vendor-neutral.

## 2. Tokens

### 2.1 Color

| Token | Value | Use |
|---|---|---|
| `--fy-bg` | `#05070d` | page / void |
| `--fy-surface-1` | `rgba(10, 16, 28, 0.86)` | HUD cards |
| `--fy-surface-2` | `#101a2c` | panels, consoles |
| `--fy-surface-3` | `rgba(255, 255, 255, 0.05)` | rows, inputs |
| `--fy-border` | `rgba(140, 180, 255, 0.18)` | default borders |
| `--fy-border-strong` | `rgba(140, 180, 255, 0.36)` | hover / selected |
| `--fy-text` | `#e6eefa` | primary text (≥ 13 : 1 on surfaces) |
| `--fy-text-muted` | `#a3b1c6` | secondary text (≥ 7 : 1; replaces `#7d8ba1`) [R2] |
| `--fy-text-subtle` | `#8695ab` | captions only, ≥ 4.5 : 1 |
| `--fy-accent` | `#3ee6ff` | focus ring, primary actions, links |
| Zone: hub / compute / security / identity / gateway | `#39f5b0` / `#3ee6ff` / `#ff5a4d` / `#b26bff` / `#ffc24a` | zone identity (signs, borders), never status |

**Semantic status colors — always paired with a shape and a word:**

| Status | Color (default) | Color (color-vision-safe mode) | Shape | Words |
|---|---|---|---|---|
| success / allowed / online | `#39f5b0` | `#56b4e9` (blue) | ● filled circle / ✓ | "Allowed", "Online" |
| warning / idle / over-privileged | `#ffb340` | `#f0e442` (yellow) | ▲ triangle | "Idle", "Over-privileged" |
| danger / denied / failed / attack | `#ff5d6c` | `#e69f00` (orange) | ✕ cross / padlock | "Denied", "Failed", "Attack" |
| neutral / offline | `#8a96a8` | `#8a96a8` | ○ hollow circle | "Offline" |
| info / traffic | `#5fb8ff` | `#ffffff` | ◆ diamond | "Traffic", "Info" |

The color-vision-safe column follows the Okabe–Ito palette (distinguishable under deuteranopia/protanopia).
*Measured (Phase 11A):* every status color ≥ 5.8 : 1 on both surfaces; text 14.9–15.9 : 1, muted 8.0–8.6 : 1,
subtle 5.7–6.1 : 1. Under a simulated deuteranopia (Machado 2009), default success vs danger differ by 0.51
(linear-RGB distance) and the safe pair by 0.88 — about 1.7× easier to tell apart.
In the world the same rule applies: allowed = ring/doorway + ✓ glyph, denied = shards/padlock + ✕ glyph.

### 2.2 Typography

System UI stack for text, monospace for numbers, keys and code. **Modular scale 1.25 (major third), base 16 px.**
Seven sizes only [R1]:

| Token | Size | Line height | Use |
|---|---|---|---|
| `--fy-text-caption` | 12 px (0.75 rem), uppercase, +0.08em tracking | 1.3 | section labels only |
| `--fy-text-sm` | 14 px | 1.4 | HUD body, table cells, secondary text (**HUD minimum**) |
| `--fy-text-md` | 16 px | 1.5 | panel body, prompts |
| `--fy-text-lg` | 20 px | 1.35 | card titles, toast titles |
| `--fy-text-xl` | 25 px | 1.25 | panel titles |
| `--fy-text-2xl` | 31 px | 1.2 | zone banner |
| `--fy-text-display` | 48–80 px (clamp) | 1 | logo, loading |

Weights: 400 body, 600 labels/buttons, 700 titles. Numbers use tabular figures (`font-variant-numeric: tabular-nums`).
A user text-size setting (100 / 125 / 150 %) scales the root font size (11F).

### 2.3 Space, shape, depth, motion

| Group | Tokens |
|---|---|
| Spacing (4-pt grid) | `--fy-space-1..8` = 4, 8, 12, 16, 24, 32, 48, 64 px |
| Radius | `--fy-radius-sm` 4 px (chips, keys) · `--fy-radius-md` 8 px (cards, buttons) · `--fy-radius-lg` 12 px (panels) · `--fy-radius-pill` 999 px |
| Elevation | `--fy-shadow-1` (HUD cards) · `--fy-shadow-2` (panels) · `--fy-glow-accent` (focus/selected) |
| Motion | `--fy-dur-fast` 120 ms · `--fy-dur` 200 ms · `--fy-dur-slow` 320 ms · `--fy-ease` cubic-bezier(.2,.7,.2,1); reduced-motion = 0 ms, no shake, no pulsing |
| Layers (z-index) | world labels 10 · HUD 20 · toasts 30 · panels 40 · loading 50 |
| Targets | buttons ≥ 32 px tall; icon buttons ≥ 32 × 32 px; never < 24 × 24 px (Fitts's law, WCAG 2.5.8) |

## 3. HUD layout (safe zones)

```
┌──────────────────────────────────────────────────────────────────────────┐
│ [Guide / objectives]          [Zone banner · compass]       [Minimap]     │
│  (TL, collapsible)              (TC, 2 s on zone entry)      [Counter]    │
│                                                               (TR)        │
│                                                          [Context card]   │
│                               ◦ (crosshair)               (R, D card)     │
│                                                                           │
│ [Notifications ≤ 2]        [Action bar: E Read · W Inspect · D Info]     │
│  (BL)                       (BC, verbs available now)  [Help strip / legend]
└──────────────────────────────────────────────────────────────────────────┘
```
Rules: one element per zone; the context card and the legend never overlap the minimap; default HUD =
guide, minimap, action bar, notifications, help strip. Everything else appears on demand. [L1]

## 4. Components

| Component | Spec |
|---|---|
| **KeyCap** | `<kbd>` with `--fy-radius-sm`, mono 13–14 px, 1.75em min width; the *only* key-hint style (replaces "[E] …" text) [D2] |
| **ActionBar** | Bottom center. Lists the verbs available for the current target as KeyCap + verb; dims verbs that exist but aren't available; shows "Face it to interact" on near-miss [X1, X2] |
| **Button** | primary / secondary / ghost / danger; 32–40 px tall; label 14–16 px 600; focus ring 2 px accent + 2 px offset |
| **IconButton** | 32 × 32 px; always has `aria-label` and tooltip |
| **StatusBadge** | shape + word + color (table 2.1); one component for infrastructure, firewall and IAM states [D3] |
| **Chip** | removable policy/rule tag; ✕ target 24 × 24 px [A6] |
| **Notification (toast v2)** | severity icon + title (≤ 6 words) + optional one line; max 2 visible; trivia (status changes you caused) goes to a log, not a toast; warnings stay until seen [L2] |
| **Card** | header (title + StatusBadge) / body / footer; accent = **left** border in the zone color everywhere [D4] |
| **Panel / Dialog** | title xl, subtitle sm muted; footer actions right-aligned; body scrolls, header/footer pinned |
| **Tabs** | underline style; arrow keys move between tabs (ARIA tabs pattern) |
| **Table / Grid** | 14 px, zebra rows, sticky header; cells carry shape + text, not color only |
| **Legend** | ≤ 6 rows per group, grouped ("Web traffic", "Firewall traffic"), each row = shape + color + word [L3] |
| **WorldLabel** | HTML label pinned in 3D; min 13 px after scaling; overlap avoidance (stack/hide farther) [R3, K63] |
| **ZoneBanner** | 31 px title + 14 px purpose line, top center, 2 s on zone entry [N5] |
| **Waypoint** | world beacon (light pillar) + screen-edge arrow when off-screen + distance in meters [N4] |
| **Mission card** (Phase 10) | Shares the tutorial card's frame: top left, gateway-gold left border. Header "Level n · Title" + "i of m" and a progress bar; one objective line with its KeyCap; one progress line. Holding Tab expands it: full list (current ▸, done dimmed), "Hint:", and "More help" after 45 s or a failed test. Objective changes are announced in a visually hidden live region |
| **Stars** (Phase 10) | ★ / ☆ shapes (never colour alone), gold when earned, `role="img"` + aria-label "n of 3 stars" |
| **Level card** (Phase 10) | Title on its own line (full width, wraps with large text); below it theme + stars or Locked badge + status words; Play / Play again on the right (disabled while locked) |
| **Briefing / Results** (Phase 10) | Briefing variant (40 rem, zone-coloured top border; danger-red border when failed); the body scrolls while header and actions stay on screen at 720 px. Results: Completed / Not completed badge, 1–2 sentence reasons, each star criterion as an Earned / Missed badge, objectives as Done / Not done, concepts; Retry / Next mission / Free Roam (Esc) / Main menu |
| **Sound status row** (Phase 12) | HUD status card, only while muted: crossed-speaker pictogram (warning colour) + "Sound off" + KeyCap of the mute key; separated by a top border like the discovery row. Never colour alone |
| **Settings → Audio** (Phase 12) | Fourth Settings column: Master / Music / Ambience / Sound effects sliders with "%" value text (also `aria-valuetext`), "Mute all sound" checkbox (value "Muted" / "Sound on"), a plain-text note with the mute KeyCap text, **Reset audio** in the footer |

## 5. In-world wayfinding (Lynch: paths, edges, districts, nodes, landmarks)

| Element | FOUYE implementation (phase) |
|---|---|
| **Landmark** | The blue monument at the hub plaza (11E), visible from every zone; the zone landmarks (load-balancer tower, firewall gate, vault building, gateway arch) get nameplates (11C) |
| **Districts** | Each zone keeps its color but also gets a gateway sign with its **name and purpose** at its entrance (11C) |
| **Paths** | Floor chevrons pointing toward each zone from the hub, animated slowly in the path direction (11C) |
| **Nodes** | Hub signposts with text + arrows: "← Compute zone · Servers & data", etc. (11C) |
| **Edges** | Railings + boundary already exist; minimap shows them (11F) |

Sign text is rendered to canvas textures (no fonts to download), unlit and **excluded from bloom-strength
glow** so it stays readable; all signs are batched into one or two draw calls. [P1]

**As built (11C):** one 2048² atlas, 48 faces, **1 draw call** (`visuals/SignRenderer.js`). Face anatomy:
zone accent bar · pictogram (`ui/icons.js`, the same shapes as the HUD) · title (bold, ≥ 0.27 m tall → ≥ 13 px at
15 m on a 768-px screen) · one-line function (muted) · arrow in a ring when the sign points somewhere (computed from
the sign's facing, snapped to 45°, 90° on directories). Titles and descriptions wrap to two lines before
shrinking; ellipsis is the last resort. Directories are close-reading panels (rows ≥ 17 px at 8 m). Panels sit
beside paths or ≥ 2.1 m overhead (overhead panels are camera-solid); navigation tests check every route against
their colliders.
Guidance elements follow the same rule: shape first (chevron, arrow, pictogram), words second, zone color third.

## 5b. UMass Boston campus interpretation (11E design brief)

**References read 2026-12-03** (umb.edu): the **Quad** — a "central, green connector" that turned an inward-facing
campus outward, 500+ trees, 30 benches and 50 tables, named places (Upper Lawn, Gathering Grove, The Overlook, a
campus plaza); **University Hall** — a four-story academic building beside the Campus Center; **Harborwalk** — a
paved walkway on a stone-stabilized shoreline with granite blocks, benches, lighting, native plants and
interpretive signs. The Project Beacon blog returned HTTP 410 (gone). No official palette is published on these
pages, so FOUYE uses **its own blue** (`#2f7bff` family), never a logo or seal.

**Interpretation, not replica.** The hub becomes "UMass Boston Plaza": a circular, open, green connector whose
center is the landmark everyone orients by.

| Element | Design | Wayfinding role (Lynch) |
|---|---|---|
| **Beacon monument** (hub center) | three-tier octagonal blue pedestal; four tapered blue fins rising to a glowing **lantern ring** (~10.5 m); the existing **floating cloud and its rings crown the beacon** (~12.5 m); a slow, dim sweeping light beam; anchor `cloudCore` kept | Landmark: visible from every zone entrance and in the overview; the tallest, brightest blue object |
| **UMASS BOSTON letters** | standing letters (one line, ~14 m, 1.5 m tall) on a low plinth south of the monument, facing the spawn: chunky "LED-pixel" letters from merged boxes (no font download), white-blue faces | Node identity: "you are at the campus center"; legible at 25 m |
| **Plaza** | paving rings (inner dark band, outer light ring), ring benches around four trees on the diagonals, benches facing the monument, lamp posts along the four paths | Node: seating and shade where paths meet; the walking ring stays clear |
| **Groves and lawns** | four "Gathering Grove" lawns with tree clusters between the paths (outside the ring) | Districts read clearly: green = campus commons, color = zone |
| **Academic architecture** | corner buildings: brick-toned base, blue-glass curtain wall with mullions, light bands per floor (University Hall–like four stories; a Campus Center–like block) | Edges: frame the campus without blocking any zone sightline (corners only) |
| **Harborwalk** | south-east water edge: animated water, granite-block edge, boardwalk, benches, lamps | Edge + "Overlook": a calm place, and a reason to explore |

**Rules:** nothing new on the four zone axes (|x| or |z| < 18 outside the plaza) so every zone keeps its sightline to
the monument; every solid prop has a collider and keeps the waypoint graph clear (unit tests); everything new is
static-batched or instanced (budget: ≤ +3 draw calls: blue glow material, water, beam); lettering and beacon are
under the bloom threshold where readability matters (letter faces) and above it where glow is the point (lantern).

## 6. Camera & comfort (11D)

**As built (11D):** Z/X zoom (exponential, 2.2–16 m) + wheel, T/G tilt (−30°…60°, eased like Q/R), three views
(Close / Standard / Wide) with a distance slider, the **V overview** (44 m, 64°, own 20–60 m / 43°–77° range, no
camera collision, district labels anchored at the nearest edge of each district + "You", indicator "V return to
your view"), collision **lift** (rise over an obstacle instead of pulling into the player), limit messages ("Farthest
view · press V for the overview"), one-time camera tip, **Reduce camera motion** (automatic moves ~0.08 s, static
chevrons, no UI slides), no camera shake, no automatic camera turn faster than the player's own Q/R rate. Every
camera action is in the help strip (camera row), the controls guide and Settings (Camera group + Reset camera settings).
Deferred: FOV slider and invert-X (not needed by the brief; revisit in 11G testing).

## 7. Accessibility targets (WCAG 2.2 AA where applicable)

Contrast ≥ 4.5 : 1 text, ≥ 3 : 1 UI parts · no meaning by color alone · text size 100/125/150 % · reduced-motion
setting (also honors the OS setting) · color-vision-safe palette option · full keyboard operation incl. camera ·
focus always visible · target sizes ≥ 24 px · screen-reader-friendly panels; the action bar announces only on
target change (not every frame) [A1–A6].

**Implemented in 11F.5 (Settings → Accessibility):** text size 100/125/150 % (`data-text-size`), high-contrast
interface (`data-contrast`: opaque surfaces, white borders, 3 px yellow focus ring), status colours Standard /
Colour-vision safe (Okabe–Ito in the UI *and* in the world via `visuals/statusColors.js`), HUD panel opacity
50–100 % (alerts and the action bar stay solid), show/hide key help and minimap, tutorial hints. All persisted.
Measured, not claimed: no formal WCAG audit has been done; 11G adds human testing.

**Added in 11G.6:** Tab / Shift+Tab wrap inside the open panel (modal focus trap in `Panel._trapTab`; ↑/↓ already
did); campus-map places get the same 2 px accent focus ring as every control; the colour-vision-safe palette also
recolours the network-view packets whose meaning was colour-only (successful response = sky blue, error response
= orange, server ↔ database = dark blue; `packetColor()` in `visuals/statusColors.js`, legend follows live).
Measured by `tests/browser/t11ga11y.mjs`: text contrast ≥ 6.1 : 1 in every view (≥ 6.4 : 1 high contrast),
smallest text 12 px (18 px at 150 %).

**Audio (Phase 12): sound is redundant, never required.** Every sound repeats something already shown (toast, panel,
HUD row, pendant, door, packet effect, mission card), so muting or not hearing it loses nothing. Mute is reachable
three ways (M in play, Settings checkbox, Reset audio) and its state is always visible in the HUD while muted. Sounds
are short and soft by design (peaks ≤ 0.23 before the bus gains, ≈ −29 dBFS RMS background), with no flashing-style
repetitive alarms: repeated news is rate-limited. Volume preferences persist like every setting.

## 7b. HCI principles → where they live in the code (11F.6)

| Principle | Implemented as |
|---|---|
| Nielsen 1 · Visibility of system status | Minimap arrow + route, "You are here / Going to", live status badges, tutorial progress bar "n of 16" |
| Nielsen 2 · Match with the real world | Campus map with real places (Plaza, Harborwalk, halls); beginner card "what it is / what it does" (`content/learning.js`) |
| Nielsen 3 · User control and freedom | Tutorial Skip / Back / Replay; N or Esc closes the map; Remove waypoint; Reset camera / Reset all settings |
| Nielsen 4 · Consistency and standards | One key table (`config.input.bindings`) feeds every key cap; zone colours identical in world, minimap, map, HUD |
| Nielsen 5 · Error prevention | Map points snap to walkable ground (`snapToWalkable`); opacity slider can't hide the HUD (min 50 %) |
| Nielsen 6 · Recognition rather than recall | Help strip, key caps on every button, map legend with shapes + words, place list with distances |
| Nielsen 7 · Flexibility and efficiency | Keyboard-only and mouse paths; experienced players skip the tutorial (saved); Guide me from the map |
| Nielsen 8 · Aesthetic and minimalist design | Inspect card: beginner lines first, technical text behind "More detail" (progressive disclosure) |
| Nielsen 9 · Recognise, diagnose, recover from errors | Blocked request = what happened · why · "Fix: …" (`nextStepFor`), failure + breach help; W A S D → "Move with the arrow keys" (`modes/KeyHelp.js`) |
| Nielsen 10 · Help and documentation | Interactive tutorial, idle hints, controls guide, info terminals, beginner card |
| Fitts's law | Large primary buttons (≥ 32 px), "Guide me" next to the selection, list rows full-width |
| Hick's law | Tutorial teaches one action per step; the map's side panel shows one selection with ≤ 2 actions |
| Gestalt (proximity, similarity) | Settings in labelled groups; same shape = same kind on the map (squares = terminals, pictograms = places) |
| Cognitive load | 2–4 sentence panels; the first-steps list steps aside during the tutorial; key help can be hidden |
| Spatial orientation | North-up minimap + facing arrow, district names on the map, "Center on me" (C) |
| Immediate feedback | "Nice!" on each completed tutorial step, toasts for every request result, camera limit chips |
| Accessible interaction | Every panel keyboard-operable, visible focus, status = colour + shape + word |

## 8. Constraints

- **UMass Boston interpretation (11E, user-approved 2026-12-02):** a futuristic interpretation of the campus,
  not a reconstruction. Large readable **"UMass Boston"** lettering on the Beacon-inspired monument is an
  explicit user-approved exception to the no-real-brands rule; no official seal or logo is copied. Check the
  university's name/logo guidelines before any public release.
- Dependencies stay `three` + `vite`; icons are inline SVG/Unicode; text textures are generated at runtime.
- Draw-call budget 150 (hub is at 136): every 11B–11G addition must be batched or instanced; the minimap is
  a 2D canvas drawn from layout data.
