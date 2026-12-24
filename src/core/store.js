import { LIMITS, cleanRecord, merge } from './memory.js';
import { cleanEvolving } from './identity.js';

export const KEY = 'nous.prototype.0.3';
export const OLD_KEY = 'nous.prototype.0.2';
const FORMAT = 'NOUS_MEMORY_ARCHIVE';
const records = list => (Array.isArray(list) ? list : []).map(cleanRecord).filter(Boolean);

export function load(storage) {
  let raw = null;
  try {
    raw = storage.getItem(KEY);
    const old = raw === null;
    if (old) raw = storage.getItem(OLD_KEY);
    if (raw === null) return { memories: [], identity: cleanEvolving(), warning: '' };
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || (data.memories !== undefined && !Array.isArray(data.memories))) throw new Error('shape');
    return { memories: merge([], records(data.memories)), identity: cleanEvolving(data.identity), warning: '' };
  } catch {
    let kept = false;
    try { if (raw !== null) { storage.setItem(`${KEY}.corrupt`, raw); kept = true; } } catch { /* storage unavailable */ }
    return { memories: [], identity: cleanEvolving(), warning: `Stored data could not be read.${kept ? ' A copy was kept under a backup key.' : ''}` };
  }
}
export function save(storage, { memories, identity }) {
  try { storage.setItem(KEY, JSON.stringify({ memories, identity })); return ''; }
  catch { return 'Could not save: browser storage is full or blocked. Export your archive.'; }
}
export const exportArchive = ({ memories, identity }) =>
  JSON.stringify({ format: FORMAT, version: 2, exportedAt: new Date().toISOString(), memories, identity });

export function importArchive(text, state) {
  if (new TextEncoder().encode(text).length > LIMITS.bytes) throw new Error('Archive exceeds 2 MB.');
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('File is not valid JSON.'); }
  if (data?.format !== FORMAT || ![1, 2].includes(data.version) || !Array.isArray(data.memories)) throw new Error('Unrecognised archive format.');
  if (data.memories.length > LIMITS.records) throw new Error(`Archive has more than ${LIMITS.records} records.`);
  const incoming = records(data.memories);
  const memories = merge(state.memories, incoming);
  // Identity is deliberately not imported: a file must not rewrite it.
  return { memories, identity: state.identity, added: memories.length - state.memories.length, skipped: data.memories.length - incoming.length };
}
