import { BufferAttribute, BufferGeometry } from 'three';
import { buildWineGeometry, createWineMesh, innerRadiusAt, updateWineMesh, wineGeometryConfig } from './wineGeometry';

const SHAPES = [
  { shape: 'standard', bottom: 0.097, fill: 0.149 },
  { shape: 'flute', bottom: 0.092, fill: 0.165 },
  { shape: 'port', bottom: 0.064, fill: 0.094 },
] as const;

test.each([0, 20, 45].flatMap((degrees) => SHAPES.map(({ shape, bottom, fill }) => ({ degrees, shape, bottom, fill }))))
('wine stays inside the $shape bowl with a level surface at $degrees°', ({ degrees, shape, bottom, fill }) => {
  const roll = degrees * Math.PI / 180;
  const mesh = buildWineGeometry(roll, shape);
  expect(mesh.body[1]).toBeCloseTo(bottom, 4);
  expect(mesh.surface[1]).toBeCloseTo(fill - 0.001, 4);
  for (let i = 0; i < mesh.body.length; i += 3) {
    const [x, y, z] = mesh.body.slice(i, i + 3);
    expect(Math.hypot(x!, z!)).toBeLessThanOrEqual(innerRadiusAt(y!, shape) + 0.0001);
  }
  const worldHeights: number[] = [];
  for (let i = mesh.surface.length - 96 * 3; i < mesh.surface.length; i += 3) {
    const x = mesh.surface[i]!, y = mesh.surface[i + 1]!;
    worldHeights.push(x * Math.sin(roll) + y * Math.cos(roll));
  }
  expect(Math.max(...worldHeights) - Math.min(...worldHeights)).toBeLessThan(0.0005);
  expect(Math.max(...worldHeights) - mesh.surface[1]! * Math.cos(roll)).toBeLessThan(0.0012);
});

test('each bowl has a distinct modest fill and surface radius', () => {
  const standard = wineGeometryConfig('standard');
  const flute = wineGeometryConfig('flute');
  const port = wineGeometryConfig('port');
  expect(standard.fillHeight).toBeCloseTo(0.149, 3);
  expect(flute.fillHeight).toBeCloseTo(0.165, 3);
  expect(port.fillHeight).toBeCloseTo(0.094, 3);
  expect(flute.surfaceRadius).toBeLessThan(port.surfaceRadius);
  expect(port.surfaceRadius).toBeLessThan(standard.surfaceRadius);
  for (const shape of ['standard', 'flute', 'port'] as const) {
    const mesh = buildWineGeometry(0, shape);
    const config = wineGeometryConfig(shape);
    expect(mesh.surface[1]).toBeCloseTo(config.fillHeight - 0.001, 5);
    expect(Math.hypot(mesh.rim[0]!, mesh.rim[2]!)).toBeCloseTo(config.surfaceRadius, 4);
  }
});

test('the default shape remains the standard glass', () => {
  expect(buildWineGeometry(0).rim).toEqual(buildWineGeometry(0, 'standard').rim);
  expect(innerRadiusAt(0.158)).toBe(innerRadiusAt(0.158, 'standard'));
});

test('an unmodeled copita does not silently use another bowl', () => {
  expect(() => buildWineGeometry(0, 'copita')).toThrow(/copita/);
});

test('the inner bowl profile joins without visible polygon corners', () => {
  const knot = 0.116;
  const delta = 0.0001;
  const before = (innerRadiusAt(knot) - innerRadiusAt(knot - delta)) / delta;
  const after = (innerRadiusAt(knot + delta) - innerRadiusAt(knot)) / delta;
  expect(Math.abs(before - after)).toBeLessThan(0.03);
});

