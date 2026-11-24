import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const assetPath = resolve('public/glass/standard.glb');

test('standard glass asset has separate bowl, stem, and foot meshes with transmissive glass', () => {
  expect(existsSync(assetPath)).toBe(true);
  const file = readFileSync(assetPath);
  expect(file.toString('ascii', 0, 4)).toBe('glTF');
  expect(file.readUInt32LE(8)).toBe(file.byteLength);
  expect(file.toString('ascii', 16, 20)).toBe('JSON');

  const jsonLength = file.readUInt32LE(12);
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + jsonLength)) as {
    nodes: { name?: string; mesh?: number }[];
    materials?: { extensions?: Record<string, unknown> }[];
  };
  const namedMeshes = gltf.nodes.filter((node) => node.mesh !== undefined).map((node) => node.name);
  expect(namedMeshes).toEqual(expect.arrayContaining(['Bowl', 'Stem', 'Foot']));
  expect(gltf.materials?.some((material) => material.extensions?.KHR_materials_transmission)).toBe(true);
});

test('the bowl wall is under one millimetre at its widest point', () => {
  const file = readFileSync(assetPath);
  const jsonLength = file.readUInt32LE(12);
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + jsonLength)) as {
    nodes: { name?: string; mesh?: number }[];
    meshes: { primitives: { attributes: { POSITION: number } }[] }[];
    accessors: { bufferView: number; count: number }[];
    bufferViews: { byteOffset: number }[];
  };
  const bowl = gltf.nodes.find((node) => node.name === 'Bowl')!;
  const accessor = gltf.accessors[gltf.meshes[bowl.mesh!]!.primitives[0]!.attributes.POSITION]!;
  const positionsOffset = 28 + jsonLength + gltf.bufferViews[accessor.bufferView]!.byteOffset;
  const radii: number[] = [];
  for (let i = 0; i < accessor.count; i++) {
    const offset = positionsOffset + i * 12;
    if (Math.abs(file.readFloatLE(offset + 4) - 0.158) > 0.00005) continue;
    radii.push(Math.hypot(file.readFloatLE(offset), file.readFloatLE(offset + 8)));
  }
  expect(radii.length).toBeGreaterThan(100);
  const wall = Math.max(...radii) - Math.min(...radii);
  expect(wall).toBeGreaterThan(0.0005);
  expect(wall).toBeLessThan(0.001);
});

test.each([
  { shape: 'flute', height: 0.232, widestY: 0.175, widestRadius: 0.027, openingRadius: 0.024 },
  { shape: 'port', height: 0.173, widestY: 0.120, widestRadius: 0.039, openingRadius: 0.028 },
])('$shape glass exports a thin, correctly proportioned bowl, stem, and foot', ({ shape, height, widestY, widestRadius, openingRadius }) => {
  const path = resolve(`public/glass/${shape}.glb`);
  expect(existsSync(path)).toBe(true);
  const file = readFileSync(path);
  expect(file.toString('ascii', 0, 4)).toBe('glTF');
  expect(file.readUInt32LE(8)).toBe(file.byteLength);
  const jsonLength = file.readUInt32LE(12);
  const gltf = JSON.parse(file.toString('utf8', 20, 20 + jsonLength)) as {
    nodes: { name?: string; mesh?: number }[];
    meshes: { primitives: { attributes: { POSITION: number } }[] }[];
    accessors: { bufferView: number; count: number; byteOffset?: number }[];
    bufferViews: { byteOffset: number }[];
    materials?: { extensions?: Record<string, unknown> }[];
  };
  const namedMeshes = gltf.nodes.filter((node) => node.mesh !== undefined).map((node) => node.name);
  expect(namedMeshes).toEqual(expect.arrayContaining(['Bowl', 'Stem', 'Foot']));
  expect(gltf.materials?.some((material) => material.extensions?.KHR_materials_transmission)).toBe(true);

  const bowl = gltf.nodes.find((node) => node.name === 'Bowl')!;
  const accessor = gltf.accessors[gltf.meshes[bowl.mesh!]!.primitives[0]!.attributes.POSITION]!;
  const offset = 28 + jsonLength + gltf.bufferViews[accessor.bufferView]!.byteOffset + (accessor.byteOffset ?? 0);
  const positions = Array.from({ length: accessor.count }, (_, i) => {
    const at = offset + i * 12;
    return { y: file.readFloatLE(at + 4), radius: Math.hypot(file.readFloatLE(at), file.readFloatLE(at + 8)) };
  });
  const maxHeight = Math.max(...positions.map(({ y }) => y));
  expect(maxHeight).toBeCloseTo(height, 3);
  const waist = positions.filter(({ y }) => Math.abs(y - widestY) < 0.00005).map(({ radius }) => radius);
  expect(waist.length).toBeGreaterThan(100);
  expect(Math.max(...waist)).toBeCloseTo(widestRadius, 3);
  expect(Math.max(...waist) - Math.min(...waist)).toBeGreaterThan(0.0005);
  expect(Math.max(...waist) - Math.min(...waist)).toBeLessThan(0.001);
  const mouth = positions.filter(({ y }) => Math.abs(y - maxHeight) < 0.00005).map(({ radius }) => radius);
  expect(Math.max(...mouth)).toBeCloseTo(openingRadius, 3);
});
