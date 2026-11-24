import type { GlassShape } from '../../data/types';

type Profile = readonly (readonly [number, number])[];

const SHAPES: Partial<Record<GlassShape, { profile: Profile; fillHeight: number }>> = {
  standard: {
    profile: [
      [0.097, 0.001], [0.099, 0.015], [0.104, 0.028], [0.116, 0.0382],
      [0.136, 0.0442], [0.158, 0.0462], [0.174, 0.0452],
      [0.196, 0.0412], [0.218, 0.0377],
    ],
    fillHeight: 0.149,
  },
  flute: {
    profile: [
      [0.092, 0.001], [0.094, 0.0102], [0.101, 0.0182],
      [0.118, 0.0222], [0.145, 0.0252], [0.175, 0.0262],
      [0.198, 0.0256], [0.227, 0.0240], [0.2314, 0.0239],
    ],
    fillHeight: 0.165,
  },
  port: {
    profile: [
      [0.064, 0.001], [0.066, 0.0132], [0.071, 0.0252],
      [0.090, 0.0342], [0.120, 0.0382], [0.143, 0.0367],
      [0.162, 0.0312], [0.170, 0.0277], [0.172, 0.0276],
    ],
    fillHeight: 0.094,
  },
};

const SEGMENTS = 96;
const BODY_RINGS = 48;
const SURFACE_RINGS = 8;
const MENISCUS_DEPTH = 0.001;
/** The wine sits this fraction of the glass's inner radius in from the wall. */
export const WALL_INSET = 0.985;
/** Height of the moving crest at full swirl: the wine visibly climbs the wall. */
const SWIRL_CREST_METRES = 0.016;

function shapeConfig(shape: GlassShape) {
  const config = SHAPES[shape];
  if (!config) throw new Error(`No wine geometry for ${shape} glass`);
  return config;
}

function radiusAt(height: number, profile: Profile): number {
  if (height <= profile[0]![0]) return profile[0]![1];
  for (let i = 1; i < profile.length; i++) {
    const [y1, r1] = profile[i]!;
    if (height <= y1) {
      const [y0, r0] = profile[i - 1]!;
      const [yp, rp] = profile[Math.max(0, i - 2)]!;
      const [yn, rn] = profile[Math.min(profile.length - 1, i + 1)]!;
      const m0 = i === 1 ? (r1 - r0) / (y1 - y0) : (r1 - rp) / (y1 - yp);
      const m1 = i === profile.length - 1 ? (r1 - r0) / (y1 - y0) : (rn - r0) / (yn - y0);
      const t = (height - y0) / (y1 - y0);
      const t2 = t * t;
      const t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * r0 + (t3 - 2 * t2 + t) * (y1 - y0) * m0
        + (-2 * t3 + 3 * t2) * r1 + (t3 - t2) * (y1 - y0) * m1;
    }
  }
  return profile[profile.length - 1]![1];
}

export function innerRadiusAt(height: number, shape: GlassShape = 'standard'): number {
  return radiusAt(height, shapeConfig(shape).profile);
}

/**
 * The wine's inner radius (wall inset applied) at `samples` evenly spaced heights from the bowl bottom to the lip,
 * for the top-down Look view, which marches rays through this table on the GPU.
 */
export function wineProfileTable(shape: GlassShape = 'standard', samples = 64) {
  const { profile } = shapeConfig(shape);
  const bottom = profile[0]![0], top = profile[profile.length - 1]![0];
  const radii = new Float32Array(samples);
  for (let i = 0; i < samples; i++) radii[i] = radiusAt(bottom + (top - bottom) * i / (samples - 1), profile) * WALL_INSET;
  return { bottom, top, radii };
}

export function wineGeometryConfig(shape: GlassShape = 'standard') {
  const { profile, fillHeight } = shapeConfig(shape);
  return { bottomHeight: profile[0]![0], fillHeight, surfaceRadius: radiusAt(fillHeight, profile) * WALL_INSET };
}

