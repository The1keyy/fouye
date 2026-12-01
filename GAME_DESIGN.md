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

## 4. Controls

| Input | Action |
|---|---|
| `W A S D` | Move, relative to the camera direction |
| Mouse | Orbit the camera (pointer lock) |
| Mouse wheel | Zoom camera in/out (clamped) |
| `Shift` (hold) | Sprint |
| `Space` | Jump (small hop; Should tier) |
| `E` | Interact with the highlighted object |
| `Esc` | Pause menu / close panel (releases pointer lock) |
| `Tab` | Show current objectives (Challenge Mode) |
| `M` | Toggle mute |

Clicking the canvas captures the mouse. Opening any UI panel releases the mouse so the player can
use the cursor. Closing the panel captures it again.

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
  with `E`: Internet Gateway → Load Balancer → Web Servers (×2–3) → Database (in the private zone).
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
- **Mechanics:** The player opens the Firewall Console at the security gate and edits an ordered
  rule list. Each rule has a priority, action (ALLOW/DENY), protocol (TCP/UDP/ANY), port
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
- **Mechanics:** The IAM Console lists principals (Developer, Auditor, Intern, Backup Service)
  and attachable policies (e.g. `storage:Read`, `storage:Write`, `db:Read`, `db:Admin`,
  `logs:Read`, `*:*` "FullAccess"). NPC avatars walk to vault doors (Storage Vault, Database
  Vault, Log Archive). A door opens only if their effective permissions allow the action.
- **Phase A:** Every NPC must complete their job. Unmet tasks appear as NPCs stuck at doors.
- **Phase B, the breach:** The Intern's credentials are "stolen". A red attacker avatar tries every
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
  Challenges (level select with stars and locks), Settings, Credits.
- **HUD:** interaction prompt ("[E] Open Firewall Console"), objectives panel (Challenge Mode),
  timer and metrics (uptime %, blocked %), discovery counter (Free Roam), subtle crosshair, and
  toast notifications.
- **Panels:** Info Terminal, Firewall Console, IAM Console, Results screen, Pause, Settings
  (volume, mouse sensitivity, invert Y, graphics quality Low/Medium/High), Glossary.
- **Style:** dark glassmorphism panels, monospace accents, and the zone accent color for highlights.

## 11. Scope tiers

Used to decide what gets cut if time runs short.

| Tier | Features |
|---|---|
| **Must** | Engine and loop, third-person character, WASD and mouse camera, collision, low-poly campus with lighting and shadows, interactables and info terminals, animated network traffic, firewall simulation, IAM simulation, Free Roam, Challenge Levels 1–3, main menu, HUD, pause, basic SFX and ambience |
| **Should** | Jump, sprint, camera collision, bloom, positional audio, settings persistence, glossary, graphics quality presets, Level 1 server-failure twist, loading screen |
| **Could** | Day/night cycle, quiz questions in terminals, NPC crowd ambience, gamepad support, mobile touch controls, rigged GLTF character (CC0) |
| **Won't (this project)** | Multiplayer, backend or accounts, procedural worlds, real network/cloud API calls, VR |
