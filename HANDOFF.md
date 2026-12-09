# HANDOFF — Forest-fire site: animation & performance work

> **For Claude Code:** this file is the full context of a previous chat session.
> Read it completely before doing anything. Talk to the user (Idris) in **very simple
> Azerbaijani**, step by step. He is a collaborator on his friend's repo; the friend
> built the site with Antigravity. Never push to `main` — work on this branch.

---

## 1. What the project is

- Repo: `MbarizPaayev2/Uni-Project`, branch **`perf/animation-optimization`**
  (all work below is in commit `9ec90fc`; `main` is untouched).
- Next.js 14 (app router) + React Three Fiber + three.js 0.165 + zustand + GSAP.
- One long scrolling page (`src/app/page.tsx`) with a **fixed full-screen 3D canvas**
  (`src/r3f/SceneCanvas.tsx`) behind 10 educational sections.
- Main 3D parts:
  - **Forest** — `src/r3f/environment/*` (terrain, ~32k instanced trees with 3 LODs,
    understory, props, atmosphere/shadows).
  - **Opening cinematic "The Last Ember"** (200 s) — `src/r3f/cinematic/*`.
    Family picnic → forgotten fire → wildfire → firefighters + helicopter.
    Timeline/camera: `timeline.ts`. Choreography: `CinematicDirector.tsx`.
    Effects: `CinematicEffects.tsx`. Characters: `assets/humanModels.ts`.
  - **Fire simulation** — Web Worker `src/workers/simulation.worker.ts`,
    engine `src/simulation/fireEngine.ts`, bridge hook `src/hooks/useSimulationWorker.ts`,
    GPU-side state `src/store/fireRuntimeState.ts`, visuals `src/r3f/fire/*`.
  - **4 interactive scenarios** — definitions `src/scenarios/definitions.ts`
    (`scenario-forest-edge`, `scenario-wind-wildfire`, `scenario-dry-crisis`,
    `scenario-multi-ignition`), store `src/store/scenarioStore.ts`,
    HUD `src/components/scenarios/ScenarioMissionOverlay.tsx`,
    3D `src/r3f/scenarios/*`.
- Character models (`public/models/father|mother|son|daughter|firefighter.glb`) are
  Quaternius rigs **with no animation clips** — all motion is procedural bone rotation.

## 2. What the user complained about

1. Opening animation: family/children models "look terrible".
2. Entering/running the 4 scenarios **freezes** the page.
3. General performance and visual bugs across the site.

## 3. What was fixed (and why)

### 3.1 Characters — `src/r3f/cinematic/assets/humanModels.ts`
- **Root bug:** `applyBoneWorldDelta` applies deltas in the REST (T-pose) frame.
  T-pose arms lie along ±X, so pitching a forearm about X only **twisted** it.
  Result: splayed "zombie" arms and flipped palms. Elbow flexion must rotate about
  the **vertical (Y) axis** in rest space. New helpers: `setArm`, `setLeg`,
  `curlHand`, `setSpine`, `setHead` encode the correct axes/signs:
  - character faces +Z, character-left is +X
  - spine/legs: +pitch = lean/swing **back**, −pitch = forward
  - `setArm(side, forward, abduct, elbow, twist, inward)`
- All poses rewritten: walk, carry_walk, play_tag (run), tend_bbq, eat_sit (chair),
  eat_sit_mat (blanket: one leg out, one knee up), cleanup_reach,
  firefighter_advance / firefighter_hose / inspect.
- **Gait is distance-driven** (`advanceGait`, `rig.gait`): phase advances by the
  distance the root actually travelled → no foot sliding; blends to idle when
  stopped. (`setDebugTimeDrivenGait(true)` exists only for test harnesses.)
- Skeleton dims (`rig.dims.hipsHeight/shinLength/thighLength`) are measured at
  build time, so sitting poses put the feet exactly on the ground.
- New helpers `getHandsMidpoint(rig)` / `getBackPoint(rig)`.
- Daughter tint fixed: the dress material is named **`LimeGreen`** (old override
  targeted `Green`, so she stayed bright green). Now rose `#c46d86`.

### 3.2 Choreography — `CinematicDirector.tsx`, `assets/campProps.ts`
- Cooler/basket are now held between the carrier's hands and follow his facing;
  backpacks are worn on son's/daughter's backs (previously floated at fixed
  world offsets next to the character).
- Son's play circle moved behind the camp (it crossed the Act 2/3 camera path —
  his head filled the bottom of the frame).
- Fallen log moved behind the camp (it filled the foreground at ~52–60 s).
- Dirt road colours lightened and crown lowered.

### 3.3 Terrain height — `src/r3f/environment/terrainMath.ts`, `ForestTerrain.tsx`
- Terrain mesh is a 180×180 grid over 2800 m (~15.5 m cells), but everything was
  placed with the smooth analytic height → objects floated/sank up to ~1 m and
  the **road was buried** (it showed as a thin black line on the ground).
- `sampleTerrainHeight()` now interpolates the **exact rendered triangles**
  (cached height grid, same diagonal split as `PlaneGeometry`).
  The smooth version is `sampleTerrainHeightAnalytic()` (used for normals/slope).
