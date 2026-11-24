import { useEffect, useState } from 'react';
import type { AppStore } from '../app/store';
import { calibrate } from '../gestures/calibration';
import type { SensorFrame } from '../sensors/frame';

const REASON = { moving: 'Hold still', notUpright: 'Lift the phone up from flat', noData: 'No sensor data yet' };

export function Calibrate({ store }: { store: AppStore }) {
  const [attempt, setAttempt] = useState(0);
  const [message, setMessage] = useState('Hold it however is comfortable and keep it still for two seconds. Tilts are measured from here.');
  useEffect(() => {
    const frames: SensorFrame[] = [];
    const off = store.bus.subscribe((frame) => frames.push(frame));
    const timer = window.setTimeout(() => {
      off();
      const result = calibrate(frames);
      store.log.add('calibration', result.ok ? 'ready' : result.reason, { frames: frames.length });
      if (result.ok) {
        store.engine.setCalibration(result.calibration);
        store.finishCalibration(result.calibration);
      } else {
        setMessage(REASON[result.reason]);
        setAttempt((n) => n + 1);
      }
    }, 2000);
    return () => { off(); window.clearTimeout(timer); };
  }, [store, attempt]);
  return <main className="calibrate-screen">
    <p className="eyebrow">Calibrating motion</p>
    <h1>Hold it like a glass</h1>
    <div className="calibration-ring" role="progressbar" aria-label="Calibration progress" key={attempt}><span>2s</span></div>
    <p role="status">{message}</p>
    <button type="button" onClick={() => store.finishCalibration(null)}>Skip calibration</button>
  </main>;
}
