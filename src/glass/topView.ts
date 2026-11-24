/**
 * Optics for the top-down Look view (Andrew, 2026-09-29: "look down into the glass" over the printed page, the way
 * a taster tilts a glass over white paper). A vertical ray is followed through the tilted bowl; the wine it crosses
 * tints the page below by Beer-Lambert absorption. The fragment shader in render/topViewMaterial.ts mirrors these
 * functions line for line, so they are the tested reference for it.
 *
 * All vectors here are in the glass's own frame (y up the stem axis, metres), where the wine is the part of the
 * bowl below the surface plane.
 */
export interface V3 { x: number; y: number; z: number }
export interface ProfileTable { bottom: number; top: number; radii: Float32Array }
export interface Plane { normal: V3; offset: number }

const dot = (a: V3, b: V3) => a.x * b.x + a.y * b.y + a.z * b.z;
const along = (o: V3, d: V3, t: number): V3 => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t });

/** The wine's inner radius at height `y`, linearly interpolated from the table; outside the bowl, -1. */
export function radiusAt(table: ProfileTable, y: number): number {
  if (y < table.bottom || y > table.top) return -1;
  const f = (y - table.bottom) / (table.top - table.bottom) * (table.radii.length - 1);
  const i = Math.min(table.radii.length - 2, Math.floor(f));
  return table.radii[i]! + (table.radii[i + 1]! - table.radii[i]!) * (f - i);
}

/**
 * The wine surface for a glass at `roll`/`pitch`: world up expressed in the glass frame, through the axis at the
 * fill height. The same plane the side view's mesh uses (wineGeometry's surfaceHeight).
 */
export function surfacePlane(fillHeight: number, roll: number, pitch: number): Plane {
  const normal = { x: Math.sin(roll) * Math.cos(pitch), y: Math.cos(roll) * Math.cos(pitch), z: -Math.sin(pitch) };
  return { normal, offset: fillHeight * normal.y };
}

export function insideWine(table: ProfileTable, surface: Plane, p: V3): boolean {
  const r = radiusAt(table, p.y);
  return r >= 0 && Math.hypot(p.x, p.z) <= r && dot(surface.normal, p) <= surface.offset;
}

const COARSE_STEPS = 40, REFINE_STEPS = 10;

/**
 * Length of `origin + t * dir` (dir a unit vector, t in [0, maxT]) that lies in the wine. The ray is first clipped
 * to the bowl's height range. Where it crosses the wine surface inside the bowl (almost always, looking down), that
 * crossing is the exact entry, which keeps the thin layer at the rim accurate; otherwise coarse samples find the
 * entry. Bisection then pins down the exit. Every M1 bowl's wine is convex enough that a ray crosses it once.
 */
export function pathThroughWine(table: ProfileTable, surface: Plane, origin: V3, dir: V3, maxT: number): number {
  let t0 = 0, t1 = maxT;
  if (Math.abs(dir.y) > 1e-9) {
    const a = (table.bottom - origin.y) / dir.y, b = (table.top - origin.y) / dir.y;
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
  } else if (origin.y < table.bottom || origin.y > table.top) return 0;
  if (t1 <= t0) return 0;
  if (!nearAxis(table, origin, dir, t0, t1)) return 0;
  const inside = (t: number) => insideWine(table, surface, along(origin, dir, t));
  const bisect = (outside: number, inWine: number) => {
    let a = outside, b = inWine;
    for (let k = 0; k < REFINE_STEPS; k++) { const mid = (a + b) / 2; if (inside(mid)) b = mid; else a = mid; }
    return (a + b) / 2;
  };
  const step = (t1 - t0) / COARSE_STEPS;
  const facing = dot(surface.normal, dir);
  const tPlane = Math.abs(facing) > 1e-9 ? (surface.offset - dot(surface.normal, origin)) / facing : -1;
  let entry: number;
  if (tPlane >= t0 && tPlane < t1 && inside(tPlane + 1e-7)) entry = tPlane;
  else {
    let i = 0;
    while (i <= COARSE_STEPS && !inside(t0 + i * step)) i++;
    if (i > COARSE_STEPS) return 0;
    entry = i === 0 ? t0 : bisect(t0 + (i - 1) * step, t0 + i * step);
  }
  let t = entry;
  while (t + step < t1 && inside(t + step)) t += step;
  const exit = t + step >= t1 && inside(t1) ? t1 : bisect(Math.min(t + step, t1), t);
  return Math.max(0, exit - entry);
}

