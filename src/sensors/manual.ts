import type { FrameBus } from './bus';
import type { SensorFrame } from './frame';
import { synthNose, synthSip, synthSwirl, upFor } from './synthetic';

export interface Clock { now(): number; setTimeout(fn: () => void, ms: number): number; clearTimeout(id: number): void }
export interface Player { play(frames: SensorFrame[]): Promise<void>; cancel(): void; playing(): boolean }
export function createPlayer(bus: FrameBus, clock: Clock): Player {
  let timer: number | undefined, active = false, finish: (() => void) | undefined;
  const stop = () => { if (timer !== undefined) clock.clearTimeout(timer); timer = undefined; active = false; finish?.(); finish = undefined; };
  return {
    playing: () => active,
    cancel: stop,
    play(frames) {
      stop();
      if (frames.length === 0) return Promise.resolve();
      active = true;
      const start = clock.now(), t0 = frames[0]!.t;
      let i = 0;
      return new Promise<void>((resolve) => {
        finish = resolve;
        const tick = () => {
          const elapsed = clock.now() - start;
          while (i < frames.length && frames[i]!.t - t0 <= elapsed) { bus.publish({ ...frames[i]!, t: start + (frames[i]!.t - t0) }); i++; }
          if (i >= frames.length) stop(); else timer = clock.setTimeout(tick, 16);
        };
        tick();
      });
    },
  };
}
export interface ManualPose { set(p: { rollRad?: number; pitchRad?: number }): void; start(): void; stop(): void; active(): boolean }
export function createManualPose(bus: FrameBus, clock: Clock, player: Player, hz = 30): ManualPose {
  let roll = 0, pitch = 0, timer: number | undefined;
  const loop = () => {
    if (!player.playing()) bus.publish({ t: clock.now(), up: upFor(roll, pitch), accel: { x: 0, y: 0, z: 0 }, source: 'manual' });
    timer = clock.setTimeout(loop, 1000 / hz);
  };
  return {
    set(p) { roll = p.rollRad ?? roll; pitch = p.pitchRad ?? pitch; },
    start() { if (timer === undefined) loop(); },
    stop() { if (timer !== undefined) clock.clearTimeout(timer); timer = undefined; },
    active: () => timer !== undefined,
  };
}
export const MANUAL_TRACES = {
  swirl: () => synthSwirl({ source: 'manual' }),
  nose: () => synthNose({ source: 'manual' }),
  sip: () => synthSip({ source: 'manual' }),
};
