# Correctness and code-quality review: `m1-complete-round` (HEAD 03a0da8) vs `origin/main`

Scope: `git diff origin/main...HEAD -- src e2e scripts`. I also read three.js r186 source in `node_modules/three` where a claim depends on it. Line numbers refer to **HEAD 03a0da8**.

Baseline: `npx tsc --noEmit` exit 0, `npx vitest run` exit 0 (43 files, 299 tests). I did not run Playwright.

**Heads-up:** while I was reviewing, an uncommitted edit appeared in the worktree at `src/glass/render/GlassScene.ts` (a `glowWine` shader change, and `footMaterial` strength changed from 0.68 to 0.0). Another session is editing this file. I did not review that edit. One note on it: a strength of 0.0 still rasterizes and blends the foot reflection mesh on every frame. If the goal is to hide it, set `visible = false`.

## Verdict: CHANGES_REQUESTED

Nothing I found breaks the main round flow outright. There are, however, several should-fix defects with concrete failure scenarios, in the areas you ranked first: GPU resource release, per-frame cost on iPhone, a wrong leg replay, and a calibration screen that can show a stale stimulus. There is also dead code that this branch orphaned. Under the "no non-trivial follow-ups outstanding" bar, that is not mergeable as is.

---

## 1. [should-fix, high] GPU memory is not released when a scene is torn down, and it accumulates in the cue check

**Where:**
- `src/glass/render/GlassScene.ts:784-805` (`dispose`)
- `src/glass/render/GlassScene.ts:619-638` (the transmission material)
- `src/glass/GlassCanvas.tsx:118` (the effect re-runs when `inst` changes, on the same `<canvas>`)
- `src/debug/CueCheckView.tsx:34,45`

**Mechanism (verified in three r186 source):**
- The stem and foot use `MeshPhysicalMaterial` with `transmission: 1` and are visible. three therefore runs a transmission pass every frame, into an internal `WebGLRenderTarget` that is 4× MSAA and HalfFloat (`WebGLRenderer.js:2016-2020`).
- `renderer.dispose()` never disposes that render target. `WebGLRenderStates.dispose()` only does `renderStates = new WeakMap()`, and `WebGLProperties.dispose()` does the same. `WebGLTextures` has no dispose at all. The GL texture, framebuffer and MSAA renderbuffers stay allocated in the context.
- `GlassScene.dispose` never calls `renderer.forceContextLoss()`. The whole context (default MSAA framebuffer plus the leaked render target) therefore lives until the detached canvas is garbage-collected.

**Failure scenarios:**
- **Cue check (grows without bound inside one live context).** Each A/B trial changes `pos`, which changes `wine`, which changes `inst`. GlassCanvas disposes the scene and builds a new renderer on the same canvas and context. Each rebuild strands one transmission render target.
  - Estimated size on a 390 px iPhone: the cue card is about 148×179 CSS px, which at 1.5 DPR × 0.75 transmission scale is about 167×201 px. Texture, mips, 4× RGBA16F color and 4× depth come to roughly 2 MB per rebuild.
  - With 48 colour trials × 2 canvases, the upper bound is about 190 MB of GPU memory in a context that stays live. This is arithmetic from the dimensions, not measured on a device.
- **Round and preview.** Every sheet ⇄ glass toggle mounts a new `<canvas>`, and so does every wine switch in the proof screen (`key={inst.profileId}`). Each old context keeps its MSAA framebuffer and leaked render target until GC. `e2e/glass-proof.spec.ts:59` ("keeps one live WebGL scene") only counts DOM canvases, so it cannot catch this.

**Fix:**
- On unmount, call `renderer.forceContextLoss()`. Only do this on unmount, not in the context-lost `fail()` path, or restoration breaks.
- For a new `inst`, either give each wine its own canvas (`key`), or build the scene once per canvas and swap the wine materials and uniforms.
- Also consider dropping `transmission` on the stem and foot. They draw at `opacity: 0.18` under a photographic reflection layer. Removing it eliminates the render target, the per-frame extra scene pass plus mipmap generation, and the reason to load and PMREM the 1.7 MB HDR (see finding 5).

