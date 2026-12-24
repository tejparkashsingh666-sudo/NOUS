const STOP = new Set('the a an is are was were be been to of in on for and or it this that these those do does did will would can could should may might i we you they he she what why how which who with as at by from'.split(' '));
const NEG = /\b(not|no|never|cannot|none|without)\b|n['’]t\b/i;

export const normalize = s => String(s).toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}\s'’]/gu, ' ').replace(/\s+/g, ' ').trim();
export const tokens = s => normalize(s.replace(/\b(can)not\b/gi, '$1').replace(/n['’]t\b/gi, ''))
  .split(' ').filter(w => w && !STOP.has(w) && !['not', 'no', 'never', 'none', 'without'].includes(w))
  .map(w => w.length > 3 ? w.replace(/s$/, '') : w);
export const isNegated = s => NEG.test(s);
export function overlap(a, b) {
  const x = new Set(tokens(a)), y = new Set(tokens(b));
  const shared = [...x].filter(t => y.has(t)).length;
  return shared ? shared / (x.size + y.size - shared) : 0;
}
export function hash(s) {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return (h >>> 0).toString(36);
}
