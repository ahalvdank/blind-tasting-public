# Spec-compliance review: blind-tasting `m1-complete-round` @ 03a0da8 vs `origin/main`

Scope: `git diff origin/main...HEAD` (91 files) against spec rev. 2026-09-25 (§§2–6, 9.8, 10–15 as revised) and plan `2026-09-25-m1-visual-rebuild.md` (Global Constraints, Review Focus 1–5, Tasks 1–8). Read-only. `npm test`: 43 files / 299 tests pass. Playwright was not run (per instructions); e2e assertions were read, not executed.

## Verdict: CHANGES_REQUESTED

One blocking defect: legs appear on an untouched glass every time the expanded glass re-mounts (F1). Six should-fix items follow. The known deviations (withheld visual approval, provisional aroma set, yeast render, no four-wine review note yet, PR #4 already merged) are not counted as defects.

## Findings

**F1 — blocking. Legs respawn without a swirl whenever the expanded glass re-mounts.**
- Evidence: `src/glass/render/GlassScene.ts:737` `let lastSwirlCount = 0;` and `:796-797` `if (swirlCount > lastSwirlCount) currentLegs = spawnLegs(...)`. `src/screens/Round.tsx:51-53` unmounts the expanded `GlassCanvas` in sheet view and passes `swirlCount={round.swirls}` when it comes back. The new scene's first frame sees e.g. `3 > 0` and spawns a fresh cohort. The same thing happens on `webglcontextrestored` (`GlassCanvas.tsx` `contextRestored` → `startScene`) and after reloading a saved round.
- Requirement: spec §6.2: "Legs appear after a swirl, descend, thin, and disappear. … A fresh swirl may restart them; an untouched glass returns to a clean wall." Plan GC: "An untouched glass returns to a clean wall."
- Failure scenario: swirl ×3, wait for legs to drain, tap **Show sheet**, fill Hue, tap the mini glass. A new set of legs runs down a glass nobody swirled. This is the main round-trip the rebuild created.
- Test gap: `git grep "data-legs|spawnLegs|lastSwirlCount" -- e2e src` shows that only `legs.spec.ts` and `integration.spec.ts:37-40` touch legs. Neither returns from the sheet after the legs expire.
- Fix: seed `lastSwirlCount` from the first `render()` call's `swirlCount` (or pass it into `createGlassScene`). Add an e2e step: legs 0 → Show sheet → Expand glass → `data-legs` stays `0`.

**F2 — should-fix. The Sheet control is not thumb-reachable.**
- Evidence: `Round.tsx:47-49` still renders the pre-existing full-width `.round-nav` button directly under the header (`app.css:54-55`, no repositioning). The 2026-09-25 revision is the first to require reachability. This branch only rewired the button's handler.
- Requirement: spec §5: "A prominent, thumb-reachable Sheet control opens the scoring sheet…". Plan Task 7 Step 2: "make the Sheet control obvious and thumb reachable."
- Failure scenario: a taster holding the phone one-handed like a glass (the app's own posture) has to reach the top edge of the screen, about 90 px down, to open the sheet.

**F3 — should-fix, needs a decision (spec vs plan conflict). The mini glass never moves.**
- Evidence: `Round.tsx:38` `miniLive` zeroes roll, pitch and swirl. `Round.tsx:73` passes `swirlCount={0}`. For the three still wines the mini glass is a static frame rendered at 60 fps. Only Champagne bubbles move.
- Requirement: spec §5: "a live, tappable mini glass … large enough to judge color and motion". Plan Task 7 says "uses a fixed safe pose". The spec takes precedence.
- Failure scenario: while scoring Body or legs from the sheet, the mini glass shows no motion to judge. Gating would not be affected if the mini glass followed live tilt, because gating lives in the reducer (`reducer.ts:41`), not in rendering.

**F4 — should-fix. The fps samples that feed the ≥ 50 fps guardrail are corrupted.**
- Evidence: `GlassCanvas.tsx:70-76` measures over a 5 s wall-clock window with no `visibilitychange` reset. After backgrounding, the first sample divides the frame count by the hidden interval too. A 60 s background logs about 2 fps. Samples also carry no canvas identity (expanded, mini, and both cue-check canvases all log `('fps','glass',{fps})`) and no swirl-active flag.
- Requirement: spec §12: "swirl fps ≥ 50 … Log render fps … locally". Plan GC: "≥ 50 fps during a swirl on iPhone".
- Failure scenario: the device review exports the log after the phone locks once, and the fps record reads as a guardrail failure. Separately, mini-glass samples can mask a slow expanded glass.

**F5 — should-fix, confirm on a device. Press-and-hold on a muted image may trigger the iOS image callout.**
- Evidence: `AromaTokens.tsx:11` puts an `<img src="/aromas/<descriptor-id>.webp">` inside the hold-to-inspect button (`:30-37`). `app.css:62-63` sets `touch-action:none` but not `-webkit-touch-callout:none`, `user-select:none`, or `pointer-events:none` on the `img`. On `main`, the whole token layer was `pointer-events:none`, so this branch is the first to invite a long-press on these images.
- Requirement: spec §5: press-and-hold works "by touch … It reveals no text". M1 exit: "can't copy aroma answers from the glass".
- Failure scenario: after about 0.5 s, iOS shows Save/Copy/Share for the image. That can fire `pointercancel`, which ends the inspection early, and it exposes a file named after the answer. The fix is a few lines of CSS. Only a device test can confirm the callout.

**F6 — should-fix. Tests pin dead code instead of the live paths.**
- Evidence: after this branch, `src/glass/slosh.ts`, `src/glass/contrast.ts` (re-exported by `color.ts:1`) and `cues.ts:24` `bubbleParams` have no production callers, and `cues.ts:6,19` `speedPxPerSec` is unused. Compare `git grep` on `origin/main`, where `GlassCanvas`/`scene.ts` used them, with `HEAD`, where only `glassMath.test.ts` does. `glassMath.test.ts:21,27` still assert "contrast falls monotonically" and the spring slosh. The live Look-card contrast is shader-only (`GlassScene.ts` `color *= mix(vec3(1.0), paper, lookAmount)`) and has no pure test.
- Requirement: spec §6.1: "Liquid over the text lowers its contrast by absorption, `contrast = exp(−k × intensity × path length)`: pale white stays readable, deep red becomes faint, and opaque wine obscures it". Spec §11: render inputs tested as pure functions. Global rule: remove what your change made unused.
- Failure scenario: someone breaks card legibility through wine and every test stays green, because the only contrast test exercises a function nothing calls.

**F7 — should-fix, process gate. The residual-sugar spot-check is still open.**
- Evidence: `docs/reviews/2026-09-25-residual-sugar-ranges.md`: "the four ranges and resulting leg timing still need Andrew's spot-check". This item is not in the known-deviation list.
- Requirement: spec A16 ("have Andrew spot-check the values before tuning"). Plan Task 4 Step 2.

**Nits**
- **N1.** `GlassScene.ts:506` uses `NoToneMapping`, and none of the custom shaders include `tonemapping_fragment`. Spec §6.1 says "Apply a consistent tone map and sRGB output"; the plan snippet used ACES. The output is identity-mapped, so highlights clip. Flag it for the color review.
- **N2.** `public/aromas/yeast-granules-render.png` is a 768×768, 637 KB PNG. Spec §9.8 says "Output 256 px WebP". Its Credits `sourceUrl` (`images.json:400`) points at a blob on the `m1-complete-round` branch in a private repo, so it breaks after the branch is deleted and is unreachable for classmates.
- **N3.** Bubble bead size is constant (`GlassScene.ts:442`). Only density follows carbonation (`:413`). Spec §6.2 says "bead size and density come from carbonation". M1 has only one sparkling wine (lively), so this is moot today.
- **N4.** The generic category cue is a hash-hue blob (`AromaTokens.tsx:15-19`, `images.json` `category:*`). Nine of 18 categories sit at hue 14–41, so secondary and tertiary generic cues are nearly indistinguishable. This meets the letter of revised §6.3 ("one visual cluster per open category"). The contact-sheet note calls it temporary. Andrew should decide whether the generic step should still convey the category.
- **N5.** `legs.test.ts:9-25` does not pin that each of count, speed, thickness and lifetime depends on both alcohol and residual sugar. Dropping alcohol from `lifetimeSec`, or residual sugar from `count`/`thickness`, would still pass.
- **N6.** README.md:35 says "drag sideways … to change the angle", but the drag translates the glass (`GlassScene.ts` `pivot.position.x = look*(0.018+0.025*drag)`). `glass-proof.md:29` says "The normal app loads the proof renderer only on the preview route", which is stale because the round uses the same renderer.
- **N7.** Plan checkboxes for Tasks 2–8 are still `[ ]` although each has a commit.
- **N8.** `dispose()` (`GlassScene.ts:825`) never calls `forceContextLoss()`. Each glass⇄sheet switch and each cue-check trial leaves a WebGL context for GC to collect, and iOS evicts the oldest past about 16. `GlassCanvas.tsx:84` probes `getContext('webgl2')` with default attributes before three.js requests its own, so the `alpha:false`/`powerPreference` options are ignored.
- **N9.** The palate `dragLag` is a per-frame lerp (`PalateOverlay.tsx:72-73`), so the perceived lag depends on frame rate.
- **N10.** Brand text remains in `cigar.webp` ("MONTECRISTO HABANA") and `cigarette.webp` ("SOBIESKI PREMIUM"). These are not descriptor words and are illegible at 28–44 px, but add them to the pending contact-sheet review. No text was found in `wine-photo-atlas.png` or `empty-glass-atlas.png`.

## Offline PWA
There is no service worker on `origin/main` or `HEAD`. I searched `src/`, `index.html`, `scripts/` and `package.json` for `serviceWorker|sw.js|precache|caches.` and found none, and `vite.config.ts` has no PWA plugin. Spec §13 says "Service-worker offline caching ships in **M5**." The plan GC "preserve … offline PWA behavior" and Task 8 Step 3 "test installed PWA offline" therefore contradict the spec and are vacuous: there is no offline behavior to break. For M5: the branch adds about 11.8 MB of runtime-fetched `public/glass/*`, and each file is under Workbox's 2 MiB default.

## Coverage table

| # | Requirement | Implementing code | Pinning test | Strength |
|---|---|---|---|---|
| GC1 | One tier per descriptor per profile | wine JSON (aromas unchanged) | `integrity.test.ts:14-17` | Strong (pre-existing) |
| GC2 | No descriptor words on glass; generic can't disclose | `AromaTokens.tsx:7-61` (`alt=""`, neutral aria, generic = hue span, no img) | `AromaTokens.test.tsx:10-15,32-36`; `aromas.spec.ts:14,32` | Moderate. `textContent===''` and generic `img` count 0 are strong. The e2e `not.toContainText('lemon')` is weak. `img src` filenames are descriptor ids (pre-existing; see F5). No category id equals a descriptor id and no category has one member (checked against `taxonomy.json`) |
| GC3 | Photographic glass/color; core darker than rim; rim ages first | `wineAppearance.ts`; `GlassScene.ts` wine shaders | `wineAppearance.test.ts:10-40`, `optics.test.ts:13-25`, `glass-proof.spec.ts:13-49` | Inputs strong; realism is device review (known) |
| GC4 | ≥ 50 fps swirl; 6-min round; offline; manual controls use the same pipeline | `GlassCanvas.tsx:68-78`; ManualTray/store unchanged; `proofInput.ts` routes the slider through bus → engine | `legs.spec.ts:14` (simulated WebKit only); `integration.spec.ts` 24/24; `proofInput.test.ts` | fps unproven on device and log corrupted (F4); offline vacuous |
| GC5 | Look card only while inspecting; pivot; liquid room-level | `Round.tsx:54-64`, `LookCard.tsx`, `GlassScene.ts` render, `wineGeometry.ts` | `look.spec.ts`, `look.test.ts`, `wineGeometry.test.ts:9-26,97-109`, `liquid.test.ts:7-18` | Strong for presence and level; text-through-wine contrast untested (F6) |
| GC6 | Legs use ABV + residual sugar (g/L); clean wall | `cues.ts:12-23`, `legs.ts`, `instance.ts:40` | `legs.test.ts`, `instance.test.ts:73-97` (RS draw + independence), `legs.spec.ts` | Moderate (N5); remount respawn untested (F1) |
| GC7 | Muted image inspectable by touch/mouse/keyboard; no gray field | `AromaTokens.tsx:21-40`, `app.css:62-65` | `AromaTokens.test.tsx:16-31`, `aromas.spec.ts:20-31` | Moderate: mouse-hover path and "not gray" CSS not asserted; iOS callout (F5) |
| GC8 | Tongue drag; tannin → grit + lag; none for no-tannin white | `PalateOverlay.tsx:29-76`, `cues.ts` `dragLag` | `PalateOverlay.test.ts:18-31`, `palate.test.ts:13-20`, `palate.spec.ts` | Strong in unit tests. The e2e "no scroll" check is vacuous for a mouse drag; the `touch-action:none` assertion is the real one |
| GC9 | Mini glass visible, not covering inputs; gestures only when expanded | `Round.tsx:69-79`, `app.css:40-49`, `reducer.ts:41` | `round.spec.ts:4-33` (390/320, size ≥ 100, no overlap, scroll + answer kept); `reducer.test.ts:41-44` | Strong (the in-flow dock makes overlap structurally impossible); "animates" untested (F3) |
| GC10 | Local logging of fps, context loss, Look, re-check, drag, layout; no remote telemetry | `GlassCanvas.tsx:58-78`, `Round.tsx:26,35`, `AromaTokens.tsx:26`, `PalateOverlay.tsx:42` | `integration.spec.ts:77-82` (export payload), `render.test.tsx:33-34` | Strong for presence. No `sendBeacon`/XHR/`fetch(`/WebSocket in `src/` outside tests. fps quality (F4) |
| GC11 | Image-generation for the aroma set; provenance | Only yeast replaced (Blender), `images.json:394-401` | `images.test.ts` | Known deviation |
| GC12 | Tests first, commit per task, STOP gates | 9 task commits | — | STOPs at Task 1 Step 4, Task 4 (F7), Task 5 Step 3 and Task 8 Step 3 are open |
| RF1 | WebGL unavailable / context lost → usable round, message, logged | `GlassCanvas.tsx:35-118` | `render.test.tsx:16-47`, `integration.spec.ts:86-106` | Strong. The `getContext()===null` case does not assert the log entry |
| RF2 | Backgrounded → bounded time, no explosion, no permanent legs | `liquid.ts:28` clamps dt ≤ 0.05; `legs.ts:28-39` uses wall time | `liquid.test.ts:53-65`, `legs.test.ts:27-32` | Strong for the pure functions; the composition in `GlassScene` is untested (straightforward) |
| RF3 | Re-check after repeated sniffs, touch/keyboard, no word, no advance | `AromaTokens.tsx:21-40` | `aromas.spec.ts:16-32`, `integration.spec.ts:43-52` (gesture counts unchanged) | Strong |
| RF4 | No-tannin white drag: marker follows, no grit, no page scroll | `PalateOverlay.tsx`, `cues.ts` (`dragLag` 1, `grain` 0) | `PalateOverlay.test.ts:18-24`, `palate.test.ts:13-20`, `palate.spec.ts` | Strong |
| RF5 | 390 px sheet: picker, timer, mini glass; nothing obscured; scroll and answers kept | `Round.tsx:24-36,69-79`, `app.css:40-49` | `round.spec.ts:4-33` | Strong. The open native picker can't be driven in Playwright; the structural guarantee covers it |

**Revised spec sections, briefly:**
- §4 stack: WebGL + GLB matches. Note that the physical transmissive `Bowl` is hidden (`GlassScene.ts:654`). The visible bowl is a Blender-baked lightmap projected onto the moving mesh. That is live geometry, not a static render, but the reflections rotate with the glass. Flag for visual review.
- §6.1: tilt, pivot and Beer–Lambert inputs match; N1.
- §6.2: swirl response matches; F1, N3.
- §6.3 re-check matches; N4.
- §6.4 tongue matches.
- §9 residual sugar matches (drawn last, so no RNG shift).
- §9.8: N2; generated asset disclosed as "Project-generated".
- §10 tilt row matches.
- §11: F6.
- §12: F4.
- §14 M1 exit: not met (approvals pending, known).
- Scope creep: the proof page's four-wine switcher and Enable-motion/`proofInput.ts` go beyond Task 1's slider but serve device review. `speedPxPerSec` is retained without a consumer (F6). Nothing else is unrequired.

## Sensor mode (the "sensors don't work, just the slider" report)

**What the code establishes:**
- **The branch does not touch the sensor path.** `git diff --stat origin/main...HEAD -- src/sensors src/gestures src/app/store.ts src/screens/Home.tsx src/screens/Calibrate.tsx src/screens/ManualTray.tsx src/round src/app/params.ts index.html` is empty. `GlassCanvas` only reads `store.live()`.
- **The real round requests permission correctly.** `Home.tsx:21-23` onClick → `store.startFromTap` → `store.ts:128-131` → `startDeviceSensors`. It is an async function with no await before `new Promise`, so `DeviceMotionEvent.requestPermission()` (`device.ts:77`) and `DeviceOrientationEvent.requestPermission()` (`:80`) run synchronously inside the tap, which is what iOS requires. The proof page uses the same adapter (`proofInput.ts:74`).
- **Plain HTTP fails deterministically.** `device.ts:36` returns manual `'insecure'` ("Motion sensors need a secure (https) page") before any request, and `npm run dev` is `vite --host` over http. The reported failure on the HTTP proof page is expected behavior. Testing sensors on the phone needs HTTPS, for example the Vercel preview (§13).
- **A pre-existing, likely first-run failure over HTTPS (outside this diff).** `device.ts:82` starts a 1000 ms timer at request time, not at grant time. If the iOS prompt is still open, the round finishes as `'permissionTimeout'`, and a later "Allow" is ignored (`:84` `if (finished) return`). `device.test.ts:54-60` pins this as intended. Most people take more than 1 s to tap Allow, so the first round would drop to manual with the banner "Motion permission did not respond." A retry in the same Safari session likely resolves instantly and works. Spec §10's "no non-null frames within 1 s" reads more naturally as 1 s after listening starts. I recommend a separate ticket.

**Only a device test can settle:** the permission-prompt timing above; axis signs (`SIGN_TABLE` is `verified:false` for every iOS runtime, A7); whether scene re-creation on each layout switch (asset decode + PMREM on the main thread) stalls long enough to affect swirl detection (detectors use event timestamps, so the risk is low); real fps; and the F5 callout.