## 2. [should-fix] Every tilt or swirl frame rebuilds the whole wine mesh on the CPU (~2.75 ms per frame and ~0.5 MB of garbage on an M3)

**Where:**
- `src/glass/render/GlassScene.ts:469-489` (`update` calls `buildWineGeometry`, then two `computeVertexNormals`)
- `src/glass/render/GlassScene.ts:757-761` (the trigger)
- `src/glass/render/wineGeometry.ts:94-151`

**Measured** (scratchpad copy of the module, node 24 on an M3):
- `buildWineGeometry` costs **1.61 ms per call**. It returns 194,700 bytes of typed arrays per call and builds roughly 45k-element intermediate JS arrays first.
- The two `computeVertexNormals` calls (4,704 vertices and 9,216 triangles for the body, plus the surface) cost **1.14 ms**.
- iPhone numbers are unverified. JavaScriptCore on a phone CPU will be slower.

**Waste inside that cost:**
- `topAt(theta)` runs a 24-step bisection. It is called 96 times in the body loop and **768 more times** in the surface loop (`wineGeometry.ts:128`, once per ring per side), where 96 calls would do.
- `bodyIndices` and `surfaceIndices` are rebuilt on every call and then thrown away. `update` only copies positions.
- The trigger also fires on pure pivot translation (`pivot.position.x - lastLookX > 0.001`), which happens on every frame of a swirl orbit and of the Look slide. Translation does not change the mesh at all. It only moves `cameraLocal`, which is a uniform.

**Scenario:** the phone is in hand, sensor tilt keeps moving `surfaceRoll` by more than 0.005 rad, or the wine is swirling. The rebuild then runs every frame, which adds a few ms of CPU plus GC churn to a 16.7 ms budget. The e2e fps ≥ 50 assertion (`e2e/legs.spec.ts:14`) reads the 5 s window *after* the legs expire, on desktop WebKit, so it does not cover this.

**Fix:**
- Compute the 96 `top` values once per call.
- Build the indices once, and write into preallocated `Float32Array`s.
- Update the `cameraLocal` uniform separately from the geometry rebuild.
- Or move the surface displacement into the vertex shader.

## 3. [should-fix] Returning from the sheet replays the legs with no swirl

**Where:** `src/glass/render/GlassScene.ts:716` (`let lastSwirlCount = 0`) and `:775`.

**Scenario:** the user swirls once (`round.swirls = 1`), taps "Show sheet", then taps the mini glass. A new GlassScene mounts with `lastSwirlCount = 0`, and the first `render(..., swirlCount = 1)` sees `1 > 0` and calls `spawnLegs`. The same thing happens after a WebGL context restore, and after a reload with a persisted round. This contradicts the leg model ("A fresh swirl replaces the previous cohort", `legs.ts:13`).

**Fix:** seed `lastSwirlCount` from the first `render` call without spawning, or pass the initial count to `createGlassScene`. Add a test: build at `swirlCount = 3`, render, and expect `data-legs = 0`.

## 4. [should-fix] The cue check can show the previous trial's wine while the next one loads, and it runs two full scenes

**Where:** `src/debug/CueCheckView.tsx:45` and `src/glass/GlassCanvas.tsx:81-99`.

**Scenario:** the user picks A, and the header advances to "2 / 96". Both CueCards dispose their scene, and `createGlassScene` re-awaits five asset loads (HDR parse, three PNG decodes, GLB parse), then PMREM generation and shader compiles on a fresh renderer. Nothing clears the canvas and `unavailable` stays false, so both canvases keep displaying trial 1's composited frame until the new scene draws. In a blind hue or intensity discrimination task, the stale frame *is* the variable being tested, and a quick tap records a choice about the wrong stimulus into the exported results.

How long that window lasts on an iPhone is unmeasured.

This screen also runs two simultaneous scenes, each with its own transmission pass and its own rAF loop.

**Fix:**
- Hide the canvas (or show a loading state) and disable A/B until both `GlassCanvas` instances report their first frame.
- Better, render the cue glasses from one shared renderer.

## 5. [should-fix] Performance: the mini glass renders a static image at full rate, and every mount re-decodes about 7 MB of assets

