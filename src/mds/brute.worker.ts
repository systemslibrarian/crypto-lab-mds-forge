/// <reference lib="webworker" />
/** Runs the 16.8-million-input brute force off the main thread; the page enforces the time budget by terminating it. */
import { bruteBranch } from './brute';

self.onmessage = (e: MessageEvent<{ id: number; M: number[][] }>) => {
  const t0 = performance.now();
  const r = bruteBranch(e.data.M);
  (self as unknown as Worker).postMessage({ id: e.data.id, ...r, ms: Math.round(performance.now() - t0) });
};