function surfaceHeight(theta: number, roll: number, pitch: number, profile: Profile, fillHeight: number): number {
  const target = fillHeight * Math.cos(roll) * Math.cos(pitch);
  let low = profile[0]![0];
  let high = profile[profile.length - 1]![0];
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    const radius = radiusAt(mid, profile) * WALL_INSET;
    const worldHeight = (mid * Math.cos(roll) + radius * Math.cos(theta) * Math.sin(roll)) * Math.cos(pitch)
      - radius * Math.sin(theta) * Math.sin(pitch);
    if (worldHeight < target) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

const BODY_VERTICES = SEGMENTS * (BODY_RINGS + 1);
const SURFACE_VERTICES = 1 + SURFACE_RINGS * SEGMENTS;
const SLOPE_STEP = 1e-4;

/** Positions and body normals are rewritten in place every tilt or swirl frame; the topology never changes. */
export interface WineMesh {
  body: Float32Array;
  bodyNormals: Float32Array;
  bodyIndices: Uint32Array;
  surface: Float32Array;
  surfaceIndices: Uint32Array;
  rim: Float32Array;
}

function bodyIndices(): Uint32Array {
  const indices = new Uint32Array(SEGMENTS * BODY_RINGS * 6);
  let k = 0;
  for (let side = 0; side < SEGMENTS; side++) {
    const nextSide = (side + 1) % SEGMENTS;
    for (let ring = 0; ring < BODY_RINGS; ring++) {
      const a = side * (BODY_RINGS + 1) + ring;
      const b = nextSide * (BODY_RINGS + 1) + ring;
      indices.set([a, a + 1, b, b, a + 1, b + 1], k);
      k += 6;
    }
  }
  return indices;
}

function surfaceIndices(): Uint32Array {
  const indices = new Uint32Array(SEGMENTS * (3 + (SURFACE_RINGS - 1) * 6));
  let k = 0;
  for (let ring = 1; ring <= SURFACE_RINGS; ring++) {
    for (let side = 0; side < SEGMENTS; side++) {
      if (ring === 1) {
        indices.set([0, 1 + (side + 1) % SEGMENTS, 1 + side], k);
        k += 3;
      } else {
        const inner = 1 + (ring - 2) * SEGMENTS + side;
        const innerNext = 1 + (ring - 2) * SEGMENTS + (side + 1) % SEGMENTS;
        const outer = 1 + (ring - 1) * SEGMENTS + side;
        const outerNext = 1 + (ring - 1) * SEGMENTS + (side + 1) % SEGMENTS;
        indices.set([inner, innerNext, outer, innerNext, outerNext, outer], k);
        k += 6;
      }
    }
  }
  return indices;
}

let sharedIndices: { body: Uint32Array; surface: Uint32Array } | undefined;

export function createWineMesh(): WineMesh {
  sharedIndices ??= { body: bodyIndices(), surface: surfaceIndices() };
  return {
    body: new Float32Array(BODY_VERTICES * 3),
    bodyNormals: new Float32Array(BODY_VERTICES * 3),
    bodyIndices: sharedIndices.body,
    surface: new Float32Array(SURFACE_VERTICES * 3),
    surfaceIndices: sharedIndices.surface,
    rim: new Float32Array(SEGMENTS * 3),
  };
}

const tops = new Float64Array(SEGMENTS);
const topRadii = new Float64Array(SEGMENTS);

/**
 * Writes the wine for one pose into `mesh`. Each rim height is solved once per angle (the surface rings reuse
 * it), and the body is a surface of revolution, so its outward normal comes from the profile slope instead of
 * averaging faces.
 */
export function updateWineMesh(mesh: WineMesh, roll: number, shape: GlassShape = 'standard', pitch = 0, waveAmp = 0, phase = 0) {
  const { profile, fillHeight } = shapeConfig(shape);
  const base = profile[0]![0];
  const wave = Math.max(0, Math.min(1, waveAmp)) * SWIRL_CREST_METRES;
  for (let side = 0; side < SEGMENTS; side++) {
    const theta = side * 2 * Math.PI / SEGMENTS;
    tops[side] = surfaceHeight(theta, roll, pitch, profile, fillHeight)
      + wave * (Math.sin(theta + phase) + 0.25 * Math.sin(2 * theta - phase));
    topRadii[side] = radiusAt(tops[side]!, profile) * WALL_INSET;
  }

  let v = 0;
  for (let side = 0; side < SEGMENTS; side++) {
    const theta = side * 2 * Math.PI / SEGMENTS;
    const cos = Math.cos(theta), sin = Math.sin(theta);
    const top = tops[side]!;
    for (let ring = 0; ring <= BODY_RINGS; ring++, v += 3) {
      const y = base + (top - base) * ring / BODY_RINGS;
      const radius = radiusAt(y, profile) * WALL_INSET;
      mesh.body[v] = radius * cos;
      mesh.body[v + 1] = y;
      mesh.body[v + 2] = radius * sin;
      const below = Math.max(base, y - SLOPE_STEP); // radiusAt clamps below the profile, so go one-sided there
      const slope = (radiusAt(y + SLOPE_STEP, profile) - radiusAt(below, profile)) * WALL_INSET / (y + SLOPE_STEP - below);
      const length = Math.hypot(1, slope);
      mesh.bodyNormals[v] = cos / length;
      mesh.bodyNormals[v + 1] = -slope / length;
      mesh.bodyNormals[v + 2] = sin / length;
    }
    mesh.rim[side * 3] = topRadii[side]! * cos;
    mesh.rim[side * 3 + 1] = top;
    mesh.rim[side * 3 + 2] = topRadii[side]! * sin;
  }

  mesh.surface[0] = 0;
  mesh.surface[1] = fillHeight - MENISCUS_DEPTH;
  mesh.surface[2] = 0;
  let s = 3;
  for (let ring = 1; ring <= SURFACE_RINGS; ring++) {
    const ratio = ring / SURFACE_RINGS;
    for (let side = 0; side < SEGMENTS; side++, s += 3) {
      const theta = side * 2 * Math.PI / SEGMENTS;
      const radius = topRadii[side]! * ratio;
      mesh.surface[s] = radius * Math.cos(theta);
      mesh.surface[s + 1] = fillHeight + (tops[side]! - fillHeight) * ratio - MENISCUS_DEPTH * (1 - ratio ** 8);
      mesh.surface[s + 2] = radius * Math.sin(theta);
    }
  }
}

export function buildWineGeometry(roll: number, shape: GlassShape = 'standard', pitch = 0, waveAmp = 0, phase = 0): WineMesh {
  const mesh = createWineMesh();
  updateWineMesh(mesh, roll, shape, pitch, waveAmp, phase);
  return mesh;
}
