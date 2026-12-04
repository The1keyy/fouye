# FOUYE — Game Design Document

## 1. Vision

**FOUYE** is an immersive, browser-based, third-person 3D educational game. Players walk through a
futuristic low-poly "Cloud Campus" where cloud infrastructure is a physical place you can walk
through. Servers are glowing towers, data packets are light pulses running along network cables,
firewalls are energy gates, and identity permissions are locked vault doors. Players learn
cloud computing and cybersecurity fundamentals by exploring this world and changing how it
behaves. They play as an athletic, tattooed streetwear cloud engineer with barrel twists and a
signature gold cloud pendant that lights up with the network's security state, followed
everywhere by his loyal dog Byte (§8.1–8.2).

**Pitch:** *"Walk inside the cloud. See the traffic. Configure the defenses. Watch the results
happen in 3D."*

### Design pillars
1. **Visible systems.** Every concept is shown as something you can see move: traffic flows,
   blocked packets bounce off, denied users hit a locked door.
2. **Learn by doing.** Players change rules and permissions and immediately watch what happens.
   Reading is short and supports the action.
3. **Safe to fail.** Mistakes show visual, understandable consequences, and it's easy to retry.
4. **Polished but small.** A few areas that feel finished beat many areas that feel rough.

### Target audience
- First- and second-year IT/CS students and curious beginners with no cloud or security background
- Runs in a modern desktop browser (Chrome, Edge, Firefox, Safari) with keyboard and mouse
- Session length: 5–10 minutes per challenge level, open-ended in Free Roam

## 2. Learning objectives

After playing, the player should be able to:

| # | Objective | Where it's taught |
|---|---|---|
| L1 | Describe the client → load balancer → servers → database request path | Compute Zone, Level 1 |
| L2 | Explain why load balancers and multiple servers improve availability | Compute Zone, Level 1 |
| L3 | Tell public resources from private ones (public vs private subnet) | Compute Zone, Level 1 |
| L4 | Explain what a firewall rule is (source, port, protocol, action) | Firewall Zone, Level 2 |
| L5 | Apply "default deny" and "first matching rule wins" | Level 2 |
| L6 | Spot common malicious traffic patterns (port scans, brute-force SSH) | Level 2 |
| L7 | Explain users, roles, and policies in identity and access management (IAM) | Identity Vault, Level 3 |
| L8 | Apply least privilege; know that an explicit deny overrides an allow | Level 3 |
| L9 | Explain "blast radius" when credentials are compromised | Level 3 |

**How Challenge Mode checks them (Phase 10, as built).** A mission cannot be completed without doing what the
objective asks.

| # | What the player must do to complete or earn the star | Gate |
|---|---|---|
| L1 | Inspect the load balancer, then restore every hop (LB → 3 servers → database) until a test request is answered end to end | Completion |
| L2 | Keep ≥ 80 % of requests answered for 60 s while a server fails (capacity-limited: 2 servers cannot carry the traffic) | Completion; ≥ 90 % = star |
| L3 | Choose who may reach the database (Private / Public); a public database is flagged and explained | Star |
| L4–L5 | Edit ordered rules so each wave delivers ≥ 90 % of visitors **and** blocks ≥ 90 % of attacks; "block everything" and "allow everything" both fail with the first wrong decision explained | Completion |
| L6 | Waves add port scans, SSH brute force from the known-bad range, then database probes; admins' SSH must still get in | Completion |
| L7 | Review identities, jobs and policies; the work shift passes only when every job's door opens | Completion |
| L8 | The stolen-badge drill fails (a strike) if the Intern can open any door its job doesn't need; no FullAccess / nothing unneeded = stars. *Explicit deny is explained in the console and the help but not required by a mission.* | Completion + stars |
| L9 | The drill shows the attacker trying the Intern's badge on 5 doors; every opened door is a breach, named in the feedback | Completion |

## 3. Core gameplay loop

```
Explore ──► Discover (terminal/interactable) ──► Learn (short info panel)
   ▲                                                   │
   │                                                   ▼
Reward (stars, unlocks, visual change) ◄── Experiment (configure rules / permissions)
                                                       │
                                     Observe (3D world reacts in real time)
```

## 4. Controls — keyboard-first, two-handed layout

FOUYE is fully playable with the keyboard alone. The **right hand** rests on the arrow keys
(movement) and the **left hand** on `Q W E R` / `A S D F` (camera and actions), so moving and
acting at the same time is comfortable. **WASD does not move the character**: those keys are
actions. The mouse is optional.

