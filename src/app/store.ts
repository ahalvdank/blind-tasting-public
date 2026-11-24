import { WINES, wineProfile } from '../data/wines';
import { TUTORIAL_SEED, TUTORIAL_WINE } from '../tutorial/steps';
import { faultsFor } from '../data/faults';
import type { WineInstance } from '../data/types';
import type { EventLog } from '../debug/eventLog';
import { loadTrace, replayTrace } from '../debug/replay';
import { DEFAULT_CALIBRATION, type Calibration } from '../gestures/calibration';
import { createGestureEngine, type EngineLive, type GestureEngine } from '../gestures/engine';
import { newRound, reduce, roundInstance } from '../round/reducer';
import { shouldAutoSubmit } from '../round/timer';
import type { Mode, RoundAction, RoundState } from '../round/types';
import { scoreRound } from '../scoring/score';
import type { ScoreReport } from '../scoring/types';
import { createBus, type FrameBus } from '../sensors/bus';
import { startDeviceSensors, type DeviceWindow, type StartResult } from '../sensors/device';
import { createManualPose, createPlayer, type Clock, type ManualPose, type Player } from '../sensors/manual';
import { currentRuntimeEnv, detectRuntime } from '../sensors/runtime';
import { appendHistory, exportHistory, loadHistory, resetHistory, setSelfGrade } from '../storage/history';
import type { KV } from '../storage/kv';
import { clearRound, loadRound, saveRound } from '../storage/roundStore';
import type { AppParams } from './params';

export type Screen = 'home' | 'calibrate' | 'round' | 'results' | 'credits' | 'cue';
export interface AppSnapshot { screen: Screen; round: RoundState | null; sensor: StartResult | null; report: ScoreReport | null; historyId?: string; tutorial?: boolean }
export const TUTORIAL_KEY = 'bt.tutorial.v1';
export interface AppStore {
  getSnapshot(): AppSnapshot; subscribe(fn: () => void): () => void;
  bus: FrameBus; engine: GestureEngine; player: Player; pose: ManualPose; log: EventLog;
  startFromTap(mode: Mode): Promise<void>;
  /** Continue the saved round; the tap re-requests motion permission, as iOS requires. */
  resumeFromTap(): Promise<void>;
  /** A guided practice round on the teaching wine. */
  startTutorialFromTap(): Promise<void>;
  /** Close the guide and remember it on this device; the round carries on. */
  finishTutorial(): void;
  tutorialDone(): boolean;
  finishCalibration(c: Calibration | null): void;
  /** Drop the saved round from Home before starting a new one. */
  discardRound(): void;
  /** Abandon the round in progress without scoring it. */
  endRound(): void;
  dispatch(a: RoundAction): void; submit(reason: 'user' | 'timeout'): void;
  setSelfGrade(v: 0 | 1): void; goHome(): void; tick(now: number): void;
  openCredits(): void;
  openCue(): void; closeCue(): void;
  live(): EngineLive; instance(): WineInstance | null; now(): number;
  historyCount(): number; exportHistory(): string; resetHistory(): void; dispose(): void;
}

