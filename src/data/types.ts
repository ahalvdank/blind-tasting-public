export type WineColor = 'white' | 'rose' | 'red';
export type Style = 'still' | 'sparkling' | 'fortified';
export type GlassShape = 'standard' | 'flute' | 'copita' | 'port';
export type Stage = 'primary' | 'secondary' | 'tertiary';
export type Prevalence = 'common' | 'occasional';
export type AromaList = 'white' | 'red';
export type Carbonation = 'NA' | 'flat' | 'spritzy' | 'lively';
export type Quality = 'poor' | 'good' | 'outstanding';
export type Readiness = 'drinkNow' | 'couldAge' | 'needsAging' | 'tired';

export interface Family { id: string; name: string }
export interface Placement { list: AromaList; family: string; category: string; stage: Stage }
export interface Descriptor { id: string; name: string; group: string; placements: Placement[] }
export interface Category { id: string; name: string; family: string; lists: AromaList[]; cluster: string[] }
export interface Taxonomy { families: Family[]; categories: Category[]; descriptors: Descriptor[] }

export type WineGroup = 'sparkling' | 'white' | 'red' | 'fortified';
export interface WineLocation { country: string; regions: string[] }
export interface WineOption { id: string; name: string; group: WineGroup; locations: WineLocation[] }
export interface Country { id: string; name: string }
export interface Region { id: string; name: string; country: string; parent?: string }
export interface AnswerSpace { wines: WineOption[]; countries: Country[]; regions: Region[] }

export interface Ordinal { level: number; mod?: '+' | '-' }
export interface ProfileAroma { descriptor: string; prevalence: Prevalence; stage: Stage; fromAge?: number; driedForm?: string }
export interface WineProfile {
  id: string;
  answer: { wine: string; country: string; region: string };
  style: Style; color: WineColor; glass: GlassShape;
  vintage: { range: [number, number] } | { nv: true; apparentAge: [number, number] };
  appearance: { hue: number; intensity: number; hueAgeRate: number; intensityAgeRate: number };
  aromaIntensity: Ordinal;
  aromas: ProfileAroma[];
  structure: {
    carbonation: Carbonation; dryness: Ordinal; acidity: Ordinal; tannin: Ordinal | null; body: Ordinal;
    abvTenths: [number, number]; residualSugarTenthsGPerL: [number, number]; finishSec: number;
  };
  aging: { peak: [number, number]; tertiaryFrom: number; tanninSoftensAfter?: number; tanninSoftening?: number };
  /** Faults this wine may carry (every fault fitting its list when absent). Leave out any fault that is its style. */
  faultsAllowed?: string[];
}
/** `masked`: a fault has pushed this fruit aroma down one intensity level (spec §6.3). */
export interface InstanceAroma { descriptor: string; prevalence: Prevalence; stage: Stage; masked?: true }
export interface WineInstance {
  profileId: string; seed: number;
  answer: WineProfile['answer']; style: Style; color: WineColor; glass: GlassShape; list: AromaList;
  vintage: number | 'NV'; ageYears: number;
  appearance: { hueValue: number; rimHueValue: number; intensityValue: number; huePos: number; intensityPos: number };
  aromaIntensityPos: number;
  aromas: InstanceAroma[]; // prominence order
  structure: {
    carbonation: Carbonation; drynessPos: number; acidityPos: number; tanninPos: number | null;
    bodyPos: number; alcoholPos: number; abvTenths: number; residualSugarTenthsGPerL: number; finishSec: number;
  };
  healthy: boolean; faultId: string | null; quality: Quality; qualityReason: string; readiness: Readiness;
}