### 4.1 Movement (right hand)
| Key | Action | Type |
|---|---|---|
| `↑` | Move forward (away from the camera) | hold |
| `↓` | Move backward (toward the camera) | hold |
| `←` | Move left | hold |
| `→` | Move right | hold |
| `Shift` | Sprint (while moving) | hold |
| `Space` | Jump (small hop) | press |

Movement is camera-relative, and diagonals (e.g. `↑`+`→`) are normalized so they're no faster
than straight movement. The character turns smoothly to face its direction of travel.

### 4.2 Camera and actions (left hand)
| Key | Action | Type | What it does |
|---|---|---|---|
| `Q` | Rotate camera left | hold | Orbits around the player; eases in and out |
| `R` | Rotate camera right | hold | Same, other direction |
| `W` | Inspect | press | Focuses on the nearest infrastructure object and shows what it is (name, role, one-line explanation) |
| `E` | Interact | press | Performs the nearby object's primary action: read a terminal, power or connect a component, open a door, use a console |
| `A` | Toggle network visualization | press | Shows/hides the traffic overlay: packet flows, link labels, color legend |
| `S` | Open security configuration | press | Opens the Security Console (Firewall rules; IAM policies once unlocked). In a challenge it opens the console that level uses |
| `D` | Display resource information | press | Toggles a live info card for the nearest resource: type, status, load, connections, packets handled |
| `F` | Execute | press | Runs the current simulation or sends a test network request (e.g. send a request through the Level 1 path, start the next firewall wave, test an IAM access) |

**Inspect vs Interact vs Info:** `W` *explains* (learning), `E` *acts* (changes the world), `D`
*monitors* (live numbers). One key per verb keeps the controls predictable.

### 4.3 Interface
| Key | Action | Type |
|---|---|---|
| `Tab` | Show mission objectives | hold (shows while held) |
| `Esc` | Pause / resume; closes an open panel first | press |
| `M` | Mute / unmute audio | press |
| `C` | Reset camera behind the player | press |

### 4.3b Camera and map keys (approved 2026-12-02; Z/X/T/G/V built in 11D, N in 11F)
| Key | Action | Type |
|---|---|---|
| `Z` / `X` | Zoom camera in / out (2.2–16 m; also the mouse wheel) | hold |
| `T` / `G` | Tilt camera up / down (−30°…60°) | hold |
| `V` | Toggle the elevated overview (district labels, "You" marker; V again returns to your view) | press |
| `C` | Reset the camera behind you at your chosen view (also leaves the overview) | press |
| `N` | Toggle the full campus map (zoom Z/X, pan with arrows, C centers on you, Enter marks a spot, Guide me) | press |
| `Enter` / `Backspace` | Tutorial: next / previous instruction (info steps only; gameplay never used them) | press |
Arrows still move, Space jumps, QWER/ASDF keep their actions; WASD never moves. Camera views (Settings): Close
3.2 m · Standard 5.5 m · Wide 10 m, fine-tuned with "Camera distance"; "Reduce camera motion" makes every
automatic camera move near-instant (also on with the OS setting). When an obstacle would pull the camera into the
player, it rises over it instead. Pause menu: Return to Central Hub, Reset position (stuck recovery; a "Stuck?"
hint appears after ~2.5 s of pushing against something).

### 4.4 Optional mouse
- Clicking the 3D view captures the mouse (pointer lock), and moving it orbits the camera. `Esc`
  releases it. Mouse look can be turned off in Settings.
- The mouse wheel zooms (clamped 2.5–9 m).
- Opening a UI panel frees the cursor for clicking. Panels are also fully keyboard-navigable.

### 4.5 Input rules
- Held controls (movement, sprint, camera rotation, objectives) act every frame while held.
  Single-press controls (inspect, interact, toggles, execute, pause, mute, reset) fire **once
  per key press**, never from key-repeat.
- Movement and actions work at the same time (e.g. sprint with `↑`+`Shift` while tapping `E`).
  Note: some keyboards can't register certain 4+ key combinations (hardware "rollover" limit).
- While typing in a configuration field (firewall rule, IAM policy), gameplay keys are ignored.
- When the window loses focus, all held keys are released (no runaway movement).
- During gameplay, arrow keys/Space/Tab don't scroll or change browser focus. In menus they work normally.
- Every key is defined in one bindings table (`config.input.bindings`), so a rebinding screen can
  be added (Could tier).
- Every guide and prompt shows the *currently bound* key: the menu has a **Controls guide**, and
  the HUD shows context prompts such as `[E] Open Firewall Console`, `[W] Inspect`, `[D] Info`.

## 5. Game modes

### 5.1 Free Roam
- The whole Cloud Campus is open. No timer, no fail state.
- Info terminals in each zone explain concepts.
- Sandbox consoles: the Firewall and IAM consoles work exactly as in challenges, but without
  scoring, so players can experiment freely.
