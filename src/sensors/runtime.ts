import type { Vec3 } from './frame';
export type Runtime = 'ios-safari' | 'ios-pwa' | 'ios-webview' | 'android' | 'desktop';
export interface RuntimeEnv { userAgent: string; maxTouchPoints: number; standalone?: boolean; displayModeStandalone: boolean; capacitorNative: boolean }
export function detectRuntime(env: RuntimeEnv): Runtime {
  const ios = /iPhone|iPad|iPod/.test(env.userAgent) || (/Macintosh/.test(env.userAgent) && env.maxTouchPoints > 1);
  if (ios) {
    if (env.capacitorNative) return 'ios-webview';
    return env.standalone || env.displayModeStandalone ? 'ios-pwa' : 'ios-safari';
  }
  return /Android/.test(env.userAgent) ? 'android' : 'desktop';
}
export function currentRuntimeEnv(win: Window): RuntimeEnv {
  const cap = (win as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return {
    userAgent: win.navigator.userAgent, maxTouchPoints: win.navigator.maxTouchPoints,
    standalone: (win.navigator as unknown as { standalone?: boolean }).standalone,
    displayModeStandalone: win.matchMedia?.('(display-mode: standalone)').matches ?? false,
    capacitorNative: cap?.isNativePlatform?.() ?? false,
  };
}
const ID: Vec3 = { x: 1, y: 1, z: 1 };
export const SIGN_TABLE: Record<Runtime, { sign: Vec3; verified: boolean }> = {
  'ios-safari': { sign: ID, verified: false }, 'ios-pwa': { sign: ID, verified: false }, 'ios-webview': { sign: ID, verified: false },
  android: { sign: ID, verified: false }, desktop: { sign: ID, verified: false },
};
