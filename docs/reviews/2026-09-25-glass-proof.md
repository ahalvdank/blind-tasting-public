# M1 single-glass visual proof

**Proof status:** WebGL smoke, visible-color, deterministic geometry, four-wine switching, and FPS-instrumentation tests pass in simulated iPhone WebKit. Andrew has not visually approved the result. The current live scene is a four-wine comparison, with physical-iPhone color and frame-rate review still open.

## Visual direction

![Generated Sancerre lighting concept](assets/sancerre-lighting-concept.png)

This image was made with the built-in image-generation tool on 2026-09-25 as a **lighting and material concept**. It shows the intended clear rim, natural meniscus, depth-dependent pale wine, restrained reflections, neutral background, and full glass silhouette. Its color is not a calibrated Sancerre reference. The game glass must be a live 3D asset with a separately animated wine volume.

**Generation prompt:** “Photorealistic studio product photograph, reference-only art direction for a mobile blind-wine-tasting app. One physically plausible clear, thin-walled standard stemmed wine glass, entire bowl, stem, and foot visible, holding a modest pour of young Sancerre white wine. The wine is pale lemon yellow with a slight greenish cast, translucent and noticeably deeper in color through the thick center than near the thin edge; visible natural meniscus and surface ellipse. Clear glass rim with realistic refraction, restrained broad softbox reflections, subtle floor shadow. Near-white neutral seamless backdrop and neutral daylight-balanced lighting; camera at a slightly elevated three-quarter front view, approximately portrait-lens perspective. Quiet high-end tasting-room photography, fine real material detail, no CGI plastic look. No text, labels, tasting card, hands, props, decorative graphics, extra glasses, splashes, or exaggerated color. This is a visual lighting/material reference, not a calibrated wine-color source.”

## Real-photo comparison candidates

- [Neutral-background white-wine glass photograph by Cup of Couple](https://www.pexels.com/photo/person-holding-a-wine-glass-with-wine-8472748/): bowl refraction and a pale rim. It is generic white wine.
- [Domaine Sautereau Sancerre Blanc](https://www.sancerre-sautereau.com/en/vins/sancerre-white/): producer description of the wine color.
- [Red wine glass photograph by André Karwath](https://commons.wikimedia.org/wiki/File:Red_Wine_Glass.jpg): darker core and transmitting red edge.
- [Champagne surface photograph by Rémi Mathis](https://commons.wikimedia.org/wiki/File:Glass_of_champagne_-_bubbles.jpg): bubbles and surface ellipse, seen from above.
- [10-year Tawny Port photograph by Agne27](https://commons.wikimedia.org/wiki/File:10_yr_Tawny_port.jpg): tawny translucency and depth; ambient white balance is uncertain.

These are visual comparison candidates, not downloaded game assets or calibrated color samples. Device review will record the actual iPhone model, browser, Night Shift and True Tone settings, fps, and observed differences in rim, core, meniscus, reflections, and glass shape.

## Live proof construction

- Blender 5.2.2 LTS exports separate standard, flute, and Port GLBs from `scripts/build-glass.py`. The standard glass is 219 mm tall, with a 94 mm maximum bowl diameter, 77 mm opening, and approximately 0.8 mm wall; each model has named Bowl, Stem, and Foot meshes.
- Three.js 0.186.1 loads the GLB. A separate volume and surface solve against the tilted bowl's inner profile; the liquid plane stays world-level and within the bowl through 45° in pure geometry tests. The whole GLB rotates about a stem-grip pivot. A failing face-orientation test exposed inward-facing wine triangles; the wall and top now face the camera correctly.
- Wine color comes from the seeded instance's hue, age-shifted rim hue, intensity, and Beer–Lambert path in linear RGB. The body darkens through the deeper center; the surface has a shallow concave meniscus. Champagne adds seeded bubble streams. The white-wine target is informed by [Domaine Sautereau's Sancerre appearance note](https://www.sancerre-sautereau.com/en/vins/sancerre-white/), not by generated imagery.
- `scripts/render-glass-lightmaps.py` renders the three exact meshes in Blender Cycles under neutral studio lights. The live WebGL bowl uses these renders as reflection textures on the moving GLB mesh, with a separate translucent wine volume and surface. The stem uses an image-generated empty-glass texture for optical variation; the foot draws a dark refracted edge, an inner highlight and stem-base rings from its own radius (a projected photo smeared into streaks across the flat disc, 2026-09-28). The stills never replace live geometry or liquid motion. `wine-photo-atlas.png` and `empty-glass-atlas.png` were generated with the built-in image-generation tool on 2026-09-25 as four-wine and empty-glass neutral-light contact sheets. The [Poly Haven Studio Small 04 1K HDRI](https://polyhaven.com/a/studio_small_04) (Greg Zaal, CC0) lights the physical stem and foot.
- The phone proof caps device pixel ratio at 1.5 and emits five-second FPS samples to the event log, `canvas[data-fps]`, and a visible proof readout. Since Task 2 the tasting round uses this same renderer (`GlassCanvas`); the preview route adds only the four-wine switcher and readout. Stem and foot no longer use transmission (2026-09-28): invisible at their 18% opacity, and it cost a second full-scene render every frame.

## Current captures and open defects

| Wine | Rest | 25° tilt |
| --- | --- | --- |
| Sancerre | ![Sancerre rest](assets/sancerre-rest.png) | ![Sancerre tilt](assets/sancerre-tilt.png) |
| Rioja Gran Reserva | ![Rioja rest](assets/rioja-gran-reserva-rest.png) | ![Rioja tilt](assets/rioja-gran-reserva-tilt.png) |
| Champagne NV | ![Champagne rest](assets/champagne-nv-rest.png) | ![Champagne tilt](assets/champagne-nv-tilt.png) |
| 10-Year Tawny Port | ![Tawny rest](assets/tawny-10-rest.png) | ![Tawny tilt](assets/tawny-10-tilt.png) |

These captures use simulated iPhone 15 WebKit at 390 CSS px wide. Each seeded wine sampled 59 fps at rest in one run. That cannot prove the physical-iPhone ≥50 fps guardrail. The glass rotates and the liquid stays contained and approximately level. The wine and foot still look more uniform than the photographic references, especially the red-wine surfaces. Andrew requested one review of all four only after the visual work is as strong as possible. Physical iPhone review remains open; record the visible FPS readout, color, meniscus, rim, and reflected detail under the previously reported True Tone-on, Night Shift-off setting.
