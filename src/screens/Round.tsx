import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { AppSnapshot, AppStore } from '../app/store';
import { log } from '../debug/eventLog';
import { AromaTokens } from '../glass/AromaTokens';
import { GlassCanvas } from '../glass/GlassCanvas';
import { LookCard } from '../glass/LookCard';
import { PalateOverlay } from '../glass/PalateOverlay';
import { remainingMs } from '../round/timer';
import { Sheet } from '../sheet/Sheet';
import { ManualTray } from './ManualTray';
import { Tutorial } from '../tutorial/Tutorial';

function hint(round: NonNullable<AppSnapshot['round']>): string {
  if (round.answers.huePos === undefined || round.answers.intensityPos === undefined) return 'Tilt to inspect the color and rim.';
  if (round.answers.aromas.length === 0) return 'Swirl, then bring the glass to your nose.';
  if (round.answers.acidityPos === undefined) return 'Sip to explore structure.';
  return 'Finish your call on the sheet.';
}

export function Round({ store, snapshot }: { store: AppStore; snapshot: AppSnapshot }) {
  const [confirming, setConfirming] = useState(false);
  const [looking, setLooking] = useState(false);
  const [lookDrag, setLookDrag] = useState(0);
  const [looks, setLooks] = useState(0);
  const [drags, setDrags] = useState(0);
  const tutorialCard = useRef<HTMLDivElement>(null);
  const [tutorialHeight, setTutorialHeight] = useState(0);
  const dragStart = useRef<number | null>(null);
  const sheetScroll = useRef<HTMLDivElement>(null);
  const savedSheetScroll = useRef(0);
  const beginLook = () => { setLooking(true); setLooks((n) => n + 1); log.add('info', 'look-start'); };
  const endLook = () => { setLooking(false); setLookDrag(0); dragStart.current = null; };
  const round = snapshot.round!;
  const inst = store.instance()!;
  // The mini glass is built on the first visit to the sheet, not at round start, so it never competes with the
  // main glass for its first frame; after that it stays mounted and just pauses.
  const [sheetVisited, setSheetVisited] = useState(round.view === 'sheet');
  if (round.view === 'sheet' && !sheetVisited) setSheetVisited(true);
  useLayoutEffect(() => {
    if (round.view === 'sheet' && sheetScroll.current) sheetScroll.current.scrollTop = savedSheetScroll.current;
    // The glass fills the first screen; a scroll carried over from Home (or the sheet) would push it half off.
    if (round.view === 'glass') window.scrollTo(0, 0);
  }, [round.view]);
  // Diagnostics for the black flash on the phone: a page scroll or zoom during a tongue drag shows in the exported log.
  useEffect(() => {
    let last = 0;
    const note = (what: string) => () => {
      const now = performance.now();
      if (now - last < 300) return;
      last = now;
      const vv = window.visualViewport;
      log.add('info', 'viewport', { what, scrollY: Math.round(window.scrollY), top: vv && Math.round(vv.offsetTop), height: vv && Math.round(vv.height), scale: vv?.scale });
    };
    const onScroll = note('scroll'), onResize = note('resize'), onZoom = note('visual-viewport');
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onZoom);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onZoom);
    };
  }, []);
  // The tutorial card sits above the glass; the stage gives up exactly its height so the bottom bar stays put.
  useLayoutEffect(() => {
    const el = tutorialCard.current;
    if (!el || typeof ResizeObserver === 'undefined') { setTutorialHeight(el?.offsetHeight ?? 0); return; }
    const observer = new ResizeObserver(() => setTutorialHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, [snapshot.tutorial]);
  // iOS: Submit is usually tapped with the keyboard up (Comments sits right above it), and a fixed dialog opened
  // mid-keyboard can land off-screen, leaving later taps doing nothing. Close the keyboard first and log the
  // viewport so an exported debug log can say what happened if it recurs.
  const openConfirm = () => {
    const vv = window.visualViewport;
    log.add('info', 'submit-tap', { scrollY: window.scrollY, viewportTop: vv?.offsetTop, viewportHeight: vv?.height, innerHeight: window.innerHeight,
      focused: document.activeElement?.tagName });
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.scrollTo(0, 0);
    setConfirming(true);
  };
  const switchView = (view: 'glass' | 'sheet') => {
    if (round.view === 'sheet') savedSheetScroll.current = sheetScroll.current?.scrollTop ?? 0;
    log.add('info', 'layout-switch', { view });
    store.dispatch({ type: 'view', view });
  };
  const time = remainingMs(round, store.now());
  const seconds = time === undefined ? undefined : Math.ceil(time / 1000);
  const clock = seconds === undefined ? null : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return <main className={`round-screen${round.view === 'sheet' ? ' round-screen-sheet' : ''}`}
    style={{ '--tutorial-h': `${snapshot.tutorial ? tutorialHeight : 0}px` } as CSSProperties}>
    <header className="round-header">
      <div><p className="eyebrow">{round.mode === 'exam' ? 'Exam round' : 'Practice round'}</p><h1>Blind tasting</h1></div>
      <div className="round-header-side">
        {clock && <output className="round-clock" role="timer" aria-label="Time remaining">{clock}</output>}
        <button type="button" className="end-round" onClick={() => {
          if (window.confirm('End this round? It will not be scored.')) store.endRound();
        }}>End round</button>
      </div>
    </header>
    {round.view === 'sheet' && <nav className="round-nav"><button type="button" onClick={() => switchView('glass')}>Show glass</button></nav>}
    {snapshot.sensor?.mode === 'manual' && <p className="sensor-banner" role="status">{snapshot.sensor.message}</p>}
    {snapshot.tutorial && <div ref={tutorialCard} className="tutorial-slot">
      <Tutorial progress={{ looks, swirls: round.swirls, sniffs: round.sniffs, sips: round.sips, drags, view: round.view }} onFinish={store.finishTutorial} />
    </div>}
    {/* Both views stay mounted so switching never tears down and reloads a glass; the hidden one pauses. */}
    <div className="glass-view" hidden={round.view !== 'glass'}>
      <section className="round-glass" data-glass aria-label="Glass">
        <GlassCanvas inst={inst} getLive={store.live} swirlCount={round.swirls} lookProgress={looking ? 1 : 0} lookDrag={lookDrag} paused={round.view !== 'glass'} />
        <LookCard active={looking} seed={inst.seed} />
        <AromaTokens reveals={round.aromas} list={inst.list} intensityPos={inst.aromaIntensityPos} categoryHints={round.swirls > 0}
          masked={new Set(inst.aromas.filter((a) => a.masked).map((a) => a.descriptor))} />
        <PalateOverlay inst={inst} sipAt={round.lastSipAt} now={store.now} onDrag={() => setDrags((n) => n + 1)} />
      </section>
      {/* Thumb reach (spec §5): the phone is held one-handed like a glass, so both glass actions sit at the bottom. */}
      <div className="glass-actions">
        <button className="look-control" type="button"
          onPointerDown={(event) => { event.currentTarget.setPointerCapture?.(event.pointerId); dragStart.current = event.clientX; beginLook(); }}
          onPointerMove={(event) => { if (dragStart.current !== null) setLookDrag(Math.max(-1, Math.min(1, (event.clientX - dragStart.current) / 120))); }}
          onPointerUp={endLook} onPointerCancel={endLook} onLostPointerCapture={endLook} onBlur={endLook}
          onKeyDown={(event) => { if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) { event.preventDefault(); beginLook(); } }}
          onKeyUp={(event) => { if (event.key === ' ' || event.key === 'Enter') endLook(); }}>
          Hold to inspect color
        </button>
        <button type="button" className="primary-action" onClick={() => switchView('sheet')}>Show sheet</button>
      </div>
      <p className="gesture-hint">{hint(round)}</p>
      <ManualTray store={store} sensorMode={snapshot.sensor?.mode === 'sensor'} />
      <p className="gesture-counts" aria-label="Gesture counts">Swirls: {round.swirls} · Noses: {round.sniffs} · Sips: {round.sips}</p>
    </div>
    <div className="sheet-workspace" hidden={round.view !== 'sheet'}>
      <div className="sheet-glass-toolbar">
        <div><p className="eyebrow">Your tasting</p><p className="sheet-glass-hint">Tap the glass to inspect it again.</p></div>
        <button type="button" className="mini-glass-dock" data-mini-glass aria-label="Expand glass" onClick={() => switchView('glass')}>
          {/* Live (spec §5): it moves with the phone while you score; the reducer still ignores gestures here. */}
          {sheetVisited && <GlassCanvas mini inst={inst} getLive={store.live} swirlCount={round.swirls} paused={round.view !== 'sheet'} />}
        </button>
      </div>
      <div className="sheet-scroll" ref={sheetScroll}>
        <Sheet inst={inst} answers={round.answers} onChange={(patch) => store.dispatch({ type: 'answer', patch })} onSubmit={openConfirm} />
      </div>
    </div>
    {confirming && <div className="confirm-backdrop"><div role="dialog" aria-modal="true" aria-label="Submit tasting sheet" className="confirm-card">
      <h2>Ready to reveal?</h2><p>Your sheet will be scored as it stands.</p>
      <button type="button" className="primary-action" autoFocus onClick={() => store.submit('user')}>Confirm submit</button>
      <button type="button" onClick={() => setConfirming(false)}>Keep tasting</button>
    </div></div>}
  </main>;
}
