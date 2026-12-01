# FOUYE — Game Design Document

## 1. Vision

**FOUYE** is an immersive, browser-based, third-person 3D educational game. Players walk through a
futuristic low-poly "Cloud Campus" where cloud infrastructure is a physical place you can walk
through. Servers are glowing towers, data packets are light pulses running along network cables,
firewalls are energy gates, and identity permissions are locked vault doors. Players learn
cloud computing and cybersecurity fundamentals by exploring this world and changing how it
behaves.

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
- **Discovery tracker:** the HUD shows terminals read (e.g. "Concepts discovered 7/12").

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

## 6. World design — "Cloud Campus"

One compact outdoor map, about 120 × 120 m, on a floating platform above a dark data void, with
three themed zones around a central hub.

```
                 ┌─────────────────────────┐
                 │   IDENTITY VAULT (IAM)  │   vault doors, NPC paths
                 │      purple accents     │
                 └───────────┬─────────────┘
                             │
┌──────────────────┐   ┌─────┴─────┐   ┌──────────────────────┐
│  COMPUTE ZONE    │───│   HUB     │───│ SECURITY PERIMETER   │
│ servers, LB, DB  │   │ spawn,    │   │ firewall gate,       │
│ blue/cyan accents│   │ welcome   │   │ red/orange accents   │
└──────────────────┘   │ terminal  │   └──────────────────────┘
                       └─────┬─────┘
                             │
                     Internet Gateway
                   (traffic enters here)
```

- **Hub:** spawn point, welcome terminal, mode portals, central "cloud core" landmark
  (an animated, rotating emissive structure).
- **Compute Zone:** server racks (instanced), load balancer tower, database cylinder in a fenced
  private zone, glowing cables.
- **Security Perimeter:** the firewall gate, an energy wall that packets cross, plus the console.
- **Identity Vault:** three vault doors, a badge reader, and the IAM console.
- **Boundaries:** invisible colliders at the platform edge and low railings for visual clarity.

## 7. Educational content

- **Info terminals:** about 12 total (4 per zone). Each has a title, a 2–4 sentence explanation, a
  "see it in the world" hint, and an optional one-question check.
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
- **Character:** a stylized low-poly technician built from primitives (body, head with glowing
  visor, arms, legs). It has a procedural walk/idle animation and an accent color that changes
  with the active zone.
- **Readability:** color always carries meaning (traffic type, allowed/denied). Shape and
  labels back it up for color-blind players.

## 9. Audio direction

- **Ambience:** a low server-room hum plus a soft synth pad, louder near server racks
  (positional audio).
- **Sound effects:** footsteps (subtle), interact blip, panel open/close, packet allowed (soft tick),
  packet blocked (zap), door open/deny, success chime, failure buzz, star awarded.
- **Synthesis:** most effects are synthesized with the Web Audio API (oscillators, noise,
  envelopes), so few or no audio files are needed. Any audio files must be CC0 and credited.
- **Mixing:** Master, Music/Ambience, and SFX buses with volume sliders in Settings. Audio starts
  only after a user gesture (browser autoplay policy).

## 10. UI and HUD

- **Main menu:** title over a slowly orbiting 3D camera of the campus, with Free Roam,
  Challenges (level select with stars and locks), **Controls guide**, Settings, Credits. The pause
  menu also links to the Controls guide.
- **HUD:** context key prompts near interactables ("[E] Interact  [W] Inspect  [D] Info"), objectives panel (hold `Tab`; always-on summary in Challenge Mode),
  timer and metrics (uptime %, blocked %), discovery counter (Free Roam), subtle crosshair, and
  toast notifications.
- **Panels:** Info Terminal, Inspect card (`W`), Resource info card (`D`), Security Console
  (`S`: Firewall + IAM tabs), Results screen, Pause, **Controls guide**, Settings (volume, mouse look
  on/off, mouse sensitivity, invert Y, keyboard camera speed, graphics quality Low/Medium/High),
  Glossary.
- **Style:** dark glassmorphism panels, monospace accents, and the zone accent color for highlights.

## 11. Scope tiers

Used to decide what gets cut if time runs short.

| Tier | Features |
|---|---|
| **Must** | Engine and loop, third-person character, keyboard-first controls (arrow movement, Q/R/C camera, action keys) with optional mouse camera, collision, low-poly campus with lighting and shadows, interactables and info terminals, animated network traffic, firewall simulation, IAM simulation, Free Roam, Challenge Levels 1–3, main menu, HUD, pause, basic SFX and ambience |
| **Should** | Jump, sprint, camera collision, bloom, positional audio, settings persistence, glossary, graphics quality presets, Level 1 server-failure twist, loading screen |
| **Could** | Day/night cycle, quiz questions in terminals, NPC crowd ambience, gamepad support, mobile touch controls, rigged GLTF character (CC0) |
| **Won't (this project)** | Multiplayer, backend or accounts, procedural worlds, real network/cloud API calls, VR |
