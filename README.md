# Blind Tasting

Part of [portfolio.kellidoscope.com](https://portfolio.kellidoscope.com).

An iPhone practice round for the Wine Professional Level III deductive tasting exam. Look at a simulated glass, swirl, nose, and sip with phone motion or on-screen controls, then fill in the tasting sheet. The report explains each point of the practice score. M1 has four wines: Sancerre, Rioja Gran Reserva, non-vintage Champagne, and 10-year tawny Port.

## How this was built

I was the architect, product manager and engineering team lead. I wrote code, and AI coding agents acted like my staff engineers and force multipliers. The live app is at https://blindtaste.kellidoscope.com.

## Run locally

Use Node 24 and npm 11.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Add `?manual=1` to use the controls without motion permission, or `?debug=1` to show sensor values, trace recording, event logs, and the cue check. Manual controls remain available during sensor rounds. Motion sensing on a real iPhone needs HTTPS or localhost.

Run `npm test` for the unit and component suite, `npm run e2e` for the Playwright WebKit iPhone suite, and `npm run build` for the TypeScript check and production files in `dist/`. The report has 24 automatically scored points and one separate point for self-graded comments.

## How aroma reveal works

Swirls determine which aroma stages can appear. Sniffs determine how clearly each open aroma appears. There is no account, XP, or score cost for using the manual controls.

| Completed swirls | Aromas available to a sniff |
|---|---|
| 0 | One prominent common primary appears only as its generic category cue. A wine with Muted aroma intensity shows nothing. |
| 1 | Remaining primaries |
| 2 | Secondaries |
| 3 | Tertiaries |

Each sniff moves open aromas through hidden → generic category cue → specific photo → muted. The generic stage shows one abstract color cue per open category, never a descriptor photo. Occasional aromas start one sniff later than common aromas in the same stage. The glass shows images without aroma names; the sheet uses text without pictures. Repeated sniffing and the absence of new aromas are both clues.

A muted photo can be inspected again without another sniff: press and hold it, hover it with a mouse, or focus it with the keyboard. Re-checking does not change the gesture counts.

## Glass, palate, and sheet controls

New players get a guided tutorial on Home: a practice round on Rioja Gran Reserva that explains each cue and waits for you to try it (hold Look, swirl, nose, sip, drag the tongue, open the sheet). It can be skipped, and replayed from Home afterwards.


- **Look.** Press and hold **Hold to inspect color** (or hold Space/Enter on it) to bring the glass over a printed card; drag sideways while holding to slide the glass across the card. The card disappears when you let go.
- **Swirl.** A swirl moves the wine and leaves legs on the bowl. Their count, speed, and lifetime come from the wine's alcohol and residual sugar, and they drain away so an untouched glass returns to a clean wall.
- **Palate.** After a sip, drag across the tongue. Tannin adds grit and makes the marker lag behind your finger; a white with no tannin follows exactly.
- **Sheet.** **Show sheet**, at the bottom of the glass view, docks a live mini glass above the scrolling sheet. Tap it to return to the full glass; your answers and scroll position are kept. Motion gestures count only in the full glass view.

## Starting gesture settings

These are the current values from [`GESTURE_CONFIG`](src/gestures/config.ts). They are starting thresholds, pending real iPhone traces.

| Gesture | Current rule | Confidence |
|---|---|---|
| Tilt | Gravity-based roll; 80 ms smoothing; clamp at ±70°. | High |
| Swirl | Horizontal acceleration ≥ 1.5 m/s²; at least two turns in one direction within 2.5 s; bout ends after 0.5 s of stillness. | Medium |
| Nose | Forward acceleration > 2 m/s² and peak speed > 0.25 m/s, then braking and at least 0.6 s still, while roughly upright. | Low |
| Sip | Top edge tips at least 50° toward the user and stays there for 0.8 s. | High |

A gap over 250 ms resets partial gesture state. If the nose gesture misses too often on real traces, first try an upright forward push followed by a still hold. If that still misses, use a hold-to-sniff control during the nose motion. For now, **Bring to nose** is the always-available manual control.

## Deploy and check on a phone

The static site is built with `npm run build` and served from `dist/`. For Vercel, import `ahalvdank/blind-tasting` with the Vite preset, that build command, and `dist` as the output directory. Keep preview deployment protection on. Install the HTTPS preview from Safari using **Share → Add to Home Screen**.

Follow [`docs/device-checklist.md`](docs/device-checklist.md) in both Safari and the installed app. The first trace sessions establish the baseline for gesture detection. Targets on held-out traces are at least 90% for swirl, 80% for nose, and 95% for sip. Ordinary handling should cause at most one false reveal per round, and a first attempt should fit within six minutes. Use the local debug log and exported traces to measure detections, misses, frame rate, and errors. The app sends no remote telemetry.

The aroma photos (49 from Wikimedia Commons, plus a project-rendered yeast token) are provisional. Their credits are in the app, and [`docs/photo-quality-backlog.md`](docs/photo-quality-backlog.md) records the planned art pass.
