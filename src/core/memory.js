import { normalize, tokens, hash } from './text.js';
import { CLASSES } from './epistemic.js';

export const LIMITS = { bytes: 2 * 1024 * 1024, records: 200, question: 2000, field: 3000, claims: 60 };
const str = (v, max = LIMITS.field) => typeof v === 'string' ? v.slice(0, max) : '';

function cleanClaim(c) {
  if (!c || !str(c.text) || !str(c.id) || !CLASSES.includes(c.classification)) return null;
  const source = str(c.source, 500).trim();
  return {
    id: str(c.id, 80), node: str(c.node, 30), text: str(c.text), reasoning: str(c.reasoning),
    classification: c.classification === 'verified' && !source ? 'assumption' : c.classification,
    ...(source && { source, original: CLASSES.includes(c.original) ? c.original : 'assumption' }),
    ...(c.pasted === true && { pasted: true }),
    ...(['supports', 'contradicts'].includes(c.relation?.type) && { relation: { type: c.relation.type, to: str(c.relation.to, 80) } }),
    conflictsWith: Array.isArray(c.conflictsWith) ? c.conflictsWith.slice(0, 10).map(x => str(x, 80)) : []
  };
}

export function cleanRecord(r) {
  const question = str(r?.question, LIMITS.question).trim();
  if (!question || Number.isNaN(Date.parse(r.createdAt))) return null;
  return {
    id: str(r.id, 80) || hash(question), question, createdAt: new Date(r.createdAt).toISOString(),
    claims: (Array.isArray(r.claims) ? r.claims : []).slice(0, LIMITS.claims).map(cleanClaim).filter(Boolean),
    contradictions: (Array.isArray(r.contradictions) ? r.contradictions : []).slice(0, 30)
      .map(c => ({ type: str(c?.type, 40), a: str(c?.a), b: str(c?.b), explanation: str(c?.explanation) })).filter(c => c.a && c.b)
  };
}

// One record per normalised question. The existing record wins, so user annotations survive imports.
export function merge(existing, incoming) {
  const seen = new Map();
  for (const r of [...existing, ...incoming]) {
    const key = normalize(r.question) || r.question;
    if (!seen.has(key)) seen.set(key, r);
  }
  const ids = new Set();
  return chronological([...seen.values()]).slice(0, LIMITS.records)
    .map(r => { let id = r.id; while (ids.has(id)) id += 'x'; ids.add(id); return id === r.id ? r : { ...r, id }; });
}

export const chronological = (list, newestFirst = true) =>
  [...list].sort((a, b) => (newestFirst ? -1 : 1) * a.createdAt.localeCompare(b.createdAt));

export function search(list, query) {
  const q = [...new Set(tokens(query))];
  if (!q.length) return chronological(list);
  const docs = list.map(r => ({ r, head: tokens(r.question), body: tokens(r.claims.map(c => c.text).join(' ')) }));
  const weight = t => Math.log(1 + list.length / (1 + docs.filter(d => d.head.includes(t) || d.body.includes(t)).length));
  const weights = q.map(weight);
  return docs.map(d => ({ r: d.r, score: q.reduce((s, t, i) =>
      s + weights[i] * (d.head.some(w => w.startsWith(t)) ? 3 : d.body.some(w => w.startsWith(t)) ? 1 : 0), 0) }))
    .filter(d => d.score > 0)
    .sort((a, b) => b.score - a.score || b.r.createdAt.localeCompare(a.r.createdAt))
    .map(d => d.r);
}
