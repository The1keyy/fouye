# FOUYE

**Walk inside a working cloud application, see its network traffic, and configure its defenses, in 3D in your browser.**

[**▶ Play in your browser**](https://the1keyy.github.io/fouye/) · [Documentation](#documentation) · [Run locally](#run-locally)

![Three.js r187](https://img.shields.io/badge/three.js-r187-informational) ![WebGL 2](https://img.shields.io/badge/WebGL-2-informational) ![Tests](https://img.shields.io/badge/unit%20tests-413%20passing-success)

![The Central Hub: the player and the dog Byte in front of the Beacon monument and the UMass Boston letters, with wayfinding signs and glowing network cables](docs/screenshots/readme/hero-hub.jpg)

FOUYE is a third-person educational game for beginners in cloud computing and cybersecurity. Servers are machines
you can walk up to, requests are light pulses running along cables, the firewall is an energy gate, and access
permissions are vault doors. You change how the system behaves and watch the result happen.

It is a CS460 Computer Graphics capstone, written in vanilla JavaScript on Three.js with no other runtime library.
Everything you see and hear is generated in code: there are no third-party models, textures, images or audio files.

## What you do

| Mission | You learn | You do |
|---|---|---|
| **1 · Bring It Online** | Load balancing, redundancy, private databases | Restore the request path, then keep the site up while a server fails |
| **2 · Hold the Line** | Firewall rules, first match wins, default deny | Write ordered rules that let visitors in and keep three attack waves out |
| **3 · Least Privilege** | Identity and access, least privilege, blast radius | Give each team member exactly the access their job needs, then contain a stolen badge |

Between missions, **Free Roam** lets you explore the campus, read the info terminals and experiment freely.
Each info terminal you read adds its terms to a glossary of 35 (Esc → Glossary).

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/readme/network-view.jpg" alt="Network view: colour-coded packets with a legend, next to a web server"></td>
    <td width="50%"><img src="docs/screenshots/readme/firewall-console.jpg" alt="Security Console: ordered firewall rules and live decisions during a test wave"></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/phase-10/05-level1-twist.jpg" alt="Mission 1: a web server has failed while the player keeps the site up"></td>
    <td><img src="docs/screenshots/readme/campus-map.jpg" alt="Full campus map with districts and a route"></td>
  </tr>
</table>

## Controls

Keyboard first, one hand each side. **WASD does not move the character.** The mouse is optional.

| Right hand | | Left hand | |
|---|---|---|---|
| `↑` `↓` `←` `→` | Move | `E` | Interact |
| `Shift` | Sprint | `W` | Inspect |
| `Space` | Jump | `D` | Live info |
| `N` | Campus map | `A` | Network view |
| `Esc` | Pause / close | `S` | Security console |
| `M` | Mute | `F` | Send a test request or wave |

<details>
<summary>Camera keys</summary>

`Q` / `R` rotate · `Z` / `X` zoom · `T` / `G` tilt · `V` overview · `C` reset. Hold `Tab` in a mission for the objectives and a hint. The full guide is in the game (Main menu → Controls).
</details>

## Computer graphics highlights

- Procedural low-poly characters with **two-bone inverse kinematics** and planted feet
- A custom collision system: **circle-vs-AABB** with wall sliding, and **ray casting** that keeps the camera out of walls
- Packets moving at constant speed along **Catmull-Rom splines**, drawn with **GPU instancing**
- **Shadow mapping** with a texel-snapped shadow camera, **bloom** post-processing, custom GLSL sky, water and energy-field shaders
- Static batching and instancing: 92–136 draw calls for the whole campus, 60 FPS on an Apple M2 laptop
- **Spatial audio** synthesized with the Web Audio API, with footsteps synchronised to the walk cycle

The full concept map, with the file for each technique, is in [GRAPHICS_CONCEPTS](docs/capstone/GRAPHICS_CONCEPTS.md).

## Run locally

Requires Node.js 20.19 or later.

```bash
git clone https://github.com/The1keyy/fouye.git
cd fouye
npm install
npm run dev      # http://localhost:5173  (add ?debug for the FPS and tuning panels)
npm test         # unit tests
npm run build    # production build in dist/
```

The live site is built, tested and deployed to GitHub Pages by [a GitHub Actions workflow](.github/workflows/deploy.yml)
on every push to `main`. The public build leaves out the debug tools.

## Documentation

| | |
|---|---|
| [Project overview](docs/capstone/PROJECT_OVERVIEW.md) | Goals, audience, scope and results |
| [Graphics concepts](docs/capstone/GRAPHICS_CONCEPTS.md) | Every CG technique and where it is implemented |
| [System architecture](docs/capstone/SYSTEM_ARCHITECTURE.md) | Modules, game loop, events and data flow |
| [Game design](GAME_DESIGN.md) · [Architecture reference](ARCHITECTURE.md) | Full design and technical notes |
| [Audio](docs/AUDIO.md) · [UI/UX evaluation](docs/UI_UX_EVALUATION_REPORT.md) | Sound design; usability work and its evidence |
| [Progress log](PROGRESS.md) | Every phase, test result and known issue |

<details>
<summary>Browser support and known limitations</summary>

Desktop browser with WebGL 2 and a keyboard. Chrome, Edge and Firefox pass the scripted checks; Safari is not yet
tested ([cross-browser report](docs/CROSS_BROWSER_REPORT.md)). Touch devices are not supported.
Open issues are tracked under "Known issues" in [PROGRESS.md](PROGRESS.md).
</details>

## Credits

Designed and built by the student developer, with AI-assisted programming (Claude Code by Anthropic).
Built with [Three.js](https://threejs.org) (MIT) and [Vite](https://vite.dev) (MIT). The campus is an original
interpretation inspired by the UMass Boston waterfront; it is not affiliated with or endorsed by UMass Boston.
