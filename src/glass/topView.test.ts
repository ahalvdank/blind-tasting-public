import { WALL_INSET, wineGeometryConfig, wineProfileTable } from './render/wineGeometry';
import { corePath, downIn, outlineDistance, pathThroughWine, radiusAt, RAY_START, surfacePlane, type GlassSolid, type V3 } from './topView';

const table = wineProfileTable('standard');
const { fillHeight, bottomHeight, surfaceRadius } = wineGeometryConfig('standard'); // surfaceRadius: the mesh's (smooth) edge
const PIVOT = 0.115; // the standard glass pivots here (GlassScene pivotHeight)
const deg = (d: number) => d * Math.PI / 180;

/** A world point, expressed in the glass frame of a glass rotated by (roll, pitch) about the pivot. */
function toGlass(p: V3, roll: number, pitch: number): V3 {
  const y = p.y - PIVOT;
  const y1 = y * Math.cos(pitch) + p.z * Math.sin(pitch), z1 = -y * Math.sin(pitch) + p.z * Math.cos(pitch); // undo pitch
  const x2 = p.x * Math.cos(roll) + y1 * Math.sin(roll), y2 = -p.x * Math.sin(roll) + y1 * Math.cos(roll); // undo roll
  return { x: x2, y: y2 + PIVOT, z: z1 };
}
/** Path through the wine of a vertical world ray at (x, z), for a glass at rest with its surface level. */
function pathAt(x: number, z: number, roll = 0, pitch = 0) {
  return pathThroughWine(table, surfacePlane(fillHeight, roll, pitch), toGlass({ x, y: 0.4, z }, roll, pitch), downIn(roll, pitch), 0.4);
}

test('straight down the axis of an upright glass, the path is the depth of the wine', () => {
  expect(pathAt(0, 0)).toBeCloseTo(fillHeight - bottomHeight, 3);
});

// Upright, the wall is steep, so the layer stays fairly deep until the very edge; that is why tasters tilt.
test('right at the edge of the surface the layer is thin, and outside the wine there is none', () => {
  const edge = pathAt(0.99 * radiusAt(table, fillHeight), 0);
  expect(edge).toBeGreaterThan(0);
  expect(edge).toBeLessThan(0.3 * pathAt(0, 0));
  expect(pathAt(1.05 * surfaceRadius, 0)).toBe(0);
  expect(pathAt(0, 0.08)).toBe(0);
});

/** Wine footprint seen from above: covered area and the share of it that is a thin rim (under 30% of the core). */
function footprint(roll: number, pitch = 0) {
  const surface = surfacePlane(fillHeight, roll, pitch);
  const core = corePath(table, fillHeight, { roll, pitch }, surface);
  let wine = 0, thin = 0;
  for (let x = -0.09; x <= 0.09; x += 0.0015) for (let z = -0.09; z <= 0.09; z += 0.0015) {
    const path = pathAt(x, z, roll, pitch);
    if (path > 0) { wine++; if (path < 0.3 * core) thin++; }
  }
  return { area: wine, rimShare: thin / wine, core };
}

test('tilting to 45 degrees spreads the wine and widens its thin rim, as over white paper', () => {
  const upright = footprint(0), tilted = footprint(deg(45));
  expect(tilted.area).toBeGreaterThan(upright.area * 1.15);
  expect(tilted.rimShare).toBeGreaterThan(upright.rimShare * 1.5);
});

test('the core path is the axis depth upright and stays substantial tilted, so it can anchor intensity', () => {
  const surface = surfacePlane(fillHeight, 0, 0);
  expect(corePath(table, fillHeight, { roll: 0, pitch: 0 }, surface)).toBeCloseTo(fillHeight - bottomHeight, 3);
  for (const tilt of [deg(30), deg(45), deg(60)]) expect(footprint(tilt).core).toBeGreaterThan(0.01);
  expect(footprint(0, deg(-45)).rimShare).toBeGreaterThan(footprint(0).rimShare * 1.5); // tipped away works too
});

test('a ray that starts inside the wine or ends inside it still measures only its part', () => {
  const surface = surfacePlane(fillHeight, 0, 0), down = downIn(0, 0);
  const mid = { x: 0, y: (bottomHeight + fillHeight) / 2, z: 0 };
  expect(pathThroughWine(table, surface, mid, down, RAY_START)).toBeCloseTo(mid.y - bottomHeight, 3);
});

describe('the glass outline from above', () => {
  const glassSolid: GlassSolid = { table, wallInset: WALL_INSET, wall: 0.0012, stemRadius: 0.0035, footRadius: 0.038, footThickness: 0.003 };
  const widest = Math.max(...table.radii) / WALL_INSET + 0.0012;
  const outlineAt = (x: number, z: number, roll = 0) =>
    outlineDistance(glassSolid, toGlass({ x, y: 0.4, z }, roll, 0), downIn(roll, 0), 0.6);

  test('upright, the outline is the bowl at its widest', () => {
    expect(outlineAt(widest - 0.002, 0)).toBeLessThan(0);
    expect(outlineAt(widest + 0.002, 0)).toBeGreaterThan(0);
  });

  test.each([30, 45, 60])('tilted %i degrees, the rim lies inside the outline all the way round', (tilt) => {
    const roll = deg(tilt), lipY = table.top, lipR = table.radii[table.radii.length - 1]! / WALL_INSET;
    for (let a = 0; a < 2 * Math.PI; a += Math.PI / 12) {
      // A point on the rim, in the world: rotate the glass-frame point back out (inverse of toGlass for pitch 0).
      const local = { x: lipR * Math.cos(a), y: lipY - PIVOT, z: lipR * Math.sin(a) };
      const world = { x: local.x * Math.cos(roll) - local.y * Math.sin(roll), z: local.z };
      expect(outlineAt(world.x, world.z, roll), `rim at ${Math.round(a * 180 / Math.PI)} degrees`).toBeLessThanOrEqual(0.0001);
    }
  });

  test('tilted, the foot shows where it reaches beyond the bowl', () => {
    const roll = deg(45);
    const footX = (0 - PIVOT) * -Math.sin(roll); // the foot's centre, swung the other way by the tilt
    expect(outlineAt(footX - 0.03, 0, roll)).toBeLessThan(0);
  });
});

test('a stem lying nearly flat has a continuous outline, not beads', () => {
  const glassSolid: GlassSolid = { table, wallInset: WALL_INSET, wall: 0.0012, stemRadius: 0.0035, footRadius: 0.038, footThickness: 0.003 };
  const roll = deg(67);
  // Points along the stem's axis, swung out by the tilt: every one of them is on the glass.
  for (let y = 0.01; y < bottomHeight - 0.005; y += 0.002) {
    const world = { x: -(y - PIVOT) * Math.sin(roll), z: 0 };
    expect(outlineDistance(glassSolid, toGlass({ x: world.x, y: 0.4, z: world.z }, roll, 0), downIn(roll, 0), 0.6), `stem at ${y}`).toBeLessThan(0);
  }
});
