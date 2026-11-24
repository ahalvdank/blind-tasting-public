import { createBus } from './bus';
import type { SensorFrame } from './frame';

test('broadcasts each frame to subscribers and stops after unsubscribe', () => {
  const bus = createBus();
  const frame: SensorFrame = {
    t: 0, up: { x: 0, y: 9.81, z: 0 }, accel: { x: 0, y: 0, z: 0 }, source: 'manual',
  };
  const receivedA: SensorFrame[] = [];
  const receivedB: SensorFrame[] = [];
  const stopA = bus.subscribe((f) => receivedA.push(f));
  bus.subscribe((f) => receivedB.push(f));
  bus.publish(frame);
  stopA();
  bus.publish({ ...frame, t: 1 });
  expect(receivedA).toEqual([frame]);
  expect(receivedB).toEqual([frame, { ...frame, t: 1 }]);
});
