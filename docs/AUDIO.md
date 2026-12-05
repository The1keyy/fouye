# FOUYE — Audio (Phase 12)

Everything the player hears is **synthesized live** in the browser with the Web Audio API: oscillators, filtered
noise from one generated buffer, envelopes and filters. There are **no audio files**, no samples, no recordings and
no existing music. Every sound has a **visual twin**, so the game is fully playable with sound off.

Code: `src/audio/`. Architecture summary: `ARCHITECTURE.md` §5.9. Design intent: `GAME_DESIGN.md` §9.

## 1. Signal flow

```
 one-shots (voices.js) ──► sfx ─────┐
 district beds (ambience.js) ► ambience ─┼─► master ─► makeup ×3 ─► limiter ─► speakers
 pad + plucks (music.js) ──► music ─────┘
```

| Stage | What it does |
|---|---|
| Context | One `AudioContext`, created on the first real user activation (not at load, not on Shift / Esc). `?noaudio` never creates one |
| Bus gains | Slider value v → gain v² × mix (music 0.55, ambience 0.7, sfx 0.9); ramped (~80 ms) |
| Mute | Ramps `master` to 0; bus levels kept, so unmute restores the exact mix |
| Duck | Pause menu: music + ambience × 0.35. Main menu: ambience × 0.25 |
| Makeup + limiter | Recipes are written quiet (peaks ≤ 0.23); ×3 lift, then a gentle compressor (−8 dB, 6:1) as a safety net |
| Hidden tab | `suspend()`; visible again → `resume()` |
| Listener | At the character's head, facing the camera's view direction, updated 10× per second with a glide |

## 2. Sound inventory (48 recipes)

Priority: 1 = detail (may be skipped when 14 voices are busy), 2 = feedback, 3 = must be heard (steals a slot).

| Group | Recipe | Character | Priority | Positional |
|---|---|---|---|---|
| Interface | `uiMove` | very short high tick | 1 | – |
| | `uiSelect` | two quick bright notes | 2 | – |
| | `uiOpen` / `uiClose` | soft rising / falling sweep with a breath of air | 2 | – |
| | `toggle` | short upward triangle blip | 1 | – |
| | `confirm` | C–G chime | 2 | – |
| | `notify` | gentle E–A chime | 1 | – |
| | `warning` | two soft equal triangle notes | 2 | – |
| | `error` | note then a falling minor step | 3 | – |
| | `objective` | G–C chime | 2 | – |
| Navigation | `arrive` | two-note "you're here" chime | 2 | – |
| | `discover` | four-note rising arpeggio | 2 | – |
| Infrastructure | `powerOn` / `powerOff` | rising / falling triangle sweep | 2 | at the component |
| | `connect` | rising sweep + chime + click ("connection established") | 2 | at the component |
| | `serverFail` | falling noise burst + dropping tone | 3 | – (news) |
| | `interact` / `inspect` | single / double soft tick | 2 | – |
| | `requestSend` / `requestOk` / `requestFail` | upward whoosh / bright chime / falling dull tone | 2 | – |
| | `equipTick` | quiet relay click near the racks (ambience) | 1 | random rack spot |
| Security | `ruleApplied` | short click + note | 2 | – |
| | `packetAllow` | light high tick | 1 | at the gate* |
| | `packetBlock` | low filtered "zap" | 1 | at the gate* |
| | `securityWarn` | soft falling two-tone pulse | 2 | – |
| | `breach` | three-note alternating triangle alert (soft) | 3 | – |
| | `accessGranted` | bright two-note chime | 2 | at the door |
| | `accessDenied` | low square double "bonk" | 2 | at the door |
| | `doorOpen` / `doorClose` | low rumble up / rumble down + latch click | 1 | at the door |
| | `pendantSecure` / `pendantThreat` | single high bell / two-note minor-step | 1 / 2 | – |
| Challenge Mode | `missionIntro` | A–E–A triangle phrase + soft swell | 3 | – |
| | `objectiveDone` | E–G–C chime | 2 | – |
| | `waveStart` | low rising swell + note | 2 | – |
| | `missionSuccess` | five-note C-major arpeggio over a low C | 3 | – |
| | `missionFail` | descending E–C–A (soft, not a buzzer) | 3 | – |
| | `star` | bell, one per star, each a little higher | 3 | – |
| | `unlock` | G–C–E sparkle | 3 | – |
| Movement | `step` / `stepRun` | soft sneaker thump + scuff (run brighter) | 1 | – |
| | `jump` | short air whoosh | 1 | – |
| | `land` | low thud, weight from touchdown speed | 2 | – |
| Byte | `paw` | tiny clicky tap | 1 | at Byte |
| | `bark` | single synthesized bark (saw + noise formant) | 2 | at Byte |
| | `barkHappy` | two higher barks | 3 | at Byte |
| | `pant` | breathy noise puff (×4) | 1 | at Byte |

