import { useEffect, useRef, useState } from 'react';
import type { AppStore } from '../app/store';
import { MANUAL_TRACES } from '../sensors/manual';

/**
 * In a sensor round the tilt slider is a temporary override: while it runs, the store drops phone motion frames.
 * iOS does not reliably send pointerup or blur for a range input, so the override also ends once the slider rests.
 */
export const TILT_OVERRIDE_RELEASE_MS = 700;

export function ManualTray({ store, sensorMode }: { store: AppStore; sensorMode: boolean }) {
  const [collapsed, setCollapsed] = useState(sensorMode);
  const [tilt, setTilt] = useState(0);
  const release = useRef<number | undefined>(undefined);
  const releaseOverride = () => {
    if (!sensorMode) return;
    window.clearTimeout(release.current);
    release.current = undefined;
    store.pose.stop();
    setTilt(0);
  };
  useEffect(() => () => { window.clearTimeout(release.current); if (sensorMode) store.pose.stop(); }, [sensorMode, store]);
  // A gesture is made with the glass upright; without this the glass snapped back to the slider's tilt afterwards.
  const playUpright = (trace: Parameters<AppStore['player']['play']>[0]) => {
    setTilt(0);
    store.pose.set({ rollRad: 0 });
    void store.player.play(trace);
  };
  return <div className="manual-tray">
    <button type="button" className="tray-toggle" aria-expanded={!collapsed} onClick={() => {
      if (!collapsed) releaseOverride();
      setCollapsed((v) => !v);
    }}>
      Manual controls {collapsed ? '⌄' : '⌃'}
    </button>
    {!collapsed && <div className="tray-content">
      <label>Tilt <input type="range" aria-label="Tilt" min={-45} max={45} value={tilt}
        onPointerUp={releaseOverride}
        onPointerCancel={releaseOverride}
        onBlur={releaseOverride}
        onChange={(e) => {
        const degrees = Number(e.target.value);
        setTilt(degrees);
        store.pose.set({ rollRad: degrees * Math.PI / 180 });
        if (!sensorMode) return;
        store.pose.start();
        window.clearTimeout(release.current);
        release.current = window.setTimeout(releaseOverride, TILT_OVERRIDE_RELEASE_MS);
      }} /></label>
      <div className="tray-actions">
        <button type="button" onClick={() => playUpright(MANUAL_TRACES.swirl())}>Swirl</button>
        <button type="button" onClick={() => playUpright(MANUAL_TRACES.nose())}>Bring to nose</button>
        <button type="button" onClick={() => playUpright(MANUAL_TRACES.sip())}>Sip</button>
      </div>
    </div>}
  </div>;
}
