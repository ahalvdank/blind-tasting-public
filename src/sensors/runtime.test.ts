import { detectRuntime } from './runtime';
const base = { userAgent: '', maxTouchPoints: 0, displayModeStandalone: false, capacitorNative: false };
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15';
test.each([
  [{ ...base, userAgent: IPHONE }, 'ios-safari'],
  [{ ...base, userAgent: IPHONE, standalone: true }, 'ios-pwa'],
  [{ ...base, userAgent: IPHONE, displayModeStandalone: true }, 'ios-pwa'],
  [{ ...base, userAgent: IPHONE, capacitorNative: true }, 'ios-webview'],
  [{ ...base, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 }, 'ios-safari'], // iPadOS
  [{ ...base, userAgent: 'Mozilla/5.0 (Linux; Android 15)' }, 'android'],
  [{ ...base, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }, 'desktop'],
])('%o -> %s', (env, expected) => expect(detectRuntime(env)).toBe(expected));