\* With a Security Console open, packet ticks are heard from anywhere at 60 % gain.

**Music** (`music.js`): Am7 → Fmaj7 → C → Em7, 9 s per chord with 2.5 s glides; 4 pad voices × 2 detuned saws through
one slowly moving low-pass filter, a sine bass, pentatonic plucks every 3–13 s depending on the mood.

**Ambience** (`ambience.js`):

| Bed | Where (x, z) | Audible within | Sound |
|---|---|---|---|
| Hub | 0, 0 | 16 m | two sines a slightly sharp fifth apart (slow beating) + soft triangle |
| Compute | −38, 0 | 24 m | 55 / 110 Hz hum (low-passed), fan hiss, relay ticks every 3–9 s |
| Security | 30, 0 | 22 m | low fifth (98 / 147 Hz) with a slow pulse and filter sweep |
| Identity | 0, −40 | 22 m | band-passed airy shimmer with a slow sweep + faint bell pair |
| Harborwalk | 44, 33 | 20 m | two noise layers rising and falling like small waves |

## 3. Event → sound mapping (`soundEvents.js`, `movementSounds.js`)

| Event | Sound | Protection |
|---|---|---|
| `panel:open` / `panel:close` | `uiOpen` / `uiClose` | one UI sound per frame (close > open > select > move) |
| `ui:navigate` / `ui:activate` | `uiMove` / `uiSelect` (`toggle` for checkboxes) | same; 50 ms group cooldown |
| `hud:toast` (not routine, not the mute toast) | success `confirm`, info `notify`, warning `warning`, danger `error` | played last in the frame, only if no other sound in the last 0.3 s |
| `settings:changed` master / sfx volume | `uiSelect` at the new level | 0.15 s |
| `settings:changed` muted → false | `toggle` | 0.15 s |
| `network:view`, `camera:mode` | `toggle` | UI cooldown |
| `nav:arrived` | `arrive` (+ maybe Byte `bark`) | 1.5 s; bark ≤ 1 / 45 s, 50 % chance |
| `terminal:discovered`, `tutorial:step`, `freeRoam:step` | `discover` / `objective` | 0.6 s |
| `interact:use` (not a power switch), `interact:inspect` | `interact`, `inspect` | UI cooldown |
| `infra:stateChanged` | → online `powerOn` / `connect`; online → offline `powerOff`; → failed `serverFail` | silent when `quiet` (mission setup); 0.25 s |
| `traffic:probe` / `traffic:answered` / `traffic:blocked` | `requestSend` / `requestOk` / `requestFail` | 0.2 s |
| `firewall:rulesChanged { byPlayer }` | `ruleApplied` | only the player's edits; 0.15 s |
| `firewall:verdict` | `packetAllow` / `packetBlock` | ≤ 1 per kind per 0.16 s; positional at the gate |
| `firewall:breach { near }` | `breach` | only when near / console open; 1.5 s |
| `firewall:wave` | `waveStart` | – |
| `security:warning` | `securityWarn` | 3 s |
| `security:indicator` | `pendantSecure` / `pendantThreat` | 1.5 s |
| `iam:accessGranted` / `iam:accessDenied` | `accessGranted` / `accessDenied`, `doorOpen`, later `doorClose` | **latest decision wins** (0.3 s); a denial closes an open door at once |
| `challenge:started` | `missionIntro`, music → focus | – |
| `challenge:objective { completed }` | `objectiveDone` | 0.6 s |
| `challenge:finished` | `missionSuccess` / `missionFail`; Byte `barkHappy` on success | – |
| `challenge:unlocked` | remembered; `unlock` plays after the stars on the results screen | – |
| `challenge:results` (13.4) | one `star` per star as each pops in on the results screen (0.45 s after it opens, then every 0.32 s, rising; same `STAR_REVEAL` timing as the animation), then `unlock` if pending | – |
| `challenge:ended` | music → play | – |
| `state:changed` | mixer: menu / play / pause duck; music mood | – |
| gait phase crosses 0 / 0.5 (player) | `step` / `stepRun` | grounded and > 0.4 m/s; gameplay only |
| gait phase crosses 0 / 0.5 (Byte) | `paw` | moving, not sitting, not celebrating |
| `player:jumped` / `player:landed { speed }` | `jump` / `land` | landings < 2.5 m/s silent |
| Byte ran ≥ 3 s, then slows | 4 × `pant` | ≤ 1 / 20 s |

## 4. Game-state behaviour

