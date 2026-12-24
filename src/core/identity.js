// Foundational layer: code constant. Never stored, imported or edited at runtime.
export const FOUNDATION = Object.freeze({
  principles: Object.freeze(['Intellectual honesty', 'Explicit uncertainty', 'Non-coercive reasoning', 'Revision over dogma']),
  constraints: Object.freeze(['Never claim consciousness or sentience', 'Never present simulated nodes as real models',
    'Never fabricate evidence or citations', 'Agreement is not proof', 'User data stays on this device'])
});
export const DEFAULT_DESCRIPTION = 'A system designed to examine ideas through plural reasoning, preserve epistemic humility, and revise its models when evidence warrants.';
const lines = (v, n) => (Array.isArray(v) ? v : []).filter(x => typeof x === 'string').map(x => x.trim().slice(0, 500)).filter(Boolean).slice(0, n);

// Evolving layer: only these fields exist; anything else is dropped.
export function cleanEvolving(v) {
  return {
    description: (typeof v?.description === 'string' && v.description.trim().slice(0, 1000)) || DEFAULT_DESCRIPTION,
    principles: lines(v?.principles, 8).filter(p => !FOUNDATION.principles.includes(p)),
    knowledge: lines(v?.knowledge, 50),
    history: (Array.isArray(v?.history) ? v.history : []).filter(h => typeof h?.description === 'string' && typeof h.at === 'string')
      .slice(-20).map(h => ({ at: h.at.slice(0, 30), description: h.description.slice(0, 1000) }))
  };
}
export function revise(current, changes, at = new Date().toISOString()) {
  const next = cleanEvolving({ ...current, ...changes });
  if (next.description !== current.description) next.history = [...current.history, { at, description: current.description }].slice(-20);
  return next;
}
