# M1 four-wine visual review record

**Status:** fourth iPhone pass done 2026-10-01 (feedback below); **visuals still not approved**. Andrew has not approved the visuals. Do not read anything here as that approval.

Last updated 2026-10-01, branch `m1-iphone-pass-4`.

## What was checked, and where

| Check | Environment | Result |
|---|---|---|
| Unit and component suite | Vitest, jsdom | 306 passed |
| Script tests | `node --test scripts/images/*.test.mjs` | 7 passed |
| Build | `npm run build` (tsc + Vite) | passes |
| Browser suite | Playwright 1.61 WebKit, iPhone 15 emulation (390×844, DPR 3), headless on a Mac M3 | 37 passed |
| Whole-branch reviews | two independent reviewers at `03a0da8` | [spec](2026-09-28-branch-review-spec.md), [quality](2026-09-28-branch-review-quality.md): both CHANGES_REQUESTED; findings addressed in the commits that follow them, open decisions below |

Playwright's WebKit is the desktop engine with iPhone emulation. It renders WebGL in software on the CPU, so its frame rate tracks host load (19–30 fps while the Mac was busy, ≥ 50 fps when idle), not iPhone GPU performance. It also cannot report iOS-only CSS such as `-webkit-touch-callout`.

## The four wines now

![Four wines at rest, tilted, mid-swirl, with legs, and during Look](assets/2026-09-28-four-wine-sheet.webp)

Rows: Sancerre, Rioja Gran Reserva, Champagne NV, 10-Year Tawny Port. Columns: rest, 35° tilt, 0.65 s into a swirl, 2.6 s after a swirl, Look held. Seed 42 for every wine.

## Findings in simulation

- **Red wines were desaturated; fixed.** Across Rioja at mid-height the lit side read `(90, 66, 55)`, a muddy gray-brown, where the reference photo stays deep red and ends in a saturated edge `(128, 20, 20)`. The focal glow and inner caustic mixed toward the wine's color at a 3 cm path, a pale pink-beige for a medium red. It now reads `(86, 40, 24)`; Tawny moved from gray-beige `(111, 89, 76)` to amber-brown `(97, 59, 37)`. The instance hue and intensity mapping is unchanged.
- **Whites were already close** to the reference photos (Sancerre core `(235, 221, 156)` vs `(231, 222, 188)`) and were left alone.
- **Foot:** the marbled streaks came from projecting a photo of a differently shaped foot onto a flat disc. The foot now draws a dark refracted edge, an inner highlight, and stem-base rings.
- **Table:** the shadow carries the wine's transmitted color and a soft caustic in front of the glass, gold under the whites and red under the reds; both fade when the glass is tilted (lifted).
- **Look:** a pixel test confirms card text adds at least twice the edge energy through pale Sancerre that it does behind deep Rioja (spec §6.1).

## Still reads as rendered (open)

1. **Legs** show as short dots and dashes, most visibly on Tawny, not as streaks running down the bowl.
2. **Red wine surface** reads as a glossy, evenly shaded disc with a glowing edge rather than a reflective liquid surface.
3. **Body banding:** some vertical shading bands remain in the wine body (the photo lightmap weight was cut from 0.55 to 0.25).
4. **Look card** is a flat rectangle with hard edges.
5. **Tone mapping** is off (`NoToneMapping`); spec §6.1 asks for a consistent tone map and the plan named ACES. Switching would shift every color, so it waits for a decision (below).

## Needs a physical iPhone

- **Sensors.** The 09-25 "only the slider works" report came from the plain-HTTP LAN proof, which falls back to manual as `insecure` before any prompt. Separately, over HTTPS the first round fell back whenever the iOS permission prompt stayed open past one second, and the later Allow was discarded; that is fixed in `f3c9f86` but unverified on a device. Test from the HTTPS Vercel preview.
- **Frame rate during a swirl** (guardrail ≥ 50 fps). Andrew measured 60 fps on the proof page on 09-25, before swirl and legs existed. The fps log now records mini vs. full view and the fraction of each sample spent swirling.
- **Long-press on a muted aroma photo** must not open the Save/Share menu.
- **Colour, core and rim** of all four wines under True Tone on, Night Shift off (the 09-25 setting), and the cue check's actual accuracy.
- **A complete six-minute exam round** in Safari and the installed PWA. The integration test completes each seeded round in simulation (practice mode).

## Aroma images (provisional, as agreed)

The set is still provisional. The yeast token is a Blender render (the Commons photo printed "INSTANT YEAST") and may read as grain at 28–44 px. `cigar.webp` and `cigarette.webp` carry brand text (unreadable at token size). Nine of the 18 generic category cues share nearly the same brown, so late-stage generic cues are hard to tell apart; see the decision below.

## Andrew's first iPhone pass (2026-09-28, Vercel preview) and what changed

Sensors worked over HTTPS. His notes, and the response on this branch:

