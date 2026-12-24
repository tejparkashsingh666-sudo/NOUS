import { isNegated, overlap } from './text.js';
import { classify } from './epistemic.js';

export const statements = text => (String(text).match(/[^.!?।\n]+[.!?।]*/g) || [])
  .map(s => s.trim()).filter(s => s && !s.endsWith('?'));

// Polarity heuristic: near-identical wording where exactly one side is negated.
export const conflicts = (a, b) => overlap(a, b) >= 0.6 && isNegated(a) !== isNegated(b);

export function declaredTensions(claims) {
  const out = [];
  claims.forEach((a, i) => claims.slice(i + 1).forEach(b => {
    if (a.topic && a.topic === b.topic && a.stance * b.stance < 0)
      out.push({ type: 'designed tension', a: a.text, b: b.text, claimIds: [a.id, b.id], sources: [a.node, b.node],
        explanation: `Opposing stances on “${a.topic.replaceAll('-', ' ')}”. This tension is built into the simulated roles; neither side is established.` });
  }));
  return out;
}

export function inputConflicts(question, memories = []) {
  const now = statements(question);
  const past = memories.filter(m => m.question !== question)
    .flatMap(m => statements(m.question).map(s => ({ s, from: `memory of ${m.createdAt.slice(0, 10)}` })));
  const out = [];
  now.forEach((a, i) => [...now.slice(i + 1).map(s => ({ s, from: 'this input' })), ...past].forEach(({ s, from }) => {
    if (conflicts(a, s)) out.push({ type: 'possible conflict', a, b: s, claimIds: [], sources: ['this input', from],
      classes: [classify(a), classify(s)], explanation: 'Similar wording with opposite negation. Heuristic only: context may reconcile them.' });
  }));
  return out.slice(0, 20);
}
