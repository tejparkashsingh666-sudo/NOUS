// Manual bring-your-own-answer mode: no API, no network. NOUS cannot verify who wrote a pasted answer.
import { classify } from './epistemic.js';
import { hash } from './text.js';

export const prompt = (node, question) => `Task: ${node.role.toLowerCase()} of the question below. Work independently.
Reply only with up to 8 short claims, one per line. Start each with [assumption], [hypothesis], [opinion] or [unknown].
Do not invent sources.

Question: ${question}`;

export function parse(node, answer, stamp = Date.now().toString(36)) {
  return String(answer).slice(0, 8000).split('\n').map(line => {
    const bare = line.replace(/^[\s>*#•\-]*(\d+[.)]\s*)?/, '').replace(/\*\*/g, '');
    const tag = bare.match(/^\[(assumption|hypothesis|opinion|unknown)\]\s*:?\s*/i);
    const text = (tag ? bare.slice(tag[0].length) : bare).trim().slice(0, 500);
    return { text, tag: tag?.[1].toLowerCase() };
  }).filter(c => c.text.length > 3 && !c.text.endsWith(':')).slice(0, 8).map((c, i) => ({
    id: `${node}-p${i + 1}-${stamp}`, node, pasted: true, text: c.text,
    reasoning: 'Pasted by you from outside NOUS; the author is not verified.',
    classification: c.tag || classify(c.text), conflictsWith: []
  }));
}

// Replace one role's claims, dropping disagreements that referred to the old ones.
export function applyAnswer(record, node, claims) {
  const old = record.claims.filter(c => c.node === node);
  const ids = new Set(old.map(c => c.id)), texts = new Set(old.map(c => c.text));
  return {
    ...record,
    claims: [...record.claims.filter(c => c.node !== node).map(c => {
      const { relation, ...rest } = c;
      return { ...(ids.has(relation?.to) ? rest : c), conflictsWith: c.conflictsWith.filter(id => !ids.has(id)) };
    }), ...claims],
    contradictions: record.contradictions.filter(d => !texts.has(d.a) && !texts.has(d.b))
  };
}

// Second round, after the independent answers: ask one AI which claims clash in meaning.
export const label = claim => `c${hash(claim.id).slice(0, 5)}`;

export const crossPrompt = record => `Find pairs of claims below that contradict each other in meaning. Do not decide who is right and do not force agreement.
Reply only with one line per pair, in the form: label vs label: short reason
If there are none, reply: none

Question: ${record.question}

${record.claims.map(c => `${label(c)}: ${c.text.replace(/\s+/g, ' ')}`).join('\n')}`;

export function applyReview(record, answer) {
  const byLabel = new Map(record.claims.map(c => [label(c), c]));
  const seen = new Set(record.contradictions.map(d => [d.a, d.b].sort().join('\n')));
  const found = [], links = [];
  for (const m of String(answer).slice(0, 8000).matchAll(/\b(c[0-9a-z]{1,5})\b\W{0,6}vs\.?\W{0,6}(c[0-9a-z]{1,5})\b[\s*:–—-]*([^\n]*)/gi)) {
    const a = byLabel.get(m[1].toLowerCase()), b = byLabel.get(m[2].toLowerCase());
    if (!a || !b || a === b || record.contradictions.length + found.length >= 30) continue;
    const key = [a.text, b.text].sort().join('\n');
    if (seen.has(key)) continue;
    seen.add(key); links.push([a.id, b.id]);
    found.push({ type: 'reported by pasted review', a: a.text, b: b.text, explanation: `${m[3].trim().slice(0, 400) || 'No reason given.'} (Unchecked.)` });
  }
  const claims = record.claims.map(c => ({ ...c, conflictsWith: [...new Set([...c.conflictsWith,
    ...links.filter(l => l.includes(c.id)).map(l => l[0] === c.id ? l[1] : l[0])])].slice(0, 10) }));
  return { added: found.length, record: { ...record, claims, contradictions: [...record.contradictions, ...found] } };
}