| Note | Change |
|---|---|
| Manual controls switched off the phone's motion | Fixed (`e247030`): the slider override iOS never released now releases itself |
| No way to reset or restart, even after refreshing | Fixed (`b395e89`): a reload offers Resume or a new round; End round in the header |
| Glass should be bigger, with Hold and Show sheet at the bottom | Done (`8a4cd14`): screen-filling stage, bottom action bar, tongue over the glass |
| Look should zoom in while the text appears behind the glass | Done (`8a4cd14`): 2.1x zoom onto the wine with a printed page behind it |
| Mini glass: live | Done (`1b35dd0`) |
| First sniff after a swirl should hint at the category | Done (`18f6ea5`): the category's fixed photo cluster |
| Swirl more exaggerated, legs more visible | Done (`87b0b5c`): ~24 degree orbit, 16 mm crest, streak legs, wet film |
| Red wine brown around the rim | Fixed (`6816ce0`): thin-path color model, not the lighting |
| Couldn't submit the sheet first try | Mitigated (`4371cd0`): the keyboard closes before the confirm dialog, and each tap is logged. Not reproduced |
| A tutorial explaining the cues | Done (`41ef5e1`): ten steps on the live glass, each cue done once, replayable from Home |
| How quality, readiness and comments are scored | Quality follows the cues (`f777b46`, option B): a finish of 9 s or more with aromas in two or more stages is Outstanding, under 5 s with primary aromas only is Poor, else Good. The tongue now stays lit for exactly the finish, so it can be counted. Readiness is unchanged; comments stay self-graded |
| Healthy is a free point until faults exist | Faults implemented (2026-09-29); see below |

## Faults (2026-09-29)

