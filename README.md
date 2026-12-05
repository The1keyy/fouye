<div align="center">

# FOUYE

### Walk inside the cloud. See the traffic. Configure the defenses.

A 3D browser game that teaches cloud computing and cybersecurity by letting you explore a working cloud application.

[![Play now](https://img.shields.io/badge/Play_now-in_your_browser-2ea44f?style=for-the-badge)](https://the1keyy.github.io/fouye/)

![Three.js](https://img.shields.io/badge/Three.js-r187-000000?style=flat-square&logo=threedotjs&logoColor=white) ![JavaScript](https://img.shields.io/badge/JavaScript-ES_modules-F7DF1E?style=flat-square&logo=javascript&logoColor=black) ![WebGL 2](https://img.shields.io/badge/WebGL-2-990000?style=flat-square&logo=webgl&logoColor=white) ![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white) ![Web Audio API](https://img.shields.io/badge/Web_Audio-API-555555?style=flat-square) ![Tests](https://img.shields.io/badge/tests-413_passing-2ea44f?style=flat-square) [![License: MIT](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](LICENSE)

</div>

<br>

![The Central Hub: the player and the dog Byte in front of the Beacon monument and the CLOUD CAMPUS letters](docs/screenshots/readme/hero-hub.jpg)

## About

Servers are machines you walk up to, requests are light pulses along cables, the firewall is an energy gate, and
permissions are vault doors. Change the system and watch the result in 3D. It is a **CS460 Computer Graphics
capstone**, and every model, texture and sound is generated in code.

## Why I built this

I wanted to really learn **Three.js** by building something real, not by spinning a cube. I've also been learning
**cybersecurity** on the side, so I combined the two. If I'm going to study firewalls and access control anyway,
why not build a world where you can walk right up to one?

It turns out that "first matching rule wins" makes a lot more sense once you write one bad rule and watch a port
scan stroll straight through your gate. So FOUYE merges my two side quests into one main quest:

- **Graphics:** shaders, shadows, inverse kinematics, instancing and camera collision, built on top of Three.js
- **Security:** load balancing, firewall rules, least privilege, and a stolen badge or two
- **Personality:** a tattooed streetwear cloud engineer with a gold chain, and **Byte**, a very good dog who
  follows you everywhere and has no idea what a subnet is

## Missions

| | Mission | You learn |
|:-:|---|---|
| **1** | **Bring It Online** | Load balancing, redundancy, keeping a site up when a server fails |
| **2** | **Hold the Line** | Firewall rules, first match wins, default deny |
| **3** | **Least Privilege** | Identity and access, least privilege, limiting the damage of a stolen login |

Between missions, **Free Roam** lets you explore the campus, read 16 info terminals and build a glossary of 35 terms.

## Screenshots

<table>
  <tr>
    <td width="50%" align="center"><img src="docs/screenshots/readme/network-view.jpg" alt="Network view with colour-coded packets"><br><sub><b>Network view</b>: live traffic, colour-coded</sub></td>
    <td width="50%" align="center"><img src="docs/screenshots/readme/firewall-console.jpg" alt="Security Console during a test wave"><br><sub><b>Security Console</b>: write rules, watch decisions</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/phase-10/05-level1-twist.jpg" alt="Mission 1 while a web server has failed"><br><sub><b>Mission 1</b>: keep the site up during a failure</sub></td>
    <td align="center"><img src="docs/screenshots/readme/campus-map.jpg" alt="Full campus map with a route"><br><sub><b>Campus map</b>: pick a place, follow the route</sub></td>
  </tr>
</table>

## Controls

Arrow keys move, the left hand acts. **No WASD.** The mouse is optional.

| Move | Act | Interface |
|---|---|---|
| `↑` `↓` `←` `→` walk | `E` interact | `N` campus map |
| `Shift` sprint | `W` inspect | `Esc` pause / close |
| `Space` jump | `A` network view | `M` mute |
| `Q` `R` rotate camera | `S` security console | `Tab` objectives |
| `Z` `X` zoom | `F` send a test request | `C` reset camera |

## Tech stack

| Layer | Technology |
|---|---|
| Rendering | **Three.js r187** on **WebGL 2**, custom **GLSL** shaders, bloom post-processing |
| Code | Vanilla **JavaScript** (ES modules), **HTML** and **CSS**, no frameworks |
| Audio | **Web Audio API**, synthesized at runtime with no audio files |
| Build | **Vite** |
| Tests | Node's built-in test runner, scripted browser checks |
| Hosting | **GitHub Pages**, deployed by GitHub Actions |

**Graphics highlights:** two-bone inverse kinematics, shadow mapping, Catmull-Rom splines, GPU instancing,
camera collision with ray casting, static batching. The whole campus draws in 92–136 draw calls at 60 FPS.
→ [Full concept map](docs/capstone/GRAPHICS_CONCEPTS.md)

## Run locally

Requires **Node.js 20.19+**.

```bash
git clone https://github.com/The1keyy/fouye.git
cd fouye
npm install
npm run dev      # http://localhost:5173
```

`npm test` runs the unit tests. `npm run build` creates the production build in `dist/`.

## Documentation

- [Project overview](docs/capstone/PROJECT_OVERVIEW.md): goals, scope and measured results
- [Graphics concepts](docs/capstone/GRAPHICS_CONCEPTS.md): each technique and where it lives in the code
- [System architecture](docs/capstone/SYSTEM_ARCHITECTURE.md): modules, game loop and events
- [Cross-browser report](docs/CROSS_BROWSER_REPORT.md): tested in Chrome, Edge and Firefox
- [Progress log](PROGRESS.md): every phase, test result and known issue

## Credits

Designed and built by the student developer, with AI-assisted programming (Claude Code by Anthropic).
Built with [Three.js](https://threejs.org) (MIT) and [Vite](https://vite.dev) (MIT).

## License

[MIT](LICENSE). You are free to use, change and share the code.

<sub>The campus is fictional. A desktop browser with WebGL 2 and a keyboard is required.</sub>
