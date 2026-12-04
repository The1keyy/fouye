# FOUYE — Presentation Outline

**Format:** about 12 minutes plus questions: 10 slides, one of them a 4-minute live demo. Every number on the slides comes
from the project's own measurements (see [PROJECT_OVERVIEW §5](PROJECT_OVERVIEW.md#5-results)). If the time slot
is shorter, drop slides 6 and 8 first.

| # | Slide | Time | Content | Visual |
|---|---|---|---|---|
| 1 | **FOUYE** | 0:30 | Title, one sentence: "Walk inside the cloud. See the traffic. Configure the defenses." Name, course, date. | `docs/screenshots/readme/hero-hub.jpg` |
| 2 | **The problem** | 1:00 | Cloud and security ideas (load balancing, firewalls, least privilege) are abstract and usually taught with diagrams. Beginners cannot see what a rule does. Goal: make each idea a place you can walk into and change. | One firewall diagram vs the gate screenshot |
| 3 | **What the player does** | 1:00 | Free Roam campus (Central Hub, Compute, Security and Identity zones, Harborwalk); 3 missions (Bring It Online, Hold the Line, Least Privilege); 9 learning objectives; feedback explains every decision. | The three mission screenshots from `docs/screenshots/phase-10/` |
| 4 | **Live demo** | 4:00 | Follow [DEMO_VIDEO_SCRIPT](DEMO_VIDEO_SCRIPT.md) from 0:15 to 3:40. Backup: play the recorded video if the live build fails. | — |
| 5 | **Architecture** | 1:00 | Layers; `ctx` instead of globals; EventBus; pure simulation logic tested in Node; one frame in order. | The diagram in [SYSTEM_ARCHITECTURE §3](SYSTEM_ARCHITECTURE.md#3-composition) |
| 6 | **Characters and animation** | 1:00 | Procedural modelling (surfaces of revolution); hierarchical transforms; two-bone IK with planted feet; Byte's gait as phase-offset oscillators; footsteps synced to the gait phase. | Walk-cycle screenshot, `CharacterAnimator.js` `solveLeg` excerpt |
| 7 | **Showing the systems** | 1:00 | Packets on Catmull-Rom splines at constant speed (arc length); GPU instancing (400 packets, 1 draw call); shader-driven firewall field and particle shatter; world-to-screen labels. | Network view and firewall screenshots |
| 8 | **Camera and collision** | 0:45 | Spherical orbit camera with damping; circle-vs-AABB with wall sliding and sub-stepping; ray casting so the camera stays out of walls (the vault-plate fix: 17/252 hidden views → 0/252). | Before/after from `docs/screenshots/phase-11g/` |
| 9 | **Performance and quality** | 1:00 | 60 FPS at 7 locations × 3 presets; 92–136 draw calls (budget 150); static batching 525 parts → 8 meshes; 10-minute soak without growth; 413 unit tests and scripted browser suites. | Table from PROJECT_OVERVIEW §5 |
| 10 | **Limits and next steps** | 0:45 | What was not tested (human usability study, browsers not available), known issues, ideas: more missions, touch controls, localisation. | — |

## Likely questions (prepare an answer)

- **Why no physics engine?** The collision needs are simple (a circle against boxes). Writing it by hand keeps it
  small and explainable, and it is unit tested, including tunnelling at a 0.1 s frame.
- **How do you know it teaches?** Each mission can only be completed by doing what the learning objective asks
  (GAME_DESIGN §2). A study with real learners has not been run yet; the protocol is ready
  (`docs/USABILITY_TEST_PROTOCOL.md`).
- **Why WebGL and not WebGPU?** Broad browser support and Three.js's mature WebGL path; the game is well inside its
  budget.
- **What did AI assistance do?** Answer in your own words and accurately: what you decided and directed, and what
  the assistant (Claude Code) wrote or checked. The Credits and the README state that development was AI-assisted.
