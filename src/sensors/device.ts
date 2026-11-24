import type { EventLog } from '../debug/eventLog';
import type { FrameBus } from './bus';
import type { Vec3 } from './frame';
import { SIGN_TABLE, type Runtime } from './runtime';

type PermissionCapable = { requestPermission?: () => Promise<'granted' | 'denied' | string> };
export interface DeviceWindow {
  isSecureContext: boolean;
  DeviceMotionEvent?: PermissionCapable; DeviceOrientationEvent?: PermissionCapable;
  addEventListener(type: 'devicemotion', fn: (e: MotionLike) => void): void;
  removeEventListener(type: 'devicemotion', fn: (e: MotionLike) => void): void;
  setTimeout(fn: () => void, ms: number): number; clearTimeout(id: number): void;
  performance?: { timeOrigin: number };
}
type Xyz = { x: number | null; y: number | null; z: number | null } | null | undefined;
interface MotionLike { timeStamp: number; accelerationIncludingGravity?: Xyz; acceleration?: Xyz }
export type ManualReason = 'insecure' | 'unsupported' | 'denied' | 'permissionTimeout' | 'noData' | 'error';
export type StartResult = { mode: 'sensor'; runtime: Runtime; stop: () => void } | { mode: 'manual'; reason: ManualReason; message: string };
export interface DeviceDeps { win: DeviceWindow; runtime: Runtime; bus: FrameBus; log: EventLog; noDataTimeoutMs?: number }
/**
 * How long an unanswered iOS permission prompt may stay open. The 1 s no-data rule (spec §8) starts only once
 * we are listening: a person needs more than a second to read the prompt, and an Allow after the fallback was lost.
 */
export const PERMISSION_WAIT_MS = 30_000;

const MESSAGES: Record<ManualReason, string> = {
  insecure: 'Motion sensors need a secure (https) page. Using on-screen controls.',
  unsupported: 'This browser has no motion sensors. Using on-screen controls.',
  denied: 'Motion access was denied. Using on-screen controls. To allow it, reload and tap Allow.',
  permissionTimeout: 'Motion permission did not respond. Using on-screen controls.',
  noData: 'No motion data from this device. Using on-screen controls.',
  error: 'Motion permission failed. Using on-screen controls.',
};
const manual = (reason: ManualReason, l: EventLog): StartResult => { l.add('permission', `manual: ${reason}`); return { mode: 'manual', reason, message: MESSAGES[reason] }; };
const valid = (a: Xyz): a is { x: number; y: number; z: number } => !!a
  && Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(a.z);
const mul = (a: Vec3, s: Vec3): Vec3 => ({ x: a.x * s.x, y: a.y * s.y, z: a.z * s.z });

export async function startDeviceSensors(d: DeviceDeps): Promise<StartResult> {
  const { win, bus, log: l } = d;
  if (!win.isSecureContext) return manual('insecure', l);
  if (!win.DeviceMotionEvent) return manual('unsupported', l);
  const sign = SIGN_TABLE[d.runtime].sign;
  let gravity: Vec3 | undefined;
  return new Promise<StartResult>((resolve) => {
    let finished = false, attached = false, sensorActive = false, timer: number | undefined, waitingForPermission = false;
    const finish = (result: StartResult) => {
      if (finished) return;
      finished = true;
      if (timer !== undefined) win.clearTimeout(timer);
      if (attached && result.mode === 'manual') win.removeEventListener('devicemotion', onMotion);
      resolve(result);
    };
    const onMotion = (e: MotionLike) => {
      if ((finished && !sensorActive) || !Number.isFinite(e.timeStamp) || !valid(e.accelerationIncludingGravity)) return;
      const aig = e.accelerationIncludingGravity;
      let up: Vec3, accel: Vec3;
      if (valid(e.acceleration)) {
        accel = { x: e.acceleration.x, y: e.acceleration.y, z: e.acceleration.z };
        up = { x: aig.x - accel.x, y: aig.y - accel.y, z: aig.z - accel.z };
      } else { // no gyro-separated acceleration: low-pass the gravity estimate
        gravity = gravity ? { x: gravity.x + 0.1 * (aig.x - gravity.x), y: gravity.y + 0.1 * (aig.y - gravity.y), z: gravity.z + 0.1 * (aig.z - gravity.z) } : { ...aig };
        up = gravity; accel = { x: aig.x - gravity.x, y: aig.y - gravity.y, z: aig.z - gravity.z };
      }
      const t = e.timeStamp >= 1e12 ? e.timeStamp : (win.performance?.timeOrigin ?? 0) + e.timeStamp;
      bus.publish({ t, up: mul(up, sign), accel: mul(accel, sign), source: 'sensor' });
      if (!finished) {
        sensorActive = true;
        l.add('permission', `sensor mode (${d.runtime})`);
        finish({ mode: 'sensor', runtime: d.runtime, stop: () => { sensorActive = false; win.removeEventListener('devicemotion', onMotion); } });
      }
    };
    const listen = () => {
      if (finished) return;
      win.addEventListener('devicemotion', onMotion);
      attached = true;
      waitingForPermission = false;
      if (timer !== undefined) win.clearTimeout(timer);
      timer = win.setTimeout(() => { if (!finished) finish(manual('noData', l)); }, d.noDataTimeoutMs ?? 1000);
    };
    try {
      if (typeof win.DeviceMotionEvent?.requestPermission === 'function') {
        waitingForPermission = true;
        const permission = win.DeviceMotionEvent.requestPermission(); // synchronous call in the Start tap handler (iOS gesture rule)
        try {
          // Request both permissions during the tap; motion alone supplies every frame we consume.
          void win.DeviceOrientationEvent?.requestPermission?.().catch((err) => l.add('warn', 'orientation permission failed', String(err)));
        } catch (err) { l.add('warn', 'orientation permission failed', String(err)); }
        timer = win.setTimeout(() => { if (!finished && waitingForPermission) finish(manual('permissionTimeout', l)); }, PERMISSION_WAIT_MS);
        void permission.then((res) => {
          if (finished) return;
          if (res !== 'granted') { finish(manual('denied', l)); return; }
          listen();
        }).catch((err) => {
          if (finished) return;
          l.add('warn', 'requestPermission threw', String(err));
          finish(manual('error', l));
        });
      } else {
        listen();
      }
    } catch (err) {
      l.add('warn', 'requestPermission threw', String(err));
      finish(manual('error', l));
    }
  });
}