- Live ambient traffic always flows between buildings.
- **Discovery tracker:** the HUD shows terminals read (e.g. "Concepts discovered 7/16"); it persists between sessions.

### 5.2 Challenge Mode — three levels
Each level loads a focused setup in the same world, has explicit objectives in the HUD, and is
scored with 1–3 stars. Levels unlock in order. Progress is saved in `localStorage`.

#### Level 1 — "Bring It Online" (Cloud infrastructure)
- **Story:** A new web app is down. Get it serving users.
- **Mechanics:** The player walks to the infrastructure components and activates or connects them
  with `E` (`W` explains each component, `D` shows its live status, `F` sends a test request
  through the path): Internet Gateway → Load Balancer → Web Servers (×2–3) → Database (in the private zone).
  When a link is completed, packets start flowing along it.
- **Twist:** Midway, one web server fails (it flashes red and smokes). If the player connected
  enough servers, the load balancer reroutes traffic and the app stays up. If not, requests fail
  and the player must bring a standby server online.
- **Objectives:** Connect the full request path. Keep uptime ≥ 95% for 60 seconds. Keep the
  database private (connecting it straight to the Internet Gateway is allowed but costs a star,
  with an explanation).
- **Stars:** ★ path complete · ★★ survived the failure · ★★★ survived it with the database kept private.
- **Teaches:** L1, L2, L3.

#### Level 2 — "Hold the Line" (Firewall)
- **Story:** The app is live, and attackers have noticed it.
- **Mechanics:** The player opens the Firewall Console (`S`, or `E` at the security gate) and edits
  an ordered rule list, then presses `F` to start the next wave. Each rule has a priority, action (ALLOW/DENY), protocol (TCP/UDP/ANY), port
  (22/80/443/3306/ANY), and source (Internet / Admin Office / Known-Bad Range / ANY).
  Evaluation is **first match wins**, and **default deny** applies to anything that matches no rule.
- **Waves:** Traffic arrives in 3 waves of increasing intensity, color-coded on the cables:
  legitimate HTTPS (cyan), admin SSH from the office (green), port scans (orange),
  SSH brute force from a bad range (red), and direct database access attempts (purple).
  Allowed packets pass through the gate. Denied packets shatter against it.
- **Objectives:** Legitimate traffic delivered ≥ 90%. Malicious traffic blocked ≥ 90%.
- **Stars:** based on both percentages, plus a bonus star for a minimal rule set (≤ 4 rules).
- **Teaches:** L4, L5, L6.

#### Level 3 — "Least Privilege" (IAM)
- **Story:** The team has grown. Give everyone exactly the access they need.
- **Mechanics:** The IAM Console (`S`, or `E` at the badge reader) lists principals (Developer, Auditor, Intern, Backup Service)
  and attachable policies (e.g. `storage:Read`, `storage:Write`, `db:Read`, `db:Admin`,
  `logs:Read`, `*:*` "FullAccess"). NPC avatars walk to vault doors (Storage Vault, Database
  Vault, Log Archive). A door opens only if their effective permissions allow the action.
- **Phase A:** Every NPC must complete their job. Unmet tasks appear as NPCs stuck at doors.
- **Phase B, the breach** (starts with `F`): The Intern's credentials are "stolen". A red attacker avatar tries every
  door using the Intern's permissions. Every door it gets through shows the blast radius.
- **Evaluation:** explicit DENY > explicit ALLOW > implicit deny.
- **Stars:** ★ all jobs complete · ★★ no `FullAccess` used · ★★★ the breach reaches no door the
  Intern doesn't need.
- **Teaches:** L7, L8, L9.

### 5.3 Fail and retry
Challenges can't be permanently lost. When a threshold isn't met, the level ends with a results
screen that says what went wrong in one or two sentences and offers **Retry** and
**Back to Campus**.

### 5.4 Challenge Mode as built (Phase 10, 2026-12-04)
Where the build differs from §5.2, this section wins. All teaching text lives in `src/content/challenges.js`;
tunable numbers live in `config.challenges`.

- **Flow:** Main menu → Challenges (level select: stars, Completed / Not played / Locked) → briefing (scenario,
  "You will learn", keys) → the mission runs **inside Free Roam** in the same campus. The whole movement, camera,
  map, console and accessibility set stays available. → results (Completed / Not completed, the reasons, stars
  earned or missed, objectives done, concepts) → Retry / Play again · Next mission · Free Roam · Main menu.
  Pause (Esc) offers Restart mission and Exit mission.