export function createAppStore(deps: { kv: KV; log: EventLog; win: DeviceWindow & Window; params: AppParams; clock: Clock; rng?: () => number }): AppStore {
  const { kv, log, win, params, clock } = deps;
  const rng = deps.rng ?? Math.random;
  const bus = createBus(), engine = createGestureEngine();
  const player = createPlayer(bus, clock), pose = createManualPose(bus, clock, player);
  const listeners = new Set<() => void>();
  let snap: AppSnapshot = { screen: 'home', round: null, sensor: null, report: null };
  let timer: number | undefined, pendingMode: Mode = params.mode ?? 'practice', cueReturn: Screen = 'home';
  let starting = false;
  let afterCalibration: () => void = () => enterRound(pendingMode);
  let cachedInstance: WineInstance | null = null, cachedRoundId: string | undefined;
  const emit = (next: AppSnapshot) => { snap = next; listeners.forEach((fn) => fn()); };
  const currentInstance = () => {
    if (!snap.round) return null;
    if (cachedRoundId !== snap.round.id) {
      cachedInstance = roundInstance(snap.round); cachedRoundId = snap.round.id;
    }
    return cachedInstance;
  };
  const stopTimer = () => { if (timer !== undefined) clock.clearTimeout(timer); timer = undefined; };
  const armTimer = () => {
    stopTimer();
    if (snap.round?.mode !== 'exam' || snap.round.phase !== 'tasting') return;
    timer = clock.setTimeout(() => { tick(clock.now()); armTimer(); }, 1000);
  };
  const linkedFault = (wineId: string): string | null | undefined => {
    const f = params.fault;
    if (f === undefined || f === null || faultsFor(wineProfile(wineId)).some((x) => x.id === f)) return f;
    log.add('warn', `ignoring ?fault=${f}: ${wineId} cannot carry it`);
    return undefined;
  };
  const enterRound = (mode: Mode, fixed?: { wineId: string; seed: number; fault: null }) => {
    const wineId = fixed?.wineId ?? params.wine ?? WINES[Math.floor(rng() * WINES.length)]!.id;
    const seed = fixed?.seed ?? params.seed ?? Math.floor(rng() * 0x100000000);
    const fault = fixed ? fixed.fault : linkedFault(wineId);
    const startedAt = clock.now();
    const round = newRound({ id: `${startedAt}-${seed}`, mode, wineId, seed,
      nowYear: new Date(startedAt).getFullYear(), startedAt, ...(fault === undefined ? {} : { fault }) });
    cachedRoundId = undefined;
    saveRound(kv, round);
    emit({ ...snap, screen: 'round', round, report: null });
    if (snap.sensor?.mode === 'manual') pose.start();
    armTimer();
    if (params.replay) {
      void loadTrace(params.replay, fetch).then((trace) => replayTrace(trace, player))
        .catch((err) => log.add('warn', 'trace replay failed', String(err)));
    }
  };
  const resumeRound = () => {
    emit({ ...snap, screen: 'round', report: null });
    if (snap.sensor?.mode === 'manual') pose.start();
    armTimer();
  };
  const stopInput = () => {
    stopTimer(); pose.stop(); player.cancel();
    if (snap.sensor?.mode === 'sensor') snap.sensor.stop();
  };
  const beginFromTap = async (next: () => void) => {
    if (starting || snap.screen !== 'home') return;
    starting = true;
    try {
      // Created synchronously inside the tap: iOS only shows the permission prompt from a user gesture.
      const sensorPromise: Promise<StartResult> = params.manual
        ? Promise.resolve({ mode: 'manual', reason: 'unsupported', message: 'Manual controls (test mode).' })
        : startDeviceSensors({ win, runtime: detectRuntime(currentRuntimeEnv(win)), bus, log });
      const result = await sensorPromise;
      emit({ ...snap, sensor: result });
      if (result.mode === 'sensor') { afterCalibration = next; emit({ ...snap, screen: 'calibrate' }); }
      else next();
    } finally { starting = false; }
  };
  const dispatch = (a: RoundAction) => {
    if (!snap.round || snap.round.phase === 'submitted') return;
    const round = reduce(snap.round, a);
    saveRound(kv, round);
    emit({ ...snap, round });
  };
  const submit = (reason: 'user' | 'timeout') => {
    if (!snap.round || snap.round.phase === 'submitted') return;
    const round = reduce(snap.round, { type: 'submit', t: clock.now(), reason });
    const inst = currentInstance() ?? roundInstance(round);
    const report = scoreRound(round.answers, inst);
    const finishedAt = clock.now();
    const entry = appendHistory(kv, log, { id: round.id, wineId: round.wineId, mode: round.mode,
      finishedAt, durationMs: Math.max(0, finishedAt - round.startedAt), submitReason: reason,
      autoPoints: report.autoPoints, bySection: report.bySection, selfGraded: report.selfGraded.points });
    clearRound(kv);
    stopTimer(); pose.stop(); player.cancel();
    if (snap.sensor?.mode === 'sensor') snap.sensor.stop();
    log.add('reveal', `round submitted: ${reason}`, { wineId: round.wineId, points: report.autoPoints });
    emit({ ...snap, screen: 'results', round, report, historyId: entry.id, tutorial: false });
  };
  const tick = (now: number) => {
    if (snap.round && shouldAutoSubmit(snap.round, now)) submit('timeout');
    else if (snap.screen === 'round') emit({ ...snap });
  };
  const offBus = bus.subscribe((frame) => {
    if (frame.source === 'sensor' && (pose.active() || player.playing())) return;
    for (const event of engine.push(frame)) {
      if (snap.screen !== 'round') continue; // a round waiting on Home or during calibration takes no gestures
      const live = engine.live();
      log.add('gesture', event.type, { source: event.source, frameTime: event.t, up: frame.up, accel: frame.accel,
        turns: event.type === 'swirl' ? event.turns : undefined, rollRad: live.rollRad, pitchRad: live.pitchRad,
        detector: { ...live.debug } });
      dispatch({ type: event.type, t: clock.now(), source: event.source });
    }
  });

  const saved = loadRound(kv, log);
  if (saved) {
    // After a reload the round waits on Home: resuming is a tap, which is what lets iOS grant motion again.
    snap = { ...snap, screen: 'home', round: saved };
    if (shouldAutoSubmit(saved, clock.now())) submit('timeout');
    else armTimer(); // an exam deadline keeps running while the round waits
  }

  return {
    getSnapshot: () => snap,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    bus, engine, player, pose, log,
    startFromTap(mode) {
      pendingMode = mode;
      return beginFromTap(() => enterRound(mode));
    },
    startTutorialFromTap() {
      pendingMode = 'practice';
      return beginFromTap(() => {
        enterRound('practice', { wineId: TUTORIAL_WINE, seed: TUTORIAL_SEED, fault: null }); // the teaching wine is never faulted
        emit({ ...snap, tutorial: true });
      });
    },
    finishTutorial() {
      kv.set(TUTORIAL_KEY, 'done');
      log.add('info', 'tutorial-finished');
      emit({ ...snap, tutorial: false });
    },
    tutorialDone: () => kv.get(TUTORIAL_KEY) === 'done',
    resumeFromTap() {
      if (snap.round?.phase !== 'tasting') return Promise.resolve();
      return beginFromTap(resumeRound);
    },
    finishCalibration(c) {
      engine.setCalibration(c ?? DEFAULT_CALIBRATION);
      afterCalibration();
    },
    discardRound() {
      stopInput();
      clearRound(kv);
      emit({ ...snap, round: null, report: null });
    },
    endRound() {
      stopInput();
      clearRound(kv);
      log.add('info', 'round-ended');
      emit({ screen: 'home', round: null, sensor: null, report: null });
    },
    dispatch, submit,
    setSelfGrade(v) {
      if (!snap.report || !snap.historyId) return;
      if (v === 1 && !snap.round?.answers.comments.trim()) return;
      setSelfGrade(kv, log, snap.historyId, v);
      emit({ ...snap, report: { ...snap.report, selfGraded: { points: v, max: 1 } } });
    },
    goHome() {
      stopInput();
      const resumable = snap.round?.phase === 'tasting' ? snap.round : null;
      emit({ screen: 'home', round: resumable, sensor: null, report: null });
      if (resumable) armTimer();
    },
    openCredits() { emit({ ...snap, screen: 'credits' }); },
    openCue() { cueReturn = snap.screen; emit({ ...snap, screen: 'cue' }); },
    closeCue() {
      if (snap.screen !== 'cue') return;
      if (snap.round && shouldAutoSubmit(snap.round, clock.now())) { submit('timeout'); return; }
      emit({ ...snap, screen: cueReturn });
    },
    tick, live: () => engine.live(), instance: currentInstance, now: () => clock.now(),
    historyCount: () => loadHistory(kv, log).length,
    exportHistory: () => exportHistory(kv, log),
    resetHistory() { resetHistory(kv); emit({ ...snap }); },
    dispose() { stopTimer(); pose.stop(); player.cancel(); offBus(); if (snap.sensor?.mode === 'sensor') snap.sensor.stop(); listeners.clear(); },
  };
}
