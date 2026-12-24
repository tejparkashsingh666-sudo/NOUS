import { NODES } from './core/nodes.js';
import { deliberate } from './core/pipeline.js';
import { normalize } from './core/text.js';
import { LABELS } from './core/epistemic.js';
import { LIMITS, merge, search, chronological, cleanRecord } from './core/memory.js';
import { FOUNDATION, revise } from './core/identity.js';
import { load, save, exportArchive, importArchive } from './core/store.js';

const $ = id => document.getElementById(id);
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let storage;
try { storage = window.localStorage; } catch { storage = { getItem() { throw new Error(); }, setItem() { throw new Error(); } }; }
let state = load(storage);
let openId = null;

const say = msg => { $('error').textContent = msg; };
const commit = () => { const err = save(storage, state); if (err) say(err); };
const nameOf = id => NODES.find(n => n.id === id)?.name || id;

const card = (node, i, body = '', status = 'STANDBY') =>
  `<article class="node-card${body ? ' complete' : ''}"><span class="node-index">0${i + 1}</span><h3>${esc(node.name)}</h3><p>${esc(node.role)}</p><span class="node-state">${status}</span>${body}</article>`;

const claimHtml = (c, all) => `<li><b>${esc(c.text)}</b><span class="tag ${esc(c.classification)}">${LABELS[c.classification]}</span>
<details><summary>Provenance</summary><p>Origin: ${esc(nameOf(c.node))} (simulated)<br>Reasoning: ${esc(c.reasoning)}<br>
Disagrees with: ${esc(c.conflictsWith.map(id => nameOf(all.find(x => x.id === id)?.node || id)).join(', ') || 'none detected')}${c.source ? `<br>Your source (not checked by NOUS): ${esc(c.source)}` : ''}</p>
<button class="text-btn" data-verify="${esc(c.id)}">${c.source ? 'Remove verified mark' : 'Mark verified with a source'}</button></details></li>`;

function show(record) {
  openId = record?.id ?? null;
  $('synthesis').classList.toggle('hidden', !record);
  $('nodes').innerHTML = NODES.map((n, i) => {
    const claims = record?.claims.filter(c => c.node === n.id) || [];
    return claims.length ? card(n, i, `<div class="output"><ul>${claims.map(c => claimHtml(c, record.claims)).join('')}</ul></div>`, 'SIMULATED OUTPUT') : card(n, i);
  }).join('');
  if (!record) return;
  const list = items => items.map(x => `<li>${x}</li>`).join('') || '<li>None detected. This does not mean none exist.</li>';
  $('synthesisBody').innerHTML = `<div class="synthesis-box"><p class="synthesis-summary">${esc(record.question)}</p>
<div class="synthesis-columns"><section><h4>OPEN DISAGREEMENTS</h4><ul>${list(record.contradictions.map(c => `<b>${esc(c.type)}</b><br>A: ${esc(c.a)}<br>B: ${esc(c.b)}<br><small>${esc(c.explanation)}</small>`))}</ul></section>
<section><h4>UNKNOWNS</h4><ul>${list(record.claims.filter(c => c.classification === 'unknown').map(c => esc(c.text)))}</ul></section></div>
<p class="caveat">Simulated perspectives are not independent authorities. Labels and conflict checks are heuristics, not verification.${record.claims.length ? '' : ' This 0.2 record has no provenance; run the question again.'}</p></div>`;
}

function renderMemory() {
  const query = $('search').value.trim(), sort = $('sort').value;
  let list = search(state.memories, query);
  if (sort !== 'relevance' || !query) list = chronological(list, sort !== 'oldest');
  $('memoryCount').textContent = `${state.memories.length} RECORDS`;
  $('memoryList').innerHTML = list.map(m => `<div class="memory-item"><button data-delete="${esc(m.id)}" aria-label="Delete memory">×</button><button class="open" data-open="${esc(m.id)}"><strong>${esc(m.question)}</strong><small>${esc(new Date(m.createdAt).toLocaleString())}</small></button></div>`).join('')
    || `<p class="empty">${query ? 'No matching thoughts.' : 'No thoughts archived yet.'}</p>`;
}