- **Objectives are sequential** and shown on the HUD mission card (current objective, its key, progress).
  - Holding Tab shows the full list and a hint.
  - "More help" appears after 45 s on one objective or after a failed test.
  - A one-time nudge comes at 60 s.
  - Each objective with a place points the navigation arrows there.
- **Fair scoring:** no timer, and no penalty for hints, slowness or accessibility settings.
  - Completing the mission earns the first star. The other two reward the security or reliability quality of
    the solution.
  - A failed test is a "strike" with an explanation. Levels 2 and 3 end after 3 strikes. Retry is always free.
  - The best result is kept. Level n + 1 unlocks when level n is completed.
- **Isolation:** the sandbox is unchanged after a mission. Machine states, firewall rules, IAM attachments and the
  ambient traffic and NPC settings are snapshotted at the first start and restored on exit. Saving the sandbox,
  sandbox hints and the console's solution presets (Recommended, Least privilege) are off during a mission.
- **Level 1 — Bring It Online**
  - **Start:** the Load Balancer is off, web1 has failed, web2–4 and the database are off.
  - **Objectives:** inspect the Load Balancer (W) → switch it on (E) → 3 web servers online (E; the failed one
    restarts) → start the database (E) and choose **Private** or **Public** access → a test request (F) is
    answered → keep the site up for 60 s.
  - **Twist:** at 8 s a web server fails. "Answered" is limited by server capacity: ~420 requests per second per
    server against the demand curve, and requests that need the database fail while it is down.
  - **Pass:** at least 80 % of requests answered. Doing nothing after the failure gives about 78 %.
  - **Stars:** ★ completed · ★ at least 90 % answered · ★ database kept private. A public database is allowed
    but flagged, with an explanation.
- **Level 2 — Hold the Line**
  - **Start:** the gate is wide open (one "allow anything" rule).
  - **Objectives:** reach the Firewall → watch an unscored demo wave get through → open the console (S) →
    hold wave 1 (HTTPS visitors + scans), wave 2 (+ admin SSH from the office + SSH brute force) and wave 3
    (+ database probes). F sends each wave.
  - **Holding a wave:** at least 90 % of legitimate traffic delivered **and** at least 90 % of attacks blocked.
    Blocking everything therefore fails ("Too strict"), and so does allowing everything ("Too open"). Each
    failure names the first wrong decision.
  - **Stars:** ★ all three waves held · ★ last wave perfect · ★ a perfect last wave with 4 rules or fewer.
