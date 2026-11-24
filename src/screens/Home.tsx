import { useRef, useState } from 'react';
import type { AppStore } from '../app/store';
import type { Mode, RoundState } from '../round/types';
import { confirmResetHistory, downloadHistory } from './historyActions';

export function Home({ store, initialMode = 'practice', onDebug, resumable = null }: { store: AppStore; initialMode?: Mode; onDebug?: () => void; resumable?: RoundState | null }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [starting, setStarting] = useState(false);
  const hold = useRef<number | undefined>(undefined);
  const cancelHold = () => { if (hold.current !== undefined) window.clearTimeout(hold.current); hold.current = undefined; };
  return <main className="home-screen">
    <div className="home-mark" aria-hidden="true">◯</div>
    <p className="eyebrow">Practice the deductive tasting sequence</p>
    <h1 onPointerDown={() => { cancelHold(); hold.current = window.setTimeout(() => { hold.current = undefined; onDebug?.(); }, 800); }}
      onPointerUp={cancelHold} onPointerCancel={cancelHold} onPointerLeave={cancelHold}>Blind tasting</h1>
    <p className="home-intro">Look. Swirl. Nose. Taste. Make your call.</p>
    {resumable ? <section className="resume-card" aria-label="Round in progress">
      <p>You have {resumable.mode === 'exam' ? 'an exam' : 'a practice'} round in progress.</p>
      <button className="primary-action" type="button" disabled={starting} onClick={() => {
        setStarting(true);
        void store.resumeFromTap().finally(() => setStarting(false));
      }}>{starting ? 'Resuming…' : 'Resume round'}</button>
      <button type="button" className="secondary-action" onClick={() => {
        if (window.confirm('Start a new round? The round in progress will be discarded.')) store.discardRound();
      }}>Start a new round</button>
    </section> : <>
    {!store.tutorialDone() && <section className="tutorial-offer" aria-label="New here">
      <p><strong>New here?</strong> Learn the cues first: a guided practice round, about two minutes.</p>
      <button className="primary-action" type="button" disabled={starting} onClick={() => {
        setStarting(true);
        void store.startTutorialFromTap().finally(() => setStarting(false));
      }}>Start the tutorial</button>
    </section>}
    <fieldset className="mode-picker"><legend>Choose your round</legend>
      <label><input type="radio" name="mode" value="practice" checked={mode === 'practice'} onChange={() => setMode('practice')} /> Practice <small>Take your time</small></label>
      <label><input type="radio" name="mode" value="exam" checked={mode === 'exam'} onChange={() => setMode('exam')} /> Exam <small>Six minutes</small></label>
    </fieldset>
    <button className="primary-action" type="button" disabled={starting} onClick={() => {
      setStarting(true);
      void store.startFromTap(mode).finally(() => setStarting(false));
    }}>{starting ? 'Starting…' : 'Start tasting'}</button>
    </>}
    <p className="color-note">Turn off Night Shift for accurate color.</p>
    <footer className="history-footer">
      <span>{store.historyCount()} rounds on this device</span>
      <div>{store.tutorialDone() && <button type="button" disabled={starting || !!resumable} onClick={() => {
        setStarting(true);
        void store.startTutorialFromTap().finally(() => setStarting(false));
      }}>Replay the tutorial</button>}
      <button type="button" onClick={store.openCredits}>Photo credits</button>
      <button type="button" onClick={() => downloadHistory(store)}>Export history</button>
      <button type="button" onClick={() => confirmResetHistory(store)}>Reset history</button></div>
    </footer>
  </main>;
}