function renderIdentity() {
  $('identityText').textContent = state.identity.description;
  $('foundation').innerHTML = [...FOUNDATION.principles, ...FOUNDATION.constraints].map(p => `<span>${esc(p)}</span>`).join('');
  const own = [...state.identity.principles.map(p => `Principle: ${p}`), ...state.identity.knowledge.map(k => `Note (unverified): ${k}`)];
  $('evolving').innerHTML = own.map(p => `<span>${esc(p)}</span>`).join('');
}

async function run() {
  const question = $('question').value.trim();
  say('');
  if (!question) return say('Enter a question before initiating analysis.');
  if (question.length > LIMITS.question) return say('The question exceeds the 2,000-character limit.');
  $('thinkBtn').disabled = true;
  try {
    const found = state.memories.find(m => normalize(m.question) === normalize(question) && normalize(question));
    if (found?.claims.length) { show(found); return say('Already archived: showing the saved analysis.'); }
    const { outputs, synthesis } = await deliberate(question, state.memories);
    const record = cleanRecord({ id: found ? found.id : crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, question,
      createdAt: new Date().toISOString(), claims: outputs.flatMap(o => o.claims), contradictions: synthesis.contradictions });
    state.memories = merge([record], state.memories.filter(m => m.id !== record.id));
    show(record); commit(); renderMemory();
  } catch (e) { say(`Analysis failed: ${e.message}`); }
  finally { $('thinkBtn').disabled = false; }
}

$('thinkBtn').onclick = run;
$('question').oninput = () => { $('charCount').textContent = `${$('question').value.length} / 2,000`; };
$('search').oninput = $('sort').onchange = renderMemory;
$('memoryList').onclick = e => {
  const del = e.target.closest('[data-delete]'), open = e.target.closest('[data-open]');
  if (del && confirm('Delete this memory?')) {
    state.memories = state.memories.filter(m => m.id !== del.dataset.delete);
    if (openId === del.dataset.delete) show(null);
    commit(); renderMemory();
  } else if (open) { show(state.memories.find(m => m.id === open.dataset.open)); $('nodes').scrollIntoView({ behavior: 'smooth' }); }
};
$('nodes').onclick = e => {
  const button = e.target.closest('[data-verify]');
  if (!button) return;
  const record = state.memories.find(m => m.id === openId);
  const claim = record?.claims.find(c => c.id === button.dataset.verify);
  if (!claim) return;
  if (claim.source) { claim.classification = claim.original; delete claim.source; delete claim.original; }
  else {
    const source = prompt('What source or check verifies this claim? NOUS will not validate it.')?.trim();
    if (!source) return;
    Object.assign(claim, { original: claim.classification, classification: 'verified', source: source.slice(0, 500) });
  }
  commit(); show(record);
};
$('exportBtn').onclick = () => {
  const url = URL.createObjectURL(new Blob([exportArchive(state)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: 'nous-memory-archive.json' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('importBtn').onclick = () => $('importFile').click();
$('importFile').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > LIMITS.bytes) throw new Error('Archive exceeds 2 MB.');
    const result = importArchive(await file.text(), state);
    state.memories = result.memories; commit(); renderMemory(); show(null);
    say(`Imported ${result.added} new record(s); ${result.skipped} invalid skipped.`);
  } catch (err) { say(`Import failed: ${err.message}`); }
  e.target.value = '';
};
$('clearBtn').onclick = () => {
  if (!confirm('Permanently clear all NOUS memories in this browser? Export first for a backup.')) return;
  state.memories = []; commit(); renderMemory(); show(null);
};
const openDialog = () => {
  $('identityInput').value = state.identity.description;
  $('principlesInput').value = state.identity.principles.join('\n');
  $('knowledgeInput').value = state.identity.knowledge.join('\n');
  $('settingsDialog').showModal();
};
$('settingsBtn').onclick = $('editIdentity').onclick = openDialog;
$('saveIdentity').onclick = () => {
  state.identity = revise(state.identity, { description: $('identityInput').value,
    principles: $('principlesInput').value.split('\n'), knowledge: $('knowledgeInput').value.split('\n') });
  commit(); renderIdentity();
};
renderIdentity(); renderMemory(); show(null);
if (state.warning) say(state.warning);
if ('serviceWorker' in navigator && location.protocol !== 'file:')
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(e => say(`Offline mode unavailable: ${e.message}`));