About 8% of rounds now draw a fault (the spec's testing rate). The fault leads the nose as its own aromas, ahead of the wine's, and masks the fruit: fruit tokens show one intensity level smaller and duller. The answers are Healthy: No and Quality: Poor, and Results names the fault ("No (cork taint)"). Fault aromas are true aromas on the sheet, under a new Faults family. The tutorial never faults, and has a Faults step.

| Fault | Aromas | Other effect |
|---|---|---|
| Cork taint (TCA) | wet cardboard, wet dog | |
| Brett (reds only) | band-aid, horse, sweaty saddle | |
| Volatile acidity | vinegar | |
| Oxidized | bruised apple | color one hue level browner (scored hue follows) |
| Cooked | stewed fruit | |

Left Sancerre healthy, right oxidized (`?preview=glass&wine=sancerre&fault=oxidized`); below, the nose after a swirl and two sniffs: a healthy Sancerre, a corked Sancerre, and a Rioja with brett.

![Sancerre healthy and oxidized](assets/2026-09-29-oxidized-sancerre.webp)

![Nose tokens: healthy Sancerre, corked Sancerre, Rioja with brett](assets/2026-09-29-corked-nose.webp)

**Allow lists, confirmed by Andrew (2026-09-29).** A fault is never applied where it is the style:

- Sancerre and Champagne: cork taint, volatile acidity, oxidized, cooked.
- Rioja Gran Reserva: cork taint, brett, volatile acidity, cooked. Not oxidized, since oxidative development is part of a traditional Gran Reserva.
- Tawny 10: cork taint and volatile acidity only. Oxidation and a baked character are its style, and fortification stops brett.

To try one: add `&fault=cork-taint` (or `brett`, `volatile-acidity`, `oxidized`, `cooked`, `none`) to a round link.

**Fault photos (Andrew approved the batch, 2026-09-29).** Eight Wikimedia Commons images, picked by rendering each candidate as a 40 px token: an adhesive bandage on a hand (band-aid), a horse's head, a western saddle (sweaty saddle), a wet dog, corrugated cardboard (wet cardboard), a glass cruet (vinegar, public domain), a rotten apple (bruised apple) and stewed pears (stewed fruit). Two first choices were dropped because Commons names no author for them (an infused-vinegar bottle and a bowl of compote). Unlike most tokens they are full-scene crops rather than cutouts on white, as forest, grass and mud already are; the cutouts were hand-made masks. Credits are in `src/data/images.json` and on the Photo credits screen.

## Andrew's second iPhone pass (2026-09-29, production) and what changed

| Note | Change |
|---|---|
| Enabling motion should make the current pose the zero point | Fixed (`2c44946`): calibration accepted only a phone within 50° of upright, so at reading angle it kept retrying and measured tilt from vertical. Any pose short of lying flat now calibrates, and the nose gesture is measured from it too |
| Tilting the phone tilted the glass the opposite way | Fixed (`bc1acfb`): roll was passed through with the wrong sign, so the glass leaned right when the phone (or the slider) went left. Pitch was already right |
| No momentum after a swirl | Fixed (`831dc85`): the orbit's speed died in under a second. It now slows over 2-3 s and circles at least once more before settling |
| Fast drags on the tongue flashed black | Not fixed. The tap highlight was turned off (`b6778cb`) on the theory that iOS painted it over the tongue; the flash persisted on 2026-10-01, so that was not the cause, or not the only one. Diagnostics added in the fourth pass (below) |
| No tannin visible on the Rioja; the tongue hard to read | Fixed (`6d39b38`): grit was 1 px dots in the tongue's own colour. Every cue is now sized for a phone and scaled by level (flecks, dry haze and a scraped streak for tannin; bigger droplets, heat and glints), and the tongue is tongue-shaped. A new tutorial step shows each cue low, medium and high |
| Too much light effect on the glass | Softened (`140d510`): glass reflections and highlights about a third weaker. AgX kept on reds, per Andrew |
| The page text should be funny or wine-related, changing by round | Done (`692e721`): a page of Poe's "The Cask of Amontillado" (1846, public domain) or an original 1893 wine almanac, with Easter eggs; The Wine Bible is under copyright |
| Look lightens too much of the wine; intensity should read at the centre; colour judged by tilting | Rebuilt (`b598ac1`), Andrew's option "look down into the glass": holding Look shows the glass from straight above over the page. The middle is anchored to the wine's calibrated depth of colour at any tilt; tilting spreads the wine and widens its thin edge, which shows the rim hue |

Four wines from above (Sancerre, Rioja, Tawny, Champagne), at 0°, 45° and 60° of tilt:

![Look from above, four wines at three tilts](assets/2026-09-29-look-from-above.webp)

The tongue mid-drag on the Rioja, and the new tutorial key:

![Rioja tongue mid-drag, and the tongue key](assets/2026-09-29-tongue.webp)

## Andrew's third iPhone pass (2026-10-01, production)

"It looks really good on my phone." His notes and the changes:

| Note | Change |
|---|---|
| Tilt needs a bit less phone movement, but still a real tilt | The glass tilts 1.5x the phone (`d24f68a`): 30 degrees of phone gives 45 of glass, full tilt at about 47 |
| "Rotate your phone to portrait" appears at full tilt | iOS rotates the page to landscape once the phone rolls past about 45 degrees, and Safari cannot lock orientation from a web page. The tilt gain keeps a full glass tilt short of that; Portrait Orientation Lock in Control Center stops it completely |
| Manual Swirl straightened the glass, then snapped it back to the slider's tilt | Each gesture button now leaves the glass upright (`db00683`) |
| The glass outline is too faint when looking down into it | Outer silhouette, wall band and lip edge drawn (`4da1497`); superseded in the fourth pass, because tilted it read as two crossing circles |
| The tongue could be a bit bigger | 210 px instead of 170 (`c1bdeaa`); the back/sides/tip layout he likes is unchanged |

## Andrew's fourth iPhone pass (2026-10-01, production)

| Note | Change |
|---|---|
| The screen still flashes black when dragging across the tannin | Root cause not found; diagnostics instead of a second guess (`4bbae5e`). `?probe=glass-hidden` hides the WebGL glass while the tongue is up; `?probe=tongue-1x` draws the tongue at 1x. The event log now records glass and tongue frame stalls, tongue canvas resizes, and page scroll, resize and zoom |
| Looking down, the glass is two circles, especially tilted, with no clear outline | Fixed (`04fe4f7`): one outline around everything the glass covers from above (bowl, stem, foot), glass-grey inside, with the rim as a lighter ring within it. The rim stays inside the outline at any tilt (tested at 30, 45 and 60 degrees) |

## Still open for Andrew

1. **Flash on the tongue:** run the three links (plain, `probe=glass-hidden`, `probe=tongue-1x`) and say which still flash; export the log from a plain run that flashed.
2. **Tone mapping (decided; Andrew reconfirmed AgX on reds 2026-09-29, for the reds' vibrancy):** tried 2026-09-29. Compare on the phone by adding `&tone=agx`, `&tone=neutral` or `&tone=aces` to the preview link.

   ![Rows: none, AgX, Khronos Neutral, ACES Filmic](assets/2026-09-29-tone-mapping.webp)

   AgX and ACES both wash the whites out (Sancerre loses its lemon, Champagne goes nearly colorless) and flatten the studio, while making the reds richer. They are made for scenes lit in true high dynamic range; these shaders were tuned without a tone map. Khronos Neutral keeps hue and the whites and only softens the brightest highlights, a small change. Recommendation: stay with none, or Neutral if it looks better on the device; not AgX, since white hue and intensity are what the round asks you to judge.

   **Decision (Andrew, 2026-09-29): a curve per wine type.** Reds use AgX, whites none, applied to the wine only, so the glass and studio are identical for every wine and never hint at the color. Whites are pixel-identical to before; the reds get softer gradients and a less harsh core:

   ![Rioja and Tawny, untoned vs AgX on the wine only, at rest and in Look](assets/2026-09-29-reds-agx.webp)

   `?tone=none|agx|neutral|aces` still forces one curve on every wine for comparison.
3. **Residual sugar:** the ranges in [`2026-09-25-residual-sugar-ranges.md`](2026-09-25-residual-sugar-ranges.md) still need a spot-check.
