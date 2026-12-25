// Online learning from the user's ratings. It only changes display order: never labels, disagreements or the foundation.
import { tokens } from './text.js';

export const ADAPT_KEY = 'nous.adapt';
export const fresh = () => ({ weights: {}, rated: {}, recent: [] });
const features = c => [...new Set(['bias', `node:${c.node}`, `class:${c.classification}`, ...tokens(c.text).slice(0, 12).map(t => `word:${t}`)])];

export const predict = (state, claim) =>
  1 / (1 + Math.exp(-features(claim).reduce((s, f) => s + (Object.hasOwn(state.weights, f) ? state.weights[f] : 0), 0)));

// The guess is scored before learning from the answer, so the accuracy figure is not self-graded.
export function learn(state, claim, useful) {
  if (Object.hasOwn(state.rated, claim.id)) return state;
  const p = predict(state, claim), weights = {};
  // Old lessons fade, so behaviour keeps changing as your judgements change.
  for (const [f, w] of Object.entries(state.weights)) weights[f] = w * 0.995;
  for (const f of features(claim)) weights[f] = Math.max(-4, Math.min(4, (Object.hasOwn(weights, f) ? weights[f] : 0) + 0.3 * ((useful ? 1 : 0) - p)));
  return {
    weights: Object.fromEntries(Object.entries(weights).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 500)),
    rated: Object.fromEntries([...Object.entries(state.rated), [claim.id, useful]].slice(-500)),
    recent: [...state.recent, { guess: p >= 0.5, useful }].slice(-50)
  };
}

// Scores for ordering; some noise so that low-ranked claims still get a chance to be seen.
export const scores = (state, claims, random = Math.random) =>
  Object.fromEntries(claims.map(c => [c.id, predict(state, c) + (state.recent.length ? random() * 0.15 : 0)]));

export function stats(state) {
  const n = state.recent.length, up = state.recent.filter(r => r.useful).length;
  return { n, accuracy: n ? state.recent.filter(r => r.guess === r.useful).length / n : 0, baseline: n ? Math.max(up, n - up) / n : 0 };
}

export function loadAdapt(storage) {
  try {
    const v = JSON.parse(storage.getItem(ADAPT_KEY));
    const entries = (o, ok) => Object.fromEntries(Object.entries(o || {}).filter(([, x]) => ok(x)).slice(0, 500));
    return { weights: entries(v.weights, Number.isFinite), rated: entries(v.rated, x => typeof x === 'boolean'),
      recent: v.recent.filter(r => typeof r?.guess === 'boolean' && typeof r.useful === 'boolean').slice(-50) };
  } catch { return fresh(); }
}
