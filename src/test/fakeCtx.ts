export function fakeCtx(): CanvasRenderingContext2D {
  const grad = { addColorStop() {} };
  return new Proxy({ fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'left', globalAlpha: 1 } as Record<string, unknown>, {
    get: (target, key: string) => key in target ? target[key] : key === 'createLinearGradient' ? () => grad : () => {},
    set: (target, key: string, value) => { target[key] = value; return true; },
  }) as unknown as CanvasRenderingContext2D;
}