- **Level 3 — Least Privilege**
  - **Start:** the Developer and the Intern have FullAccess, the Auditor has nothing, and the Backup Service has
    DbAdmin.
  - **Objectives:** reach the IAM Terminal → open the Identity & access console → "everyone can do their job"
    (F runs the work shift: every identity walks its jobs to the vault doors) → the stolen-badge drill (F: an
    attacker tries the Intern's badge on 5 door actions).
  - **Mistakes:** a failed shift explains who was blocked, with no strike. Any drill door the Intern does not
    need is a breach and a strike.
  - **Stars:** ★ completed (every job works and the badge is contained) · ★ no FullAccess anywhere · ★ nobody
    holds more than their jobs need.
- **Not built:** 10.7 (Could) "Byte celebrates" is deferred to Phase 13 polish.

## 6. World design — "Cloud Campus" (built in Phase 4)

One floating 120 × 120 m platform above a dark data void (rocky underside, floating debris),
under a starry night sky with horizon fog. North is −Z.

```
                         IDENTITY VAULT (z ≈ −40, purple)
                 vault building · 3 vault doors · badge readers · IAM console
                                     │
 COMPUTE ZONE (x ≈ −40, cyan) ─── HUB (0, 0, green) ─── SECURITY PERIMETER (x ≈ +40, red)
 load balancer tower              cloud core landmark       perimeter wall + firewall
 4 rows of web-server racks       (rotating rings,          energy gate, protected app,
 private subnet: 2 DB silos       floating cloud)           watch towers, barriers,
 object storage (jumpable)        plaza ring, planters,     quarantine cage
 mezzanine with stairs            signs, spawn (0, 18)
                                     │
                          INTERNET GATEWAY arch (z ≈ 46, amber)
```

- **Paths:** glowing floor strips in each destination's color lead from the plaza to every zone;
  glowing cables trace the request path (gateway → hub, load balancer → servers → databases).
- **Terminals:** 4 per area (16), placed with a clear standing spot in front (Phase 6 makes them interactive).
- **Movement play:** stairs up to the compute mezzanine (1 m), a jumpable storage stack (0.6 m → 1.6 m).
- **Boundaries:** a glowing railing around the edge plus invisible walls; the camera may look past them.
- **Lighting mood:** cool moonlight with soft shadows that follow the player, soft image-based ambient,
  colored landmark lights, neon that "breathes", gentle bloom.

### 6.1 UMass Boston campus interpretation (Phase 11E)
The hub is now **UMass Boston Plaza** — a stylized interpretation, not a replica (DESIGN_SYSTEM §5b):
- **The Beacon** at the center: a three-tier blue pedestal, four blue fins leaning in to a glowing lantern
  (9.6 m), and the floating cloud with its rings crowning it (11.9 m) — the campus landmark, visible from every
  zone entrance and in the overview.
- **UMASS BOSTON** standing LED-pixel letters (15 m long, 1.5 m tall) facing the spawn point (user-approved
  exception to the no-real-brands rule; no seal or logo; check the university's guidelines before any public release).
- **Plaza:** paving disc, round benches around four trees, benches facing the Beacon, lamp posts on every path,
  four "Gathering Grove" lawns between the paths.
- **Campus:** academic buildings in three corners (brick base, blue-glass curtain walls, lit floors) and the
  **Harborwalk** in the south-east: water, granite quay, boardwalk, benches, lamps and the Overlook pier
  (a Navigate destination with its own sign).

## 7. Educational content

- **Info terminals:** 16 total (4 per area, incl. the hub). Each has a title, a 2–4 sentence explanation, a
  "see it in the world" hint, glossary terms it unlocks, and (Could) a one-question check.
- **Interactive infrastructure:** the gateway, load balancer, four web servers (one per rack row), database and
  object storage can be powered off/on (`E`), inspected (`W`) and monitored live (`D`). Switching one off starves
  everything downstream; switching a web server off makes the load balancer reroute to the others, which get
  busier (and drop requests when overloaded). The info card explains each state in plain words.
- **Live traffic (Phase 7):** packets ride the cables: requests (white), responses (green), database/storage
  data (blue), errors (orange), blocked/lost (red burst). `F` sends a gold test request and reports its path or
  where it was blocked. `A` shows the network view (labels with live numbers + legend).
- **Firewall sandbox (Phase 8):** traffic for the protected application crosses the firewall gate in the
  Security perimeter. The gate starts **wide open**; `S` (or `E` at the gate) opens the Security Console to
  edit ordered rules (action, protocol, port, source) and watch the result live: allowed packets pass with a
  green ring, blocked ones shatter in red, every decision is explained in one sentence, and the console scores
  legitimate traffic delivered vs attacks blocked. Ambient attacks: port scans, SSH brute force, database probes.
  The pendant turns green when legitimate traffic passes the player's rules and red when an attack gets through.
- **Identity & access sandbox (Phase 9):** the Developer, Auditor, Intern and Backup Service (a drone) walk to
  the vault doors their jobs need. Each attempt is decided by the IAM rules: the door slides open with a green
  glow, or flashes red with a padlock; a name tag shows the result. The team starts **over-privileged** (the
  Intern has FullAccess); the Security Console's Identity & access tab lets the player detach/attach policies,
  see each identity's effective permissions, and run an access test (F). The pendant turns green / red with
  the results near the vault.
- **First steps:** a short checklist (read, inspect, info card, network view, test request, reroute) teaches each
  verb once to newcomers, then disappears for good.
- **Glossary:** reachable from the pause menu. It lists every term the player has unlocked.
- **Tone:** friendly, precise, no jargon without a definition.
- All text lives in `src/content/` as data, which makes it easy to review for accuracy.

## 8. Art direction

- **Style:** futuristic low-poly, flat-shaded geometry, dark navy/charcoal base surfaces, neon emissive
  accents color-coded per zone (cyan compute, orange/red security, purple identity, green hub).
- **Lighting:** a cool moonlight directional light with soft shadows, a hemisphere fill light,
  emissive materials, a few point lights on key landmarks, and slowly pulsing light on active
  systems. Optional bloom (Should tier).
- **Atmosphere:** exponential fog, a gradient sky dome, floating particle "data dust".
- **Characters:** see §8.1 (player) and §8.2 (dog companion).
- **Movement feel:** walk 3.2 m/s, sprint 6.2 m/s, 1.2 m jump with forgiving timing (a jump still
  works 0.1 s after leaving a ledge, and a press up to 0.12 s before landing is remembered), steps up to
  0.3 m are walked onto, and the player slides along walls instead of sticking.
- **Readability:** color always carries meaning (traffic type, allowed/denied). Shape and
  labels back it up for color-blind players.

### 8.1 Player character: the cloud engineer (premium streetwear)

**Identity:** a confident, athletic, dark-skinned adult man, FOUYE's cloud engineer: cool, focused,
and unmistakable from any angle. Representation is respectful and natural: realistic skin tone,
natural facial proportions, a calm and self-assured expression. Polished, stylized 3D; anatomy and
clothing are sculpted as smooth shapes, not stacked blocks.

| Element | Design |
|---|---|
| Body | Athletic and shirtless: sculpted pecs, abs, lats, shoulder blades, deltoids, biceps/triceps, forearms |
| Skin | Rich deep brown; slightly satin finish so the light shapes the muscles and face |
| Face | Sculpted jaw, chin, cheekbones, brow ridge and eye sockets; almond eyes (whites, brown irises, pupils, glints, heavy upper lids for a calm look), straight focused brows, nose (bridge, tip, wings), full lips, ears; blinks |
| Hair | **Barrel twists** (thick rope-twisted strands) falling to the neck, tied with a **red paisley bandana** across the forehead, knotted at the back with two tails |
| Tattoos | Artistic line work: chest wings with feather strokes and a collarbone banner; back: a cloud with red halftone fill and circuit "roots" down the spine; dot-work mandalas on the shoulder blades; chevron shoulder caps; full sleeves (geometric bands, flowing curves, circuit lines, a small cloud on the forearm) |
| Bottom | Slightly sagging **black cargo pants** (red waistband showing), side cargo pockets, stacked hems, black belt with a gold buckle |
| Shoes | **Black and red high-top sneakers**: red midsole, heel and side panels, red laces (no real-world brand marks) |
| Jewelry | **Thick gold Cuban link chain** (reflective metal), gold Cuban bracelet (right wrist), red band (left wrist) |

**Signature pendant:** a custom **gold cloud** with a raised **cybersecurity shield** and a **keyhole**
cut through its center, ~12.5 cm wide so it reads during gameplay. Polished metallic gold with
reflective highlights (environment reflections). It **swings** like a real pendant: back against
the chest when he sprints off, forward when he stops, outward on turns, floating while falling,
a kick on landing.

**Pendant as a security indicator (in-world UI):**

| State | Look | Meaning | Triggered by (when the simulations exist) |
|---|---|---|---|
| idle | plain gold | nothing happening | default; timed states return here |
| secure | **green** glow, calm breathing pulse | secure connection / authorized access | IAM access granted, firewall allows legit traffic, objective met (Phases 8–10) |
| traffic | **blue** glow, quick data pulses | active network traffic | packets flowing through the player's area, `F` sending a request (Phase 7) |
| threat | **red** glow, urgent blink | threat / access denied | malicious packet reaching a service, IAM denial, breach (Phases 8–10) |

The glow is emissive (self-lit), so it reads at night without extra lights. Simulations only emit an
event; the character shows it (ARCHITECTURE §5.3c).

### 8.2 Dog companion: Byte (placeholder name)

**Identity:** a stylish, muscular, loyal street dog (pit-bull-type mix) who follows the engineer
everywhere. Powerful but friendly: soft raised brows, bright eyes with glints, tongue out, a tail
that never stops wagging.

| Element | Design |
|---|---|
| Body | Smooth sculpted build: deep chest, tucked waist, heavy shoulders and haunches, spine ridge, back legs angled at the hock |
| Coat | Warm brown; white chest blaze, muzzle and front socks; darker rose ears and brows |
| Head | Broad skull, strong cheek muscles, defined "stop", white muzzle, glossy nose, pink tongue |
| Accessory | **Vintage metal chain collar**: chunky reflective brass-steel links with a glowing **cloud tag** in the FOUYE accent color |

**Behavior (implemented):** follows a slot behind and to the side of the player at a natural distance;
slows smoothly on arrival; never crowds the player; **steps out of the player's path** when the
player walks toward it; slides around obstacles; keeps up with sprinting; looks at the player when
they stop; sits after ~3 s; catches up instantly if left far behind.
**Animations (implemented):** **idle** (breathing, slow look-around, an occasional sniff at the ground,
sit with a curious head tilt), **walk** (trot: diagonal leg pairs), **run** (gallop: front pair then
back pair, flexing spine, ears pinned back, tail streaming), plus tail wag, ear flop and panting.
**Later (optional):** sniff/point at interactables (6.1), naming the dog. Done: celebrate on level complete
(10.7); paw steps, a rare bark, panting and a happy bark (Phase 12.6).

### 8.3 Character art rules
- Polished stylized 3D: sculpted smooth shapes (utils/lowpoly.js `sculpt`), recognizable anatomy and
  clothing, merged per bone. Budgets: player ≤ 18,000 triangles, dog ≤ 7,000; together ≤ ~45 draw
  calls (+ shadows). Both stay far below the 300k-triangle scene budget.
- Tasteful and school-appropriate; respectful representation; no logos or brands of real companies.
- Keep the silhouette elements (twists + bandana, chain + pendant, sneakers) and the bone names stable.

## 9. Audio direction (built in Phase 12)

**Principle:** calm, original, informative, never required. Every sound is synthesized live by the game with the Web
Audio API (no recordings, no audio files, no borrowed music), and every sound has a visual twin, so the game is fully
playable muted or deaf. Full inventory, event map, tests and the listening protocol: `docs/AUDIO.md`.

- **Identity:** one palette of soft sine / triangle "glass" tones in A minor pentatonic around C major. Good news
  rises (major intervals), problems fall (a soft minor step or a low thud, never a harsh alarm). Opposite outcomes
  differ in timbre *and* pitch: allow = light high tick vs block = low filtered zap; grant = bright two-note chime vs
  deny = low double bonk.
- **Music:** one understated generative pad (Am7 → Fmaj7 → C → Em7, gliding, with sparse pentatonic plucks). Moods
  only change level and brightness: menu, play (quieter, darker), focus (Challenge Mode). Ducked to 35 % in the
  pause menu. There is only ever one pad.
- **Ambience:** one quiet positional bed per district, heard only near it (linear falloff, at most two overlap):
  Hub — a slow-beating two-note beacon tone; Compute — server-room hum, fan hiss and occasional relay ticks;
  Security — the firewall gate's low pulsing fifth; Identity — airy shimmer and a faint bell; Harborwalk — water.
- **Effects:** interface (move, select, open, close, confirm, notify, warning, error, objective), infrastructure
  (power on/off at the component, connection established, request sent / delivered / failed, server failure),
  security (rule applied, allowed / blocked packet, security warning, breach, IAM granted / denied, vault door
  open / close, pendant secure / threat), Challenge Mode (intro, objective done, wave start, success, failure,
  one rising chime per star, level unlocked), navigation (arrival, discovery), movement (footsteps walk / run,
  jump, landing) and Byte (paws, rare bark, panting, happy bark).
- **Restraint:** cooldowns per kind of news; one interface sound per frame; packet ticks limited to one per kind
  every 0.16 s and heard at the gate; the latest access decision is the one heard; footsteps follow the animated
  foot plants (none standing or airborne); Byte barks on some arrivals only, at most once per 45 s.
- **Mixing and control:** buses Master → Music, Ambience, Sound effects with sliders in Settings → Audio (%, saved),
  "Mute all sound" and **M** (in play) with a toast and a visible "Sound off · M" HUD row, and **Reset audio**.
  Audio starts only after a real user gesture (autoplay policy); a hidden tab suspends it.

## 10. UI and HUD

- **Main menu:** title over a slowly orbiting 3D camera of the campus, with Free Roam,
  Challenges (level select with stars and locks), **Controls guide**, Settings, Credits. The pause
  menu also links to the Controls guide.
- **HUD (redesigned in 11B, DESIGN_SYSTEM §3):** five default areas — guide (top left), concepts counter (top right),
  notifications (bottom left, at most 2), the **action bar** (bottom center: what you face, its verbs as key caps, a hint
  when something is close but not usable, short confirmations of your own actions) and the help strip (bottom right,
  movement + global verbs, toggles light up). On demand: info card (D), network view legend (A). Objectives panel (hold `Tab`; always-on summary in Challenge Mode),
  timer and metrics (uptime %, blocked %), discovery counter (Free Roam), subtle crosshair, and
  toast notifications.
- **Status area (top right, 11C):** "You are here: <zone>", "Going to: <destination> · 34 m" while guided, and the
  concepts counter, in one card; the info card (D) stacks below it. A **zone banner** (top center, ~2.6 s) names each
  district and its purpose when you enter it.
- **Panels:** Info Terminal, Inspect card (`W`), Resource info card (`D`), Security Console
  (`S`: Firewall + IAM tabs), Results screen, Pause, **Navigate** (11C: Back to Central Hub, Stop guidance, 12
  destinations by zone with pictogram + function), **Controls guide**, Settings (volume, mouse look
  on/off, mouse sensitivity, invert Y, keyboard camera speed (Q/R, T/G), graphics quality Low/Medium/High,
  **Navigation help Full / Minimal / Off**, **Camera view Close / Standard / Wide, Camera distance, Reduce camera
  motion, Reset camera settings** (11D)), Glossary.

### 10.1 Navigation and wayfinding (Phase 11C)
- **Signage** (environment, always on): hub directory and future UMass Boston Plaza kiosks facing the spawn point,
  eye-level exit signs on every hub path (front: the zone ahead + arrow; back: "Central Hub · You are here" + where the
  other zones are), district gantries over each entrance, the gateway arch, and nameplates on every machine (name +
  one-line function). Permanent dim floor chevrons on the four hub paths point toward each district.
- **Guidance** to a destination chosen in Navigate (pause menu, or `E` at a hub directory) or suggested by the
  first-steps checklist: floor chevrons along a route that bends around buildings (waypoint graph + A*), a light
  beacon over the target, a screen marker with the walking distance that sticks to the screen edge with an arrow when
  the target is out of view, and an "Arrived" confirmation. Arriving at a machine always puts it within reach.
- **Navigation help** (Settings, default Full): Full = all guidance + next-step suggestions + hints; Minimal = marker
  and beacon only; Off = signs only. No new keys: Navigate lives in the pause menu and at the directories; the full
  campus map stays on `N` (11F).
- **Style:** dark glassmorphism panels, monospace accents, and the zone accent color for highlights.

### 10.2 Map, tutorial, learning help and accessibility (Phase 11F)
- **Minimap** (top right, north-up): zones, plaza + Beacon, paths, the player's arrow, the current route and
  destination. **Full campus map (N)**: every district, the plaza, halls, Harborwalk + Overlook, terminals and
  places with walking distances; select a place or mark a spot (snapped to walkable ground) and press Guide me.
- **First-time tutorial** (16 steps, ~3 minutes): welcome → plaza → walk → jump → Q/R → Z/X → T/G → V → minimap + N
  → follow the arrows to the Load Balancer → inspect → what it does → F test request → watch it → answered vs
  blocked → explore. Each step completes only when the action is detected. Skip any time; Replay from the pause
  menu; never forced on returning players.
- **Learning help**: the inspect card (W) explains what it is, what it does, why it matters, how to use it and
  what happens if it changes; "More detail" for the technical version; "Try it" sends a request. Every failure
  says what happened, why, and what to do next.
- **Accessibility** (Settings): text size 100/125/150 %, high-contrast interface, colour-vision-safe status
  colours (UI and world), HUD opacity, key help and minimap on/off, tutorial hints, plus the 11D camera comfort
  settings. All saved on the device.

### 10.3 Usability polish and validation (Phase 11G)
No new mechanics; the existing experience was audited, fixed and measured (details: `docs/UI_UX_EVALUATION_REPORT.md`).
- **One voice at a time:** on the first Free Roam only the tutorial speaks; guidance toasts replace each other.
- **Pause menu:** 4 "where am I" actions (Resume, Campus map, Return to Central Hub, Reset position) + a grid of 6.
- **Places:** the Harborwalk is its own location; "You are here" and "Arrived" always name the same place.
- **Camera:** keeps line of sight to the player's body (no sign can hide the player); the inspect view frames the object.
- **Byte** rejoins beside you if it falls behind (no redesign; character and dog unchanged).
- **Teaching text** matches the simulation (request path incl. the database; blocked packets are dropped; every
  request is checked against IAM policies); simplifications are stated in the network legend.
- **Accessibility:** Tab stays inside open panels; visible focus on map places; the colour-vision-safe palette also
  recolours traffic packets; OS "reduce motion" is honoured. Measured contrast ≥ 4.5 : 1 for all HUD/panel text
  (not a formal WCAG audit).
- **Human testing:** a protocol for 3–5 first-time players exists (`docs/USABILITY_TEST_PROTOCOL.md`); sessions
  are still to be run.

## 11. Scope tiers

Used to decide what gets cut if time runs short.

| Tier | Features |
|---|---|
| **Must** | Engine and loop, third-person streetwear cloud-engineer character (signature security pendant) with a dog companion, keyboard-first controls (arrow movement, Q/R/C camera, action keys) with optional mouse camera, collision, low-poly campus with lighting and shadows, interactables and info terminals, animated network traffic, firewall simulation, IAM simulation, Free Roam, Challenge Levels 1–3, main menu, HUD, pause, basic SFX and ambience |
| **Should** | Jump, sprint, camera collision, bloom, positional audio, settings persistence, glossary, graphics quality presets, Level 1 server-failure twist, loading screen |
| **Could** | Day/night cycle, quiz questions in terminals, NPC crowd ambience, gamepad support, mobile touch controls, rigged GLTF character (CC0), companion reactions (sniff/point at interactables, celebrate, bark), naming the dog, alternate outfits |
| **Won't (this project)** | Multiplayer, backend or accounts, procedural worlds, real network/cloud API calls, VR |
