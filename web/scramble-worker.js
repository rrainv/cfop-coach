// Makes scrambles in the background, so that the page never waits for a solver.
import { make } from './random-state.js';
self.onmessage = e => {
  const { id, kind } = e.data;
  try { self.postMessage({ id, scramble: make(kind) }); } catch (err) { self.postMessage({ id, error: err.message }); }
};