/** Whether the segment ever comes within the bowl's widest radius of its axis; most of the view never does. */
function nearAxis(table: ProfileTable, o: V3, d: V3, t0: number, t1: number): boolean {
  const widest = Math.max(...table.radii);
  const a = d.x * d.x + d.z * d.z, b = o.x * d.x + o.z * d.z;
  const t = a > 1e-12 ? Math.min(t1, Math.max(t0, -b / a)) : t0; // closest approach to the axis, within the segment
  return (o.x + d.x * t) ** 2 + (o.z + d.z * t) ** 2 <= widest * widest;
}

/** World-down in the glass frame, for a glass at `roll`/`pitch` (the pivot's rotation.z / rotation.x). */
export const downIn = (roll: number, pitch: number): V3 => {
  const up = surfacePlane(1, roll, pitch).normal;
  return { x: -up.x, y: -up.y, z: -up.z };
};

/** How far above the axis point a ray starts, so it begins clear of the whole glass. */
export const RAY_START = 0.2;

/**
 * The path a vertical ray takes through the wine at the wine's centre (the axis point halfway between the bowl
 * bottom and the fill height). Scaling every path so this one reads as the calibrated core path keeps the core's
 * colour, and so the wine's intensity, the same however far the glass is tilted.
 */
export function corePath(table: ProfileTable, fillHeight: number, pose: { roll: number; pitch: number }, surface: Plane): number {
  const down = downIn(pose.roll, pose.pitch);
  const centre = { x: 0, y: (table.bottom + fillHeight) / 2, z: 0 };
  const origin = along(centre, down, -RAY_START);
  return pathThroughWine(table, surface, origin, down, 2 * RAY_START);
}

/**
 * The glass's own solid, for its outline seen from above: the bowl (the wine profile pushed out by the wall inset
 * and the glass's thickness), the stem below it, and the foot on the table. Heights and radii in the glass frame.
 */
export interface GlassSolid { table: ProfileTable; wallInset: number; wall: number; stemRadius: number; footRadius: number; footThickness: number }

/** The bowl's outer radius at height `y`, or -1 outside the bowl's heights. */
export function bowlRadiusAt(glass: GlassSolid, y: number): number {
  if (y < glass.table.bottom || y > glass.table.top) return -1;
  return Math.max(glass.stemRadius, radiusAt(glass.table, y) / glass.wallInset + glass.wall);
}

/** Closest distance between the ray's line and the stem's axis (foot to bowl), less the stem's radius. */
function stemGap(glass: GlassSolid, o: V3, d: V3): number {
  const base = glass.footThickness, length = glass.table.bottom - base;
  const across = 1 - d.y * d.y; // d is a unit vector; the axis is +y
  const w = { x: o.x, y: o.y - base, z: o.z };
  if (across < 1e-9) return Math.hypot(o.x, o.z) - glass.stemRadius;
  const s = Math.min(length, Math.max(0, (w.y - d.y * dot(d, w)) / across));
  const t = d.y * s - dot(d, w);
  const p = along(o, d, t);
  return Math.hypot(p.x, p.y - base - s, p.z) - glass.stemRadius;
}

const OUTLINE_STEPS = 48;

/**
 * How far a ray stays outside the glass at its closest, in metres from the axis: negative where it passes through
 * the glass, zero on the outline. The outline is the outer edge of everything (bowl, stem, foot) seen from above, so
 * it always contains the rim; tilted, the rim's ellipse sits inside it rather than crossing a second circle
 * (Andrew, 2026-10-01: "it looks like two circles, especially when tilted").
 */
export function outlineDistance(glass: GlassSolid, origin: V3, dir: V3, maxT: number): number {
  // The stem is thin enough that sampling along the ray would bead its outline when it lies nearly flat, so it is
  // measured exactly; the foot is a disc measured at its mid-plane; only the bowl is sampled.
  let nearest = stemGap(glass, origin, dir);
  if (Math.abs(dir.y) > 1e-9) {
    const foot = along(origin, dir, (glass.footThickness / 2 - origin.y) / dir.y);
    nearest = Math.min(nearest, Math.hypot(foot.x, foot.z) - glass.footRadius);
  }
  let t0 = 0, t1 = maxT;
  if (Math.abs(dir.y) > 1e-9) {
    const a = (glass.table.bottom - origin.y) / dir.y, b = (glass.table.top - origin.y) / dir.y;
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
  }
  if (t1 <= t0) return nearest;
  for (let i = 0; i <= OUTLINE_STEPS; i++) {
    const p = along(origin, dir, t0 + (t1 - t0) * i / OUTLINE_STEPS);
    const r = bowlRadiusAt(glass, p.y);
    if (r >= 0) nearest = Math.min(nearest, Math.hypot(p.x, p.z) - r);
  }
  return nearest;
}
