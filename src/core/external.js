// Manual bring-your-own-answer mode: no API, no network. NOUS cannot verify who wrote a pasted answer.
import { classify } from './epistemic.js';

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
