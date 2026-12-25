import { isNegated, overlap, tokens } from './text.js';
import { classify } from './epistemic.js';

export const statements = text => (String(text).match(/[^.!?।\n]+[.!?।]*/g) || [])
  .map(s => s.trim()).filter(s => s && !s.endsWith('?'));

// Antonym pairs: the second word counts as the first with its polarity flipped.
const ANTONYMS = new Map([['unsafe','safe'],['false','true'],['decrease','increase'],['fall','rise'],['bad','good'],
  ['impossible','possible'],['expensive','cheap'],['unhealthy','healthy'],['harmful','beneficial'],['ineffective','effective']]);
function canonical(text) {
  let flipped = isNegated(text);
  const words = tokens(text).map(w => { if (!ANTONYMS.has(w)) return w; flipped = !flipped; return ANTONYMS.get(w); });
  return { words: words.join(' '), flipped };
}

// Polarity heuristic: near-identical wording where exactly one side is reversed.
export function conflicts(a, b) {
  const x = canonical(a), y = canonical(b);
  return x.flipped !== y.flipped && overlap(x.words, y.words) >= 0.6;
}

// Stored disagreements plus the challenges the user has added, and who disagrees with whom.
export function disagreements(record) {
  const yours = record.claims.filter(c => c.relation?.type === 'contradicts').flatMap(c => {
    const target = record.claims.find(t => t.id === c.relation.to);
    return target ? [{ type: 'your challenge', a: target.text, b: c.text, claimIds: [target.id, c.id], explanation: 'You marked these as conflicting. Both are kept.' }] : [];
  });
  const nodes = record.claims.filter(c => c.node !== 'you');
  const between = nodes.flatMap((a, i) => nodes.slice(i + 1)
    .filter(b => a.node !== b.node && (a.pasted || b.pasted) && conflicts(a.text, b.text))
    .map(b => ({ type: 'possible conflict', a: a.text, b: b.text, claimIds: [a.id, b.id], explanation: 'Similar wording with opposite meaning between roles. Heuristic only.' })));
  return [...record.contradictions, ...between, ...yours];
}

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
