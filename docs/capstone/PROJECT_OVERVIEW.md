# FOUYE — Project Overview

**CS460 Computer Graphics capstone.** A browser-based, third-person 3D educational game about cloud computing and
cybersecurity. Solo project, built with AI-assisted programming (Claude Code).
**Live:** <https://the1keyy.github.io/fouye/> · **Source:** <https://github.com/The1keyy/fouye>

## 1. Summary

FOUYE turns a small cloud application into a campus you can walk through. Servers are machines you can walk up
to, requests are light pulses running along cables, the firewall is an energy gate, and access permissions are
vault doors. The player changes how the system behaves (restores a request path, writes firewall rules, assigns
permissions) and watches the result happen in 3D.

It is written in vanilla JavaScript on Three.js (WebGL 2), with Vite as the only other tool. Everything on
screen and every sound is generated in code. There are no third-party models, textures, images or audio files.

## 2. Problem and goals

Load balancing, firewall rule order and least privilege are usually taught with diagrams and text. A beginner
cannot see what a rule actually does. FOUYE's goal is to make each idea a place you can walk into and change.

Design pillars (from [GAME_DESIGN §1](../../GAME_DESIGN.md#1-vision)):

1. **Visible systems.** Every concept moves: traffic flows, blocked packets shatter, denied users hit a locked door.
2. **Learn by doing.** The player changes rules and permissions and immediately sees the effect.
3. **Safe to fail.** A mistake has a visible, explained consequence, and retrying is easy.
4. **Polished but small.** A few finished areas rather than many rough ones.

**Audience:** first- and second-year IT/CS students and curious beginners with no cloud or security background.
It needs a desktop browser with WebGL 2 and a keyboard.

## 3. What was built

| Area | Delivered |
|---|---|
| **World** | A low-poly "Cloud Campus" inspired by the UMass Boston waterfront: Central Hub, Compute, Security and Identity zones, Harborwalk. Wayfinding signs, minimap, full campus map with routes |
| **Player and companion** | A procedurally modelled cloud engineer and the dog Byte, with IK walk cycles, planted feet and a security pendant that reacts to the network's state |
| **Simulations** | Live request traffic (load balancer → servers → database), a firewall rule engine (ordered rules, first match wins, default deny), and identity and access management (users, roles, policies, explicit deny) |
| **Free Roam** | Explore, read 16 info terminals, inspect machines, use the network view and the Security Console freely |
| **Missions** | 1 · Bring It Online (availability and a server failure), 2 · Hold the Line (three attack waves), 3 · Least Privilege (a stolen-badge drill). Stars, explained feedback and retry |
| **Learning support** | Tutorial (16 steps), first-steps checklist, glossary of 35 terms, 9 learning objectives checked by the missions ([GAME_DESIGN §2](../../GAME_DESIGN.md#2-learning-objectives)) |
| **Interface** | Keyboard-first controls (arrow keys move, **no WASD**), HTML/CSS panels that are fully keyboard-navigable, settings (quality presets, audio, reduced camera motion, text size, high contrast, colour-vision-safe status colours), saved progress |
| **Audio** | Synthesized with the Web Audio API: spatial machine hums, footsteps in sync with the walk cycle, music, mission cues |

**Scope tiers** ([GAME_DESIGN §11](../../GAME_DESIGN.md#11-scope-tiers)): every **Must** and **Should** item was
built. From **Could**, the companion reactions (barks and celebrations) and the team members who walk to the Identity vault doors were built.
Not built: day/night cycle, terminal quizzes, gamepad, touch controls, a rigged GLTF character, naming the dog,
alternate outfits.

## 4. Computer graphics content

The full concept map, with the source file for each technique, is in [GRAPHICS_CONCEPTS](GRAPHICS_CONCEPTS.md). In
short:

- **Pipeline and cameras:** WebGL 2 renderer, sRGB output with ACES tone mapping, a damped spherical-orbit
  third-person camera, an overview camera and an orthographic map projection.
- **Modelling:** procedural low-poly meshes (surfaces of revolution, extrusion, flat shading), with static
  batching per material.
- **Animation:** hierarchical transforms, two-bone inverse kinematics, gait cycles as phase-offset oscillators,
  frame-rate-independent damping.
- **Lighting:** one shadow-casting directional light with a texel-snapped shadow camera, PCF soft shadows, an
  environment map and emissive surfaces.
- **Shaders:** custom GLSL for the sky, water and firewall energy field, plus bloom post-processing.
- **Spatial queries:** circle-vs-AABB collision with wall sliding, and ray casting that keeps the camera out of walls.
- **Performance:** instancing (400 packets in one draw call), Catmull-Rom splines with constant-speed traversal,
  texture atlases, quality presets.

## 5. Results

All numbers are from scripted measurements on the release build. The details and raw files are in
[PROGRESS.md](../../PROGRESS.md) (Phases 11G and 13).
**Machine:** Apple M2 (8 GB), macOS 26.6.2, Chrome 158 headless, 1280×720 at pixel ratio 2.

| Measure | Result | Budget / note |
|---|---|---|
| Frame rate, 7 locations × Low/Medium/High | **60 FPS, frame p99 16.8 ms in all 21 runs** | ~60 FPS. Measured on AC power (11G.10) and again on battery with Low Power Mode off (13.1) |
| Draw calls (including shadow and bloom passes) | **92–136** | ≤ 150 |
| Triangles per frame | 80.6–91.6 k | — |
| Game-loop CPU time (p95) | 1.4–3.2 ms | — |
| Static batching | 525 scenery parts → 8 meshes | — |
| Main menu ready after navigation | 610–615 ms (11G baseline: 664 ms) | — |
| Transfer on first load | about 300 kB (gzip): game 143 kB + three.js 147 kB + CSS | three.js is in its own chunk, so it stays cached across game updates |
| 5 menu ⇄ play cycles | Geometries, textures, programs, DOM nodes and listeners constant | No growth |
| 10-minute soak (19 rounds of play) | Every count constant after the warm-up; heap 20.6–21.5 MB | No growth |
| Unit tests (`node --test`) | **413/413** | Simulation logic, camera, collision, audio rules |
| Scripted browser suites (release build) | All passing, 0 console warnings | 12 suites, Phases 10–13 |
| Cross-browser smoke test | Chrome 158, Edge 158, Firefox 128: **16/16 each**. Safari: **not tested** | [CROSS_BROWSER_REPORT](../CROSS_BROWSER_REPORT.md) |
| Without WebGL | Readable error message, 4/4 | — |
| Deployed site (GitHub Pages) | 13/13 black-box checks, 0 console warnings | `tests/browser/t13deployed.mjs` |
| UI/UX audit (Phase 11) | 30 findings. All 7 of severity 3 and all 17 of severity 2 fixed | [UI_UX_EVALUATION_REPORT](../UI_UX_EVALUATION_REPORT.md) |
| Camera hidden behind the vault plate | 17/252 views → 0/252 after a second collision ray | Phase 11G, G18 |

Headless frame rates are capped at 60 by the display timing. They show that 60 FPS holds, not how much headroom
there is. GPU time per pass was not measured.

## 6. Limitations

- **No human testing yet.** All usability and accessibility evidence comes from scripted checks and a heuristic
  review. No classmates or other people have played it. The fresh-player playtest (13.8) and a listening test of
  the audio mix (K82) are still to do. No WCAG conformance is claimed.
- **One machine.** Only an Apple M2 Mac was used. Safari, Windows, Linux and other GPUs were not tested.
- **Desktop and keyboard only.** There are no touch controls.
- **Content scope.** Three missions and one campus. The simulations are simplified teaching models, not real cloud
  APIs.
- **University name.** The campus is an original interpretation inspired by UMass Boston, with a disclaimer. It is
  not affiliated with or endorsed by the university (K75).

Every open issue is listed under "Known issues" in [PROGRESS.md](../../PROGRESS.md).

## 7. How it was built

Development went from inspection and planning (Phase 0) to release (Phase 13), with Phase 11 split into 11A–11G. Each phase ended with
acceptance criteria, tests and an approval. [TASKS.md](../../TASKS.md) holds the plan and
[PROGRESS.md](../../PROGRESS.md) the record: what changed, how it was tested and what is still open.

Rules that held throughout:
- `three` is the only runtime dependency and `vite` the only development dependency.
- Simulation logic is pure JavaScript, so it can be unit-tested in Node.
- Systems talk through an event bus.
- Every GPU resource is disposed.
- Every graphics technique is explained with a `// CG CONCEPT:` comment at the point of use.

## 8. Where to look

| Document | Contents |
|---|---|
| [GRAPHICS_CONCEPTS](GRAPHICS_CONCEPTS.md) | Every CG technique and where it is implemented |
| [SYSTEM_ARCHITECTURE](SYSTEM_ARCHITECTURE.md) | Modules, frame order, events, data flow, testing |
| [PRESENTATION_OUTLINE](PRESENTATION_OUTLINE.md) | 10-slide outline with likely questions |
| [DEMO_VIDEO_SCRIPT](DEMO_VIDEO_SCRIPT.md) | About 4 minutes, shot by shot |
| [SUBMISSION_CHECKLIST](SUBMISSION_CHECKLIST.md) | What is ready to submit and what is still open |
| [GAME_DESIGN](../../GAME_DESIGN.md) · [ARCHITECTURE](../../ARCHITECTURE.md) | Full design and technical reference |