| State / action | What you hear |
|---|---|
| Page load, main menu before any key/click | Nothing (no context exists) |
| First key (not Shift/Esc) or click | Context starts; master fades in; menu music (brighter) + ambience at 25 % |
| Free Roam | Music in the "play" mood (quieter), district beds by position, all effects |
| Tutorial | Same as Free Roam; each completed step → `objective` |
| Pause (Esc) / Settings / campus map | Music + ambience at 35 %; interface sounds at full level; the world is frozen (no steps) |
| Challenge Mode | `missionIntro`, music "focus"; mission events as above |
| Mission success / failure | Success arpeggio + stars (+ unlock) + Byte's happy bark / soft descending phrase |
| Restart / exit / return to campus | No new loops are created; music back to "play" on exit |
| Return to main menu | Music "menu", ambience 25 %; no steps |
| Tab hidden | Context suspended (silent, no audio CPU); resumes when visible |
| Reload | Volumes and mute restored from storage; silent until the next gesture |

## 5. Settings

Settings → Audio (fourth column): Master volume, Music, Ambience, Sound effects (0–100 % in 5 % steps, default
80 / 60 / 70 / 80 %), Mute all sound; footer **Reset audio** (audio settings only). **M** mutes/unmutes during
play (Free Roam and missions) with a toast; while muted, the HUD shows "Sound off · M". All values persist
(`localStorage`) and apply immediately. In menus the Settings checkbox is the way to mute (gameplay keys are off
while a panel is open, by design).

## 6. Verification

Automated checks measure **state and signals, not perception.** They do not prove that anything sounds good.

| Check | Result |
|---|---|
| Unit: `AudioManager.test.js`, `sfx.test.js`, `audioLoops.test.js`, `soundEvents.test.js`, `movementSounds.test.js` (fake Web Audio, `tests/helpers/fakeAudio.js`) | 46 audio tests; whole suite 409/409 |
| Browser: `tests/browser/t12audio.mjs` (+ `t12settings.mjs`, `t12movement.mjs`) — headless Chrome, real keys | 48/48 |
| Offline render of every recipe (`OfflineAudioContext`) | first / last audible sample ≤ 0.0003, peaks 0.016–0.225, largest sample step 0.042 |
| Analyser on the limiter in each district | background ≈ −29 dBFS RMS, peaks ≤ 0.14; exactly one bed per district |
| Performance A/B (`t12perf.mjs`, `?noaudio` vs audio on, production build, Medium) | 60 FPS and frame p95 16.7 ms both ways, same draw calls; loop CPU p95 +0.2–0.3 ms; whole-Chrome CPU +≈ 6 points of one core |

**Measurement limits.** Headless Chrome on one laptop (Apple M2, 8 GB, macOS 26.6.2, Chrome 158), on battery with Low
Power Mode off, 1280×720. FPS is display-paced (capped at 60), so it cannot show headroom. Loop CPU covers only the
main thread; the Web Audio rendering thread is counted only in the process-tree CPU, which also includes the GPU and
browser processes and varies run to run by ±2 points. Results describe this machine, not all hardware.

## 7. Manual listening protocol (not yet done)

No one has listened to these sounds yet. To evaluate them (≈ 15 minutes, headphones and laptop speakers):

1. `npm run dev`, open `http://localhost:5173/?debug`, set the system volume to a comfortable level.
2. Press **Enter** on the main menu: menu music should fade in softly, with no pop.
3. Walk with the arrow keys: steps should match the feet; Shift → faster, brighter steps; Space → whoosh + thud.
4. Visit each district (N → choose a place): Compute hum, Security pulse, Identity shimmer, Hub beacon, Harborwalk
   water; check that each fades in and out smoothly and never two loudly at once.
5. At the web servers press **E** twice (power off / on), at the gate press **S** → send a test wave: the packet
   ticks should feel like a calm pattern, blocked vs allowed easy to tell apart.
6. Identity console: run access tests; granted and denied must be distinguishable with eyes closed.
7. Play Level 1 to the end: intro, objective chimes, success + stars + unlock; fail one level on purpose.
8. Esc: music ducks; M: instant silence, M: sound back; move each slider; Reset audio.
9. Note for each: too loud / too quiet / annoying after repetition / unclear meaning / any click or pop.

Record the listener, device, date and notes in `PROGRESS.md` before claiming any result.

## 8. Licensing

All audio is generated at runtime by FOUYE's own code (`src/audio/`): original recipes, an original chord loop and a
pseudo-random noise buffer computed from a fixed seed. No third-party audio, samples, sound fonts or music are used,
so there is nothing to license or credit. Chord progressions and scales are not copyrightable material.