test('wine faces point out of the bowl and the surface faces upward', () => {
  const mesh = buildWineGeometry(0);
  const normal = (vertices: Float32Array, indices: Uint32Array, start: number) => {
    const [a, b, c] = [indices[start]!, indices[start + 1]!, indices[start + 2]!];
    const offset = (index: number, axis: number) => vertices[index * 3 + axis]!;
    const u = [0, 1, 2].map((axis) => offset(b, axis) - offset(a, axis));
    const v = [0, 1, 2].map((axis) => offset(c, axis) - offset(a, axis));
    return [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
  };
  const ring = 24;
  const wall = normal(mesh.body, mesh.bodyIndices, ring * 6);
  const surface = normal(mesh.surface, mesh.surfaceIndices, 0);
  expect(wall[0]).toBeGreaterThan(0);
  expect(surface[1]).toBeGreaterThan(0);
});

test('liquid surface has a shallow concave meniscus without lifting its wall edge', () => {
  for (const shape of ['standard', 'flute', 'port'] as const) {
    const { fillHeight } = wineGeometryConfig(shape);
    const surface = buildWineGeometry(0, shape).surface;
    expect(surface.length / 3).toBeGreaterThan(96);
    expect(surface[1]).toBeCloseTo(fillHeight - 0.001, 4);
    const edgeHeights = Array.from({ length: 96 }, (_, side) => surface[surface.length - 96 * 3 + side * 3 + 1]!);
    expect(Math.max(...edgeHeights) - Math.min(...edgeHeights)).toBeLessThan(0.0001);
    expect(edgeHeights[0]).toBeCloseTo(fillHeight, 4);
  }
});

test('the bowl moves around a world-level surface with combined roll and pitch', () => {
  const roll = 24 * Math.PI / 180;
  const pitch = -18 * Math.PI / 180;
  for (const shape of ['standard', 'flute', 'port'] as const) {
    const mesh = buildWineGeometry(roll, shape, pitch);
    const heights: number[] = [];
    for (let i = mesh.surface.length - 96 * 3; i < mesh.surface.length; i += 3) {
      const [x, y, z] = mesh.surface.slice(i, i + 3);
      heights.push((x! * Math.sin(roll) + y! * Math.cos(roll)) * Math.cos(pitch) - z! * Math.sin(pitch));
    }
    expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(0.0006);
  }
});

test('swirl lifts a moving crest that disappears when amplitude settles', () => {
  const still = buildWineGeometry(0, 'standard', 0, 0, 0);
  const crest = buildWineGeometry(0, 'standard', 0, 0.8, Math.PI / 3);
  const shifted = buildWineGeometry(0, 'standard', 0, 0.8, Math.PI);
  const edgeHeights = (mesh: ReturnType<typeof buildWineGeometry>) =>
    Array.from({ length: 96 }, (_, side) => mesh.rim[side * 3 + 1]!);
  expect(Math.max(...edgeHeights(still)) - Math.min(...edgeHeights(still))).toBeLessThan(0.0001);
  expect(Math.max(...edgeHeights(crest)) - Math.min(...edgeHeights(crest))).toBeGreaterThan(0.009);
  expect(edgeHeights(shifted)).not.toEqual(edgeHeights(crest));
});

test('updating a mesh in place matches a fresh build and keeps the same buffers', () => {
  const mesh = createWineMesh();
  const buffers = [mesh.body, mesh.bodyNormals, mesh.surface, mesh.rim];
  for (const shape of ['standard', 'flute', 'port'] as const) {
    for (const [roll, pitch, wave, phase] of [[0, 0, 0, 0], [0.4, -0.2, 0, 0], [0.1, 0.05, 0.7, 1.3]]) {
      updateWineMesh(mesh, roll!, shape, pitch, wave, phase);
      const fresh = buildWineGeometry(roll!, shape, pitch, wave, phase);
      expect(mesh.body).toEqual(fresh.body);
      expect(mesh.bodyNormals).toEqual(fresh.bodyNormals);
      expect(mesh.surface).toEqual(fresh.surface);
      expect(mesh.rim).toEqual(fresh.rim);
    }
  }
  expect([mesh.body, mesh.bodyNormals, mesh.surface, mesh.rim]).toEqual(buffers);
  [mesh.body, mesh.bodyNormals, mesh.surface, mesh.rim].forEach((buffer, i) => expect(buffer).toBe(buffers[i]));
});

/** Measured worst case 3.76° (port, high-curvature rings near the base), where face averaging is itself the rougher estimate. */
const NORMAL_TOLERANCE_DEGREES = 4.5;

test('analytic body normals point outward and agree with face-averaged normals', () => {
  for (const shape of ['standard', 'flute', 'port'] as const) {
    const mesh = buildWineGeometry(0.3, shape, -0.1, 0.4, 2);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(mesh.body.slice(), 3));
    geometry.setIndex(new BufferAttribute(mesh.bodyIndices, 1));
    geometry.computeVertexNormals();
    const averaged = geometry.getAttribute('normal').array;
    let worst = 0;
    for (let i = 0; i < mesh.body.length; i += 3) {
      const outward = mesh.bodyNormals[i]! * mesh.body[i]! + mesh.bodyNormals[i + 2]! * mesh.body[i + 2]!;
      expect(outward).toBeGreaterThanOrEqual(0);
      const dot = mesh.bodyNormals[i]! * averaged[i]! + mesh.bodyNormals[i + 1]! * averaged[i + 1]! + mesh.bodyNormals[i + 2]! * averaged[i + 2]!;
      worst = Math.max(worst, Math.acos(Math.min(1, dot)) * 180 / Math.PI);
    }
    expect(worst, shape).toBeLessThan(NORMAL_TOLERANCE_DEGREES);
  }
});
