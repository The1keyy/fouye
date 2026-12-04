# FOUYE — Computer Graphics Concept Map

Each row names a computer graphics concept, shows where you can see it in the game, and gives the file that
implements it. Every file listed has a `// CG CONCEPT:` comment at the point of use (66 in total), so the code
can be opened next to this page. The full per-phase table is in [ARCHITECTURE.md §8](../../ARCHITECTURE.md#8-computer-graphics-concept-map).

Paths are relative to `src/`.

## 1. Rendering pipeline and cameras

| Concept | Where you see it | Implemented in |
|---|---|---|
| Scene graph, model / view / projection matrices, perspective projection | Everything on screen | `Game.js`, `core/Renderer.js` |
| Render loop with delta time and frame-rate independence (`dt` clamped to 0.1 s) | Movement looks the same at 30 and 144 Hz | `core/Loop.js` (proved in `tests/Loop.test.js`) |
| Drawing buffer vs CSS size, device pixel ratio cap | Sharp image on Retina screens without overdraw | `core/Renderer.js` |
| sRGB output, ACES filmic tone mapping, exposure | Neon colours that do not clip | `core/Renderer.js` |
| Spherical coordinates and `lookAt` for a third-person orbit camera | Q / R rotate, Z / X zoom, T / G tilt | `player/ThirdPersonCamera.js` |
| Exponential damping, quaternion slerp, smoothstep (frame-rate independent smoothing) | Camera and character turning | `utils/math.js`, `player/PlayerController.js` |
| Camera transitions between goals; attract-mode orbit | V overview; the main-menu camera | `player/CameraModes.js`, `modes/MenuMode.js` |
| Coordinate spaces: input rotated from camera space to world space | Arrow keys move relative to the view | `player/PlayerController.js` |

## 2. Modelling and geometry

| Concept | Where you see it | Implemented in |
|---|---|---|
| Procedural modelling: surfaces of revolution from radius functions | The player and Byte | `utils/lowpoly.js` (`sculpt`), `player/CharacterModel.js`, `companion/DogModel.js` |
| 2D shapes extruded and bevelled (with holes) | The cloud-shield-keyhole pendant | `player/SecurityPendant.js` |
| Geometry built by transforming primitives; pixel-font meshes | The Beacon monument and the UMASS BOSTON letters | `world/props/beaconMonument.js`, `world/props/pixelLetters.js` |
| Parametric curves (Catmull-Rom splines) swept into tubes | Network cables | `world/World.js`, `world/network/campusNetwork.js` |
| Flat vs smooth shading and normals | Low-poly world, smooth characters | `world/materials.js`, `utils/lowpoly.js` |

## 3. Transformations and animation

| Concept | Where you see it | Implemented in |
|---|---|---|
| Hierarchical transforms and forward kinematics (bone hierarchy) | The character's limbs | `player/CharacterModel.js` |
| Analytic two-bone inverse kinematics (law of cosines), planted feet | Feet do not slide when walking or sprinting | `player/CharacterAnimator.js` (`solveLeg`) |
| Layered animation blending; secondary motion with damped springs | Twists and pendant swing | `player/CharacterAnimator.js` |
| Quadruped gait as phase-offset oscillators | Byte trots and gallops | `companion/DogAnimator.js` |
| Steering behaviours (arrive, separation) | Byte follows without crowding | `companion/DogController.js` |
| Projectile motion with exact constant-acceleration integration | Jumping | `player/PlayerController.js` |
| Per-instance hierarchical transforms | Team avatars walking to vault doors | `visuals/NpcCrowd.js` |
| Arc-length parameterisation (constant speed on a curve) | Packets travel at an even speed | `visuals/PacketRenderer.js` |
| Procedural animation with easing and damped oscillation | Vault doors, Byte's celebration | `visuals/VaultDoorFX.js`, `companion/DogAnimator.js` |

## 4. Lighting, shading and materials

| Concept | Where you see it | Implemented in |
|---|---|---|
| Hemisphere, directional and point lights; PBR `MeshStandardMaterial` | The whole campus | `world/Lighting.js` |
| Shadow mapping with PCF filtering, bias and normal bias | Soft shadows under characters and props | `core/Renderer.js`, `world/Lighting.js` |
| Shadow camera that follows the player, snapped to the texel grid | Shadows do not shimmer while moving | `world/Lighting.js` (`snapToTexelGrid`, unit tested) |
| Image-based lighting (PMREM environment map) | Reflective gold chain and pendant | `world/reflectionMap.js` |
| Emissive materials as state indicators | The pendant shows the security state | `player/SecurityPendant.js`, `interaction/Highlighter.js` |
| Exponential fog matched to the horizon | Depth in the distance | `world/Environment.js` |
| Mipmaps and anisotropic filtering | Floor grid without moiré | `world/Environment.js` |

## 5. Shaders and post-processing

| Concept | Where you see it | Implemented in |
|---|---|---|
| Custom GLSL: sky gradient with procedural stars, GPU-animated particles | The night sky and data dust | `world/Environment.js` |
| Procedural water (wave field and glints in a fragment shader) | Harborwalk | `world/props/campusBuildings.js` |
| Energy-field shader driven by a uniform from game state | The firewall gate flashes when it blocks | `world/props/infrastructure.js`, `visuals/FirewallGateFX.js` |
| Render targets and bloom with a soft-knee threshold | Neon glow without flicker | `core/Renderer.js` |
| Shader warm-up (`compileAsync`) behind the loading screen | No stutter the first time an effect appears | `Game.js` |

## 6. Collision and spatial queries

| Concept | Where you see it | Implemented in |
|---|---|---|
| Bounding volumes; circle-vs-AABB with minimum translation vector; wall sliding | The player slides along walls | `physics/collide.js`, `physics/CollisionWorld.js` |
| Tunnelling and sub-stepping | No walking through walls at sprint speed | `physics/CollisionWorld.js` |
| Ray casting (slab method), two parallel rays | The camera never ends up inside a wall | `physics/collide.js`, `player/cameraPlacement.js` |
| Dot product as a facing test | Which object E and W act on | `interaction/targeting.js` |
| Graph search (Dijkstra, A*) with line-of-sight tests | Packet routing; navigation arrows | `simulation/network/NetworkGraph.js`, `navigation/pathfinding.js` |

## 7. Screen space and 2D

| Concept | Where you see it | Implemented in |
|---|---|---|
| World-to-screen projection (view-projection, NDC to pixels) | Network-view labels; overview labels | `ui/NetworkOverlay.js`, `ui/CameraHud.js` |
| Orthographic top-down transform and its inverse for picking | Minimap and the N campus map | `ui/map/mapModel.js` |
| 2D raster compositing (offscreen layer + blit) | Minimap at no extra 3D render cost | `ui/Minimap.js`, `ui/map/mapPainter.js` |
| Text rendered to a canvas texture atlas, merged quads | 48 campus signs in one draw call | `visuals/SignRenderer.js` |
| Texture atlas and UV mapping; software rasterisation with anti-aliasing | Tattoos and bandana | `player/tattooAtlas.js` |

## 8. Performance

| Concept | Where you see it | Implemented in |
|---|---|---|
| Static batching (merge per material) | 525 scenery parts drawn as 8 meshes | `world/StaticBatch.js` |
| GPU instancing and per-instance colour | 400 pooled packets in 1 draw call; 32 racks + 96 light strips in 2 | `visuals/PacketRenderer.js`, `world/props/WorldKit.js` |
| CPU particle system (pooled, instanced, additive) | Denied packets shatter at the gate | `visuals/FirewallGateFX.js` |
| Scalable quality presets (pixel ratio, shadow resolution, bloom, particles) | Settings → Quality | `core/Settings.js`, `modes/GameFlow.js` |

Measured on the release build: 60 FPS at all 7 measured locations in the Low, Medium and High presets, with
92–136 draw calls and 81–91 thousand triangles (Apple M2, Chrome, 1280×720 at 2× pixel ratio, battery power).
See [PROJECT_OVERVIEW §5](PROJECT_OVERVIEW.md#5-results).

## 9. Spatial audio (related)

| Concept | Where you hear it | Implemented in |
|---|---|---|
| Listener transform from the camera; equal-power panning; linear distance attenuation | District ambience, packet ticks, doors, Byte | `audio/synth.js`, `audio/AudioManager.js` |
| Animation-synchronised events (gait phase crossing 0 and 0.5) | Footsteps and paw steps | `audio/movementSounds.js` |
| Envelopes and parameter ramps to avoid clicks | Every synthesised sound | `audio/voices.js`, `audio/AudioManager.js` |
