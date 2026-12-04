# FOUYE v1.0.0

The first complete release of FOUYE: a browser-based, third-person 3D game that teaches cloud computing and
cybersecurity by letting you walk inside a working cloud application. CS460 Computer Graphics capstone.

**Play:** https://the1keyy.github.io/fouye/ (desktop browser with WebGL 2 and a keyboard)

## What is in this release

- **A Cloud Campus to explore.** It is inspired by the UMass Boston waterfront and has five districts. There are
  16 info terminals, wayfinding signs, a minimap and a full campus map with routes.
- **Three missions:**
  - **Bring It Online:** load balancing and redundancy, then a server failure.
  - **Hold the Line:** ordered firewall rules against three attack waves.
  - **Least Privilege:** identity and access, then a stolen-badge drill.
  - Every mission has stars, explained feedback and retry.
- **Live simulations you can change:** request traffic you can see, a firewall rule engine (first match wins,
  default deny) and identity and access management (roles, policies, explicit deny).
- **Learning support:** a 16-step tutorial, a first-steps checklist, a glossary of 35 terms and 9 learning
  objectives that the missions check.
- **Keyboard-first controls:** the arrow keys move and the left hand acts. WASD never moves the character. The
  mouse is optional.
- **Accessibility and comfort settings:** text size, high contrast, colour-vision-safe status colours, reduced
  camera motion, a navigation-help level and separate volume controls. Every panel works from the keyboard.
- **Graphics:** procedural low-poly characters with two-bone IK, a damped orbit camera that collides with
  walls, packets on Catmull-Rom splines drawn with instancing, texel-snapped shadow mapping, bloom, and custom
  GLSL sky, water and firewall-field shaders.
- **Audio:** synthesized at runtime with the Web Audio API. It has spatial machine sounds, footsteps synced to
  the walk cycle, music and mission cues. The game has no audio files.

## Quality

- **Performance:** 60 FPS (frame p99 16.8 ms) at 7 measured locations in the Low, Medium and High presets, using
  92–136 draw calls (budget 150). Measured on an Apple M2, Chrome 158, 1280×720 at 2× pixel ratio.
- **Stability:** 10 minutes of scripted play with no growth in GPU resources, DOM nodes, listeners or heap.
- **Tests:** 413 unit tests. The scripted browser suites pass on the release build with 0 console warnings.
- **Browsers:** the cross-browser smoke test passes 16/16 in Chrome 158, Edge 158 and Firefox 128. If WebGL 2 is
  missing, the game shows a readable message.
- **Deployment:** GitHub Pages via GitHub Actions. The workflow runs the tests before each deployment. The public
  build contains no debug tools.

## Known limitations

- Safari has not been tested yet.
- Only one machine was tested: macOS on Apple silicon.
- No human playtest or listening test has been done yet. All usability and accessibility evidence comes from
  scripted checks and a heuristic review. No WCAG conformance is claimed.
- There are no touch controls. A keyboard is required.
- The campus is an original interpretation. It is not affiliated with or endorsed by UMass Boston.

The full list is under "Known issues" in [PROGRESS.md](../PROGRESS.md). The project documentation is in
[docs/capstone/](capstone/PROJECT_OVERVIEW.md).

## Credits

Designed and built by the student developer, with AI-assisted programming (Claude Code by Anthropic). Built with
Three.js r187 (MIT) and Vite (MIT). The release contains no third-party models, textures, images or audio files.