- Terrain resolution is now fixed (`TERRAIN_MESH_SEGMENTS = 180`) for every
  quality preset — it must match what props sample.

### 3.4 Burn visuals
- Tree bark glow (`ForestTrees.tsx` wood shader): regular `sin()` bands looked
  like candy stripes → value-noise fissures, mostly on the lower trunk.
- Ground coal glow (`ForestTerrain.tsx`) and the cinematic scorch patch
  (`CinematicEffects.tsx`): ridge-noise "lava web" lines → scattered cinders.
- Tree burn state now also resets when `fireRuntimeState.reset()` runs
  (new `resetSeq`), so replaying the intro no longer shows a charred forest.

### 3.5 Freezes & performance
| Problem | Fix | Where |
|---|---|---|
| Changing the number of visible lights recompiles **every** shader (fire lights toggled `visible`; intro unmounted 3 point lights) | lights never toggle `visible` (intensity 0 instead); pool 8→4/3/2; intro lights are permanently mounted | `fire/FireLightingSystem.tsx`, `cinematic/PersistentCinematicLights.tsx` |
| ~15 shader programs linked when a scenario opens (multi-second stall on Windows/ANGLE) | helicopter built once, cached, and pre-compiled during idle with `gl.compileAsync` → now ~6 | `scenarios/ScenarioHelicopter3D.tsx` (`preloadScenarioHelicopter`), `r3f/ShaderWarmup.tsx` |
| Helicopter 219k triangles, rebuilt + disposed every scenario | simplified with gltf-transform to **53k tris**, `helicopter.gltf` → `helicopter.glb` (792 KB → 256 KB) | `public/models/helicopter.glb` |
| 32k trees drawn every frame incl. behind camera (~3.1M tris) | view-cone culling + LOD repack only after >12 m move or >8° turn, max ~5×/s → ~1–1.5M tris | `environment/ForestTrees.tsx` |
| Per-tick hooks in `HomePage` re-rendered the **whole page** every simulation tick | moved into `<SimulationBridges/>` null component | `app/page.tsx` |
| Intro overlay re-rendered every frame | quantized to 15 Hz | `components/cinematic/CinematicIntroOverlay.tsx` |
| Shadow map re-rendered every frame | `autoUpdate=false`; every frame during intro, else every 4th frame / when shadow focus moves | `environment/ForestAtmosphere.tsx` |
| No adaptive quality; DPR up to 2 | drei `PerformanceMonitor` (starts after 8 s) steps high→medium→low; DPR max 1.5 | `r3f/SceneCanvas.tsx` |
| Sync shader error check | `gl.debug.checkShaderErrors` only in development | `r3f/SceneCanvas.tsx` |
| `backdrop-filter: blur` over the live canvas (recomputed every frame) | removed (panels already ~90% opaque) | `app/globals.css`, `Navigation.tsx`, scenario modals |

## 4. How it was verified
- `npx tsc --noEmit` and `npx eslint src` clean; `next build` succeeds.
- Headless Chrome (SwiftShader, no GPU) via Playwright: screenshots of the intro at
  many timestamps, all 4 scenarios selected → deployed → helicopter used →
  exited with **no console/page errors**, intro end + replay tested.
- Shader-program counts measured by hooking `WebGL2RenderingContext.linkProgram`.
- **Not verified:** real FPS on a real GPU (sandbox had none). Measure it on the
  user's PC: in dev mode `r3f-perf` is shown top-left (FPS, draw calls, triangles).
- Useful testing tricks:
  - Seek the intro: `window.dispatchEvent(new CustomEvent('cinematic:seek', {detail: 55}))`
  - Skip intro: press `Escape`.
  - A temporary `/rig-test` page (rendering every character in every pose from
    front/side) was very useful for tuning poses — recreate it locally if needed,
    don't commit it.

## 5. Known remaining issues / ideas (not done yet)
- Animation is still procedural (GLBs have no clips). The biggest further upgrade
  would be real clips (e.g. Quaternius "Universal Animation Library", CC0, same
  humanoid idea) retargeted to these rigs, or replacing the characters with
  animated ones, then driving them with `AnimationMixer`.
- Act 6 (~160–170 s): the helicopter water-drop camera sits inside the canopy,
  so the shot is mostly dark leaves — camera keyframes in `timeline.ts` could move.
- Blanket "fold" in Act 3 is a shrinking/sliding plane — could become a roll.
- Tent "grows" from scale 0 during setup.
- Top-down scenario camera: tree cone culling is disabled when looking down
  (`lookingDown`), so all trees are drawn there; a radius cull around the view
  target would help.
- `next build` needs internet for Google Fonts (`next/font/google` in `layout.tsx`).

## 6. How to run
```
npm install
npm run dev        # http://localhost:3000
```
Compare with the original: `git checkout main` (then back: `git checkout perf/animation-optimization`).

## 7. Suggested first steps for Claude Code
1. `git show 9ec90fc --stat` to see the changed files.
2. `npm install && npm run dev`, ask the user to open http://localhost:3000.
3. Ask the user (in simple Azerbaijani) what still looks bad or still freezes,
   and what FPS `r3f-perf` shows in the intro and in a scenario.
4. Continue from section 5. Commit to this branch; only open a PR when the user asks.
