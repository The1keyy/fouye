# FOUYE — Demo Video Script

**Length:** about 4 minutes. **Recording:** the release build in Chrome, full screen at 1920×1080, Medium or High
quality, sound on, no `?debug`. Record the Free Roam part in a private window (a fresh profile, so the tutorial runs as a new player would see
it), and the Mission 3 segment in a profile where Missions 1 and 2 are completed (missions unlock in order).

Narration is written to be read at a calm pace (about 140 words per minute). Key presses in **bold** should be
visible: turn on the on-screen key strip (it is on by default in the bottom-right corner).

| Time | On screen | Narration |
|---|---|---|
| 0:00–0:15 | Main menu: the attract camera circles the Beacon. | "This is FOUYE, a 3D game that teaches cloud computing and cybersecurity by letting you walk inside a working cloud application. It runs in the browser, and everything you see and hear is generated in code." |
| 0:15–0:35 | **Enter** → Free Roam. Walk with the **arrow keys** towards the hub signs; Byte follows. **Q / R** to turn the camera. | "You play a cloud engineer, with your dog Byte. The arrow keys move you and the left hand controls the camera and actions, so there is no WASD. The feet are placed with inverse kinematics, so they don't slide." |
| 0:35–0:55 | **N** opens the campus map; choose Web Servers; close; follow the floor arrows. | "The campus map plans a route with A* search, and the arrows on the floor lead you there." |
| 0:55–1:25 | At a web server: **W** inspect (camera frames it), **D** live info, **A** network view. | "Every machine can be inspected. The network view shows the traffic: each light is a group of requests moving along a spline at constant speed, all drawn in a single instanced draw call." |
| 1:25–1:45 | **E** switches the server off; packets reroute; **E** again. | "Switch a server off and the load balancer sends its traffic to the others. That's redundancy, shown instead of explained." |
| 1:45–2:15 | Walk to the Security Zone. **S** opens the console; show the wide-open rule; **F** sends a wave; attacks get through. | "The firewall is an energy gate. Right now one rule allows everything, so the port scans reach the app. The console explains every decision." |
| 2:15–2:40 | Click **Recommended** (or edit the rules), **F** again: attacks shatter against the gate, the pendant glows. | "Rules are checked from top to bottom and the first match wins; anything else is denied. Now the visitors get in and the attacks shatter, a small particle system on the GPU." |
| 2:40–3:15 | Main menu → Challenges → Mission 1 briefing → mission running; the web server failure toast; the score climbs. | "Challenge Mode has three missions. In the first you restore the site, and then a server fails while you keep it running. Stars reward a reliable and secure solution, not speed." |
| 3:15–3:40 | Mission 3: the vault doors; the work shift (**F**); the stolen-badge drill. | "The third mission is about identity and access. Every team member walks to the vault doors their job needs. Then a stolen badge tests what an attacker could reach: the blast radius." |
| 3:40–3:55 | **V** overview camera over the campus; back to the player. | "The campus runs at 60 frames per second with fewer than 140 draw calls, thanks to static batching, instancing and a shadow camera that follows the player." |
| 3:55–4:05 | Main menu, Credits panel. | "FOUYE was built with Three.js as a computer graphics capstone. Thanks for watching." |

## Checklist before recording

- [ ] Release build (`npm run build && npm run preview`), or the deployed site.
- [ ] Browser zoom 100 %, notifications off, the mouse pointer hidden or still.
- [ ] Sound levels: Esc → Settings → Audio; check the master volume; check for clipping in a test recording.
- [ ] Do not claim results that are not in the video or the documentation (frame rates are from the project's
      own measurements on an Apple M2 laptop).