**Where:**
- `src/screens/Round.tsx:73` (mini glass)
- `src/glass/GlassCanvas.tsx:62-80`
- `src/glass/render/GlassScene.ts:494-500,534-538`

**Mini glass:** it runs rAF plus `renderer.render` (including the transmission pass) for the whole time the sheet is open, and the sheet is where the user spends minutes. Its inputs are constant (`miniLive` zeroes tilt and swirl, `swirlCount = 0`). After `liquidState` settles, every frame is identical. That costs battery and heat on iPhone for nothing. Fix: render on demand, meaning stop scheduling once liquid, look and legs are idle and restart when an input changes.

**Per-mount rebuild:** every sheet ⇄ glass toggle does the following:
- re-fetches (from HTTP cache) and re-decodes `studio-small-04.hdr` (1.69 MB, RGBE parsed on the main thread), `wine-photo-atlas.png` (1.47 MB, 1230×1278), `empty-glass-atlas.png` (1.56 MB, 1024×1536), `<glass>-lightmap.png` (1.43 MB, 1059×1347) and the GLB (0.92 MB);
- regenerates PMREM;
- recompiles every program on a new renderer.

**Texture sizes:** each wine samples about a 0.2 × 0.11 crop of `wine-photo-atlas` (`PHOTO_RECTS`) and one quadrant of `empty-glass-atlas` (`PHOTO_GLASS`), but uploads the whole atlas with mips. By my arithmetic from the dimensions (not measured), that is about 8 MB of GPU memory each.

**HDR:** `studioTexture` is kept uploaded until `dispose` even though PMREM is its only consumer.

**Fix:**
- Cache decoded textures, the GLB and the PMREM environment at module level (refcounted).
- Crop the atlases per wine and per glass.
- Dispose `studioTexture` right after `fromEquirectangular`.

## 6. [should-fix] Re-running the documented image pipeline will white-screen the round

**Where:** `scripts/images/normalize.mjs:43-59` (unchanged by this branch), `src/data/images.json` (`category:*` entries and the yeast render), `src/data/images.ts:21-25`, `src/glass/AromaTokens.tsx:16`.

`normalize.mjs`, the regeneration path documented in `scripts/images/README.md`, rewrites `images.json` from `picks.json` only. That drops all 18 `category:*` entries and replaces the project-rendered yeast token. After a regeneration, the first generic aroma reveal calls `genericImageFor` and it throws inside render.

I searched `src` for `componentDidCatch|ErrorBoundary|getDerivedStateFromError` and there are no error boundaries, so the whole app unmounts.

The guarding test does not catch this. It is named "…every category resolves" (`src/data/images.test.ts:13`) but only checks 4 hard-coded categories. I checked all 18 taxonomy categories, and every one has a cue today.

**Fix:**
- Teach `normalize.mjs` to preserve or emit the generic and project-rendered entries.
- Make the test iterate `TAXONOMY.categories`.

## 7. [should-fix] Dead code orphaned or added by this branch

I searched `src` and `e2e` with a scratchpad import-graph script plus `git grep -w`. Against `origin/main`, `GlassCanvas.tsx` was the only production caller of the first three items.

- `src/glass/slosh.ts`: its only caller was the old `GlassCanvas`. Its only remaining importer is `src/glass/glassMath.test.ts:2`, which tests dead code.
- `bubbleParams` (`src/glass/cues.ts:24`) has no production caller. GlassScene hard-codes its own counts at `GlassScene.ts:411` (`90 / 36`), which duplicates the carbonation mapping.
- `LegParams.speedPxPerSec` (`cues.ts:6,19`) is still computed but nothing reads it.
- `src/glass/render/material.ts` is new and test-only: `transmittance` is an alias of `transmittedLight`, and `makeColor` is imported only by `optics.test.ts`.
- `wineTransmittance` / `WINE_ABSORPTION` (`wineGeometry.ts:37,74-77`) are new and test-only. The fixed absorption constant is unrelated to the per-wine appearance.
- `lastPitch` (`GlassScene.ts:707,768`) is written but never read.
- There is a duplicate import from `./wineGeometry` (`GlassScene.ts:13` and `:21`).

## 8. [should-fix] Tests that would stay green if the behavior broke

