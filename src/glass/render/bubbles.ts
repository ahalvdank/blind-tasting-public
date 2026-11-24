export interface BubbleSeed { x: number; z: number; phase: number; speed: number }

function fraction(value: number): number {
  return value - Math.floor(value);
}

export function bubbleSeeds(seed: number, count: number): BubbleSeed[] {
  return Array.from({ length: count }, (_, index) => {
    const source = seed * 0.61803398875 + index * 1.41421356237;
    const stream = [-0.008, 0.001, 0.009][index % 3]!;
    const x = stream + (fraction(Math.sin(source * 78.233) * 43758.5453) - 0.5) * 0.005;
    const z = (fraction(Math.sin(source * 39.346) * 12741.371) - 0.5) * 0.018;
    return {
      x, z,
      phase: fraction(Math.sin(source * 17.127) * 49371.593),
      speed: 0.07 + fraction(Math.sin(source * 55.713) * 17314.227) * 0.09,
    };
  });
}
