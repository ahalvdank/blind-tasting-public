import '@testing-library/jest-dom/vitest';
import { fakeCtx } from './fakeCtx';

HTMLCanvasElement.prototype.getContext = (() => fakeCtx()) as unknown as typeof HTMLCanvasElement.prototype.getContext;
beforeEach(() => window.localStorage.clear());
window.scrollTo = (() => {}) as typeof window.scrollTo; // jsdom does not implement it