- **The renderer has no tests.** `GlassScene.ts` (807 lines, including `dispose`) is only ever `vi.mock`ed (`src/glass/render/render.test.tsx:9`). There is no test that disposal releases geometries, materials and textures, and none for the "unmount before `createGlassScene` resolves" path (`GlassCanvas.tsx:86`). That path is the key leak guard, and a deferred-promise test would cover it.
- **Appearance tests check values the shader never reads.** `wineAppearance.test.ts:10-30,42-47` and `optics.test.ts:13-25` assert `coreTransmission`, `rimTransmission`, `surfaceTint` and `coreReferenceColor`. The shader only reads `coreAbsorption`, `rimAbsorption` and `meniscusTint`. It recomputes core/rim with its own path lengths and multipliers (`GlassScene.ts:281-293`: `pathMultiplier` 2.7 / 1.30 / 1.18, and its own `edge` and `rimFraction`). A shader regression that inverted rim versus core would pass all of these.
- **"Live glass" checks use a static attribute.** `data-renderer="webgl"` is hard-coded in JSX at `GlassCanvas.tsx:121`, so it is present even when the scene failed and "Glass unavailable" is showing. That affects:
  - `e2e/round.spec.ts:5-13` ("sheet keeps a live glass", dock canvas visible)
  - `e2e/integration.spec.ts:72`
  - `e2e/cue-check.spec.ts:8-13`
  - `e2e/glass-proof.spec.ts:4-11`
  - `src/debug/CueCheck.test.tsx:12`

  None of these checks `data-fps` or the absence of `role=status` for the mini or cue glasses. Only the main round glass (`glass-proof.spec.ts:75-82`) does.
- **The generic-token image check can pass vacuously.** `AromaTokens.test.tsx:14` asserts `querySelector('[data-generic-category] img')?.getAttribute('src')).not.toBe(...)`. The generic token renders a `<span>`, so the query returns null and the assertion passes. The `data-token` count assertion next to it is the one doing the work.
- **A test title contradicts the renderer.** `wineAppearance.test.ts:18` is titled "…without a profile-id lookup", but the renderer *does* look up by profile id (finding 9).

## 9. [should-fix] The renderer is keyed to four wine IDs, and a build failure part-way through leaks everything built so far

**Where:** `GlassScene.ts:70-81` (`PHOTO_RECTS` / `PHOTO_GLASS`), `:148-149` (`PHOTO_GLASS[inst.profileId]!`), `:394`.

**Scenario:** add a fifth wine that uses the standard glass. Three things go wrong:
- `PHOTO_RECTS[id]` is undefined, so `photoRect` silently defaults to `[0,0,1,1]`: the whole 4-wine atlas is used as the lightmap.
- `PHOTO_GLASS[id]!.slice` then throws a TypeError. By that point the WebGLRenderer, PMREM target, card texture and wine materials already exist (from `:501` onward), and none of them is disposed.
- GlassCanvas then shows "Glass unavailable".

The same leak applies to any other throw after `:501`, such as the `Bowl` lookup at `:610-611` or the `cardSize` guard at `:567`.

**Separate drift risk:** the camera and lightmap constants are duplicated with nothing that ties them together:
- TypeScript: `GlassScene.ts:542-557`, including `0.10`, `0.55`, `+0.115` and the `1059/1347` aspect.
- Python: `scripts/render-glass-lightmaps.py:15-20,73-83`.

They match today. If either side changes, the baked reflections misalign silently.

**Fix:**
- Key the atlas lookups by glass shape, or validate every lookup *before* creating any GPU resource.
- Wrap construction in try/finally cleanup.
- Move the per-shape ternaries (`:142,337,393,542-544,573`) into one config table that both sides read or test against.

## 10. [nit] A background gap corrupts the logged fps

**Where:** `GlassCanvas.tsx:69-78`.

**Scenario:** background the tab for 60 s, then return. The window divides about 5 s of frames by more than 60 s, and logs `{ fps: 2 }` to the event log and the proof UI. That is the operational signal for "does it run on iPhone", and it gets polluted exactly when a user app-switches. The same happens across a context loss and restore.

