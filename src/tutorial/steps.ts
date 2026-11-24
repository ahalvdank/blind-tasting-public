/** What the player does to complete a step; checked against counts taken when the step began. */
export type TutorialAction = 'look' | 'swirl' | 'nose' | 'sip' | 'drag' | 'sheet';

export interface TutorialProgress { looks: number; swirls: number; sniffs: number; sips: number; drags: number; view: 'glass' | 'sheet' }

export interface TutorialStep { id: string; title: string; body: string; action?: TutorialAction; tryIt?: string; visual?: 'tongue-key' }

/** A red with tannin, legs, a bricking rim and aromas in all three stages shows every cue. */
export const TUTORIAL_WINE = 'rioja-gran-reserva';
export const TUTORIAL_SEED = 7;

// The copy describes the cues exactly as the round implements them (src/glass/cues.ts, draw/palate.ts,
// round/reveal): change one, change the other.
export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'hold', title: 'Hold it like a glass',
    body: 'Tilting your phone tilts the glass. Without motion, Manual controls below the buttons do the same.',
  },
  {
    id: 'look', title: 'Look: color', action: 'look', tryIt: 'Press and hold Hold to inspect color.',
    body: 'You look straight down into the glass over a printed page. Tilt the phone to spread the wine: the thin edge shows its hue, moving from purple toward brick and brown as a wine ages. Judge intensity in the middle, by how easily you can read the print through it.',
  },
  {
    id: 'swirl', title: 'Swirl: legs and body', action: 'swirl', tryIt: 'Swirl the phone in small circles, or tap Swirl.',
    body: 'Legs run down the glass afterwards. More legs, running slower and lasting longer, mean more alcohol or sugar. A fuller-bodied wine swirls and settles more slowly.',
  },
  {
    id: 'nose', title: 'Nose: aromas', action: 'nose', tryIt: 'Bring the glass to your nose, or tap Bring to nose.',
    body: 'Each sniff sharpens what the swirls have opened: first a hint at the category, then a photo of the aroma, then it fades. Press a faded photo to see it again. Bigger photos mean more intense aromas.',
  },
  {
    id: 'stages', title: 'More swirls, more aromas',
    body: 'The second swirl opens secondary aromas, like vanilla or toast; the third opens tertiary ones, like dried fruit, nuts or caramel. Sniffing again and finding nothing new is a clue too.',
  },
  {
    id: 'faults', title: 'Faults',
    body: 'Some wines are faulty. The fault comes through first, ahead of the wine\'s own aromas, and the fruit shrinks and dulls. Wet cardboard or wet dog is cork taint; band-aid, horse or sweaty saddle is brett (reds only); vinegar is volatile acidity; bruised apple is oxidation, and the color turns browner; stewed fruit is heat damage. Mark Healthy No: a faulty wine\'s quality is Poor.',
  },
  {
    id: 'sip', title: 'Taste', action: 'sip', tryIt: 'Tip the glass toward you and hold it, or tap Sip.',
    body: 'The tongue appears over the glass for a few seconds after a sip.',
  },
  {
    id: 'tongue', title: 'The tongue', action: 'drag', tryIt: 'Drag your finger across the tongue.',
    body: 'Dark grit, a dry pale streak where you drag, and a marker that lags behind your finger are tannin. Droplets at the sides are acidity. Heat rising off the back is alcohol. Gold glints at the tip are sweetness; popping dots, bubbles.',
  },
  {
    id: 'tongue-key', title: 'Reading the tongue', visual: 'tongue-key',
    body: 'Every cue grows with its level. Compare what you saw with this key: for tannin, the open ring is your finger and the marker lags further behind it the more tannic the wine.',
  },
  {
    id: 'conclude', title: 'Finish and conclusions',
    body: 'Count how many seconds the tongue stays lit after a sip: that is the finish. A long finish (9 seconds or more) with aromas beyond the primary stage is outstanding quality; a short one (under 5) with only primary aromas is poor; anything between is good. For readiness, look for a bricking rim, tertiary aromas and softened tannin.',
  },
  {
    id: 'sheet', title: 'Record your call', action: 'sheet', tryIt: 'Tap Show sheet.',
    body: 'The sheet is where you answer. The mini glass keeps moving with your phone while you fill it in; tap it to go back to the full glass.',
  },
];

export function actionDone(action: TutorialAction, start: TutorialProgress, now: TutorialProgress): boolean {
  switch (action) {
    case 'look': return now.looks > start.looks;
    case 'swirl': return now.swirls > start.swirls;
    case 'nose': return now.sniffs > start.sniffs;
    case 'sip': return now.sips > start.sips;
    case 'drag': return now.drags > start.drags;
    case 'sheet': return now.view === 'sheet';
  }
}