**Fix:** reset `fpsStart` and `fpsFrames` when the frame gap exceeds about 250 ms.

## 11. [nit] Look control input handling

**Where:** `src/screens/Round.tsx:57-62`.
- There is no `setPointerCapture`. With a mouse or trackpad (for example an iPad), dragging off the button and releasing leaves `looking = true`, because `pointerup` lands on another element and Safari does not focus buttons on click, so `onBlur` never fires. Touch is fine thanks to implicit capture plus `touch-action: none`.
- `setLookDrag` re-renders all of Round at pointermove rate. A ref would do.
- `GlassCanvas.tsx:28-33` writes refs during render. React 19 discourages this because a discarded render can leave refs set. The idiomatic fix is to sync them in `useLayoutEffect`.

## 12. [nit, unverified on device] GLSL `pow` with a negative base

About ten call sites use `pow(<signed expr>, 2.0)`, for example:
- `GlassScene.ts:280` (`vPositionLocal.x / radius`)
- `:287,288,297,298,299,303,360`
- the bubble shader at `:448`
- the shadow shader at `:599`

GLSL ES leaves `pow` undefined for x < 0, and some GPUs return NaN. The desktop-WebKit pixel e2e tests pass, so I cannot show it misrendering. `x*x` is exact and free, so there is no reason to rely on undefined behaviour.

## 13. [nit] A throw outside the render try/catch silently freezes the glass

**Where:** `GlassCanvas.tsx:62-80`.

Only `renderer.render` is inside a try/catch (`GlassScene.ts:781`). A throw in `liquid.update`, `showLeg` or `glassPose` escapes `tick` before `requestAnimationFrame` is rescheduled. The glass freezes with no "Glass unavailable" message and no `glass` error entry, only the generic window error capture.

**Fix:** wrap the body of `tick` and route failures to `fail`.

## 14. [nit] Asset and credit hygiene

- `public/aromas/yeast-granules-render.png` is 637 KB at 768×768, displayed at 28-44 CSS px. Every other token is a roughly 5-25 KB 256 px WebP.
- Its credit `sourceUrl` (`images.json`, yeast entry) pins `blob/m1-complete-round/...`, which becomes a dead link once the branch is deleted. Point it at `main` or a SHA.

## 15. [nit] The context probe overrides three's context attributes

**Where:** `GlassCanvas.tsx:84`.

`el.getContext('webgl2')` creates the context with default attributes before three asks for its own. The later `powerPreference: 'high-performance'` is silently ignored, because a second `getContext` returns the existing context. `antialias` and `alpha` happen to match the defaults (three requests `alpha: true` regardless, per `WebGLRenderer.js:388`).

**Fix:** probe with `'WebGL2RenderingContext' in window`, or create the context once with explicit attributes and pass it to three.

---

## Checked and found sound

- **rAF cancelled on unmount:** `stopScene` runs from the effect cleanup, and `tick` guards on `!scene || disposed`.
- **Late async loads disposed:** `disposed` / `generation` checks at `GlassCanvas.tsx:86,97`.
- **Context lost → restored flow:** calls `preventDefault`, and three's own listeners are removed on dispose.
- **dt clamping:** `liquidStep` clamps dt to [0, 0.05] (`liquid.ts:28`), GlassCanvas clamps look dt to 0.05, and legs age by rAF wall time (`legs.ts:30`), so a suspended page cannot leave legs stuck.
- **Degenerate inputs are finite:**
  - zero residual sugar: `log1p(0) = 0`;
  - missing tannin: `grain` 0, marker lag 1;
  - zero canvas size: clamped to 1 in `resize`;
  - DPR capped at 1.5.
- **PalateOverlay pointer handling:** captures the pointer and handles `pointercancel`.
- **No scene restarts on Round re-render:** `store.instance()` is memoized per round id (`app/store.ts:48-53`), so GlassCanvas's `[inst]` effect does not restart when Round re-renders.
- **Existing seeds are stable:** the residual-sugar RNG draw is appended last (`instance.ts:40`), so existing seeds keep all their earlier draws.
- **The main round never holds two live scenes:** the old scene is disposed synchronously before the other one mounts. The cue check is the exception (finding 4).
