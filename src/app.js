import { NODES } from './core/nodes.js';
import { deliberate, inputClaims } from './core/pipeline.js';
import { disagreements } from './core/contradiction.js';
import { prompt as rolePrompt, parse, applyAnswer, crossPrompt, applyReview } from './core/external.js';
import { ADAPT_KEY, fresh, learn, scores, stats, loadAdapt } from './core/adapt.js';
import { report } from './core/report.js';
import { normalize } from './core/text.js';
import { CLASSES, LABELS } from './core/epistemic.js';
import { LIMITS, merge, search, chronological, cleanRecord } from './core/memory.js';
import { FOUNDATION, revise } from './core/identity.js';
import { load, save, exportArchive, importArchive } from './core/store.js';

const $ = id => document.getElementById(id);
const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let storage;
try { storage = window.localStorage; } catch { storage = { getItem() { throw new Error(); }, setItem() { throw new Error(); } }; }
let state = load(storage);
let openId = null;
let adapt = loadAdapt(storage);
let order = { for: null, score: {} };
function renderAdapt() {
  const s = stats(adapt), pct = x => `${Math.round(x * 100)}%`;
  $('adaptStats').textContent = s.n
    ? `Last ${s.n} ratings: NOUS guessed ${pct(s.accuracy)} correctly. Always guessing your commonest answer would score ${pct(s.baseline)}.`
    : 'No ratings yet. Rate claims and NOUS will reorder what it shows you.';
}

const say = msg => { $('error').textContent = msg; };
const commit = () => { const err = save(storage, state); if (err) say(err); };
const nameOf = id => id === 'you' ? 'You' : NODES.find(n => n.id === id)?.name || id;

const card = (node, i, body = '', status = 'STANDBY') =>
  `<article class="node-card${body ? ' complete' : ''}"><span class="node-index">0${i + 1}</span><h3>${esc(node.name)}</h3><p>${esc(node.role)}</p><span class="node-state">${status}</span>${body}</article>`;

function claimHtml(c, record) {
  const all = record.claims;
  const against = disagreements(record).filter(d => d.claimIds?.includes(c.id)).flatMap(d => d.claimIds.filter(id => id !== c.id));
  const ids = [...new Set([...c.conflictsWith, ...against])];
  const target = c.relation && all.find(t => t.id === c.relation.to);
  return `<li><b>${esc(c.text)}</b><span class="tag ${esc(c.classification)}">${LABELS[c.classification]}</span>
${c.node === 'you' ? '' : `<div>${[true, false].map(v => `<button class="text-btn rate" data-rate="${esc(c.id)}" data-useful="${v}" ${Object.hasOwn(adapt.rated, c.id) ? 'disabled' : ''} aria-pressed="${adapt.rated[c.id] === v}">${v ? 'Useful' : 'Not useful'}</button>`).join('')}</div>`}
<details><summary>Provenance</summary><p>Origin: ${esc(nameOf(c.node))}${c.node === 'you' ? '' : c.pasted ? ' role (pasted by you, author unverified)' : ' (simulated)'}<br>Reasoning: ${esc(c.reasoning)}<br>
Disagrees with: ${esc(ids.map(id => { const o = all.find(x => x.id === id); return o ? `${nameOf(o.node)}: ${o.text}` : id; }).join('; ') || 'none detected')}
${target ? `<br>You say it ${esc(c.relation.type)}: ${esc(target.text)}` : ''}${c.source ? `<br>Your source (not checked by NOUS): ${esc(c.source)}` : ''}</p>
<button class="text-btn" data-verify="${esc(c.id)}">${c.source ? 'Remove verified mark' : 'Mark verified with a source'}</button>
${c.id.startsWith('user-') ? `<button class="text-btn danger-text" data-remove="${esc(c.id)}">Remove claim</button>` : ''}</details></li>`;
}

function renderYours(record) {
  $('yours').classList.toggle('hidden', !record);
  if (!record) return;
  $('yourClaims').innerHTML = record.claims.filter(c => c.node === 'you').map(c => claimHtml(c, record)).join('') || '<li>No statements yet. Add one below.</li>';
  $('claimTarget').innerHTML = record.claims.map(c => `<option value="${esc(c.id)}">${esc(`${nameOf(c.node)}: ${c.text.slice(0, 70)}`)}</option>`).join('');
}

function show(record) {
  openId = record?.id ?? null;
  $('synthesis').classList.toggle('hidden', !record);
  if (order.for !== openId) order = { for: openId, score: record ? scores(adapt, record.claims) : {} };
  const score = c => order.score[c.id] ?? 0;
  const best = n => Math.max(0, ...(record?.claims.filter(c => c.node === n.id).map(score) || []));
  $('nodes').innerHTML = [...NODES].sort((a, b) => best(b) - best(a)).map(n => {
    const i = NODES.indexOf(n);
    const claims = (record?.claims.filter(c => c.node === n.id) || []).sort((a, b) => score(b) - score(a));
    return claims.length ? card(n, i, `<div class="output"><ul>${claims.map(c => claimHtml(c, record)).join('')}</ul></div>`, claims[0].pasted ? 'PASTED BY YOU' : 'SIMULATED OUTPUT') : card(n, i);
  }).join('');
  renderYours(record);
  $('external').classList.toggle('hidden', !record);
  if (record) {
    const left = NODES.filter(n => !record.claims.some(c => c.node === n.id && c.pasted));
    const done = NODES.length - left.length;
    if (left.length) $('roleSelect').value = left[0].id;
    $('stepText').textContent = left.length
      ? `${done} of 5 real answers. Copy the ${left[0].name} prompt, ask any AI in a new chat, copy its reply, come back and paste.`
      : 'All five roles have real answers.';
    $('reviewStep').classList.toggle('hidden', done < 2);
  }
  if (!record) return;
  const list = items => items.map(x => `<li>${x}</li>`).join('') || '<li>None detected. This does not mean none exist.</li>';
  $('synthesisBody').innerHTML = `<div class="synthesis-box"><p class="synthesis-summary">${esc(record.question)}</p>
<div class="synthesis-columns"><section><h4>OPEN DISAGREEMENTS</h4><ul>${list(disagreements(record).map(c => `<b>${esc(c.type)}</b><br>A: ${esc(c.a)}<br>B: ${esc(c.b)}<br><small>${esc(c.explanation)}</small>`))}</ul></section>
<section><h4>UNKNOWNS</h4><ul>${list(record.claims.filter(c => c.classification === 'unknown').map(c => esc(c.text)))}</ul></section></div>
<p class="caveat">Neither simulated nor pasted perspectives are independent authorities. Labels and conflict checks are heuristics, not verification.${record.claims.length ? '' : ' This 0.2 record has no provenance; run the question again.'}</p></div>`;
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
      createdAt: new Date().toISOString(), claims: [...outputs.flatMap(o => o.claims), ...inputClaims(question)], contradictions: synthesis.contradictions });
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
const current = () => state.memories.find(m => m.id === openId);
function onClaim(e) {
  const button = e.target.closest('[data-verify], [data-remove], [data-rate]');
  const record = current();
  if (!button || !record) return;
  if (button.dataset.rate) {
    const claim = record.claims.find(c => c.id === button.dataset.rate);
    if (!claim) return;
    adapt = learn(adapt, claim, button.dataset.useful === 'true');
    try { storage.setItem(ADAPT_KEY, JSON.stringify(adapt)); } catch { say('Could not save what was learned.'); }
    renderAdapt();
    return show(record);
  }
  if (button.dataset.remove) {
    if (!confirm('Remove this claim?')) return;
    record.claims = record.claims.filter(c => c.id !== button.dataset.remove);
  } else {
    const claim = record.claims.find(c => c.id === button.dataset.verify);
    if (!claim) return;
    if (claim.source) { claim.classification = claim.original; delete claim.source; delete claim.original; }
    else {
      const source = prompt('What source or check verifies this claim? NOUS will not validate it.')?.trim();
      if (!source) return;
      Object.assign(claim, { original: claim.classification, classification: 'verified', source: source.slice(0, 500) });
    }
  }
  commit(); show(record);
}
$('nodes').onclick = $('yours').onclick = onClaim;
$('claimClass').innerHTML = CLASSES.filter(c => c !== 'verified').map(c => `<option value="${c}">${LABELS[c]}</option>`).join('');
$('addClaim').onclick = () => {
  const record = current(), text = $('claimText').value.trim();
  if (!record || !text) return;
  if (record.claims.length >= LIMITS.claims) return say('This record has reached its claim limit.');
  const type = $('claimRelation').value;
  record.claims.push({ id: `user-${Date.now().toString(36)}`, node: 'you', text: text.slice(0, 500), reasoning: 'Added by you.',
    classification: $('claimClass').value, conflictsWith: [], ...(type && { relation: { type, to: $('claimTarget').value } }) });
  $('claimText').value = '';
  commit(); show(record);
};
const download = (name, text, type) => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('roleSelect').innerHTML = NODES.map(n => `<option value="${n.id}">${esc(`${n.name}: ${n.role}`)}</option>`).join('');
async function copy(button, text) {
  const label = button.textContent;
  try { await navigator.clipboard.writeText(text); say(''); button.textContent = 'Copied ✓'; setTimeout(() => { button.textContent = label; }, 1500); }
  catch { $('answerText').value = text; say('Copy the prompt from the box, then clear it before pasting the answer.'); }
}
$('copyPrompt').onclick = e => { const r = current(); if (r) copy(e.target, rolePrompt(NODES.find(n => n.id === $('roleSelect').value), r.question)); };
$('copyReview').onclick = e => { const r = current(); if (r) copy(e.target, crossPrompt(r)); };
$('useReview').onclick = async () => {
  if (!await fromClipboard()) return;
  const record = current();
  if (!record) return;
  const { added, record: next } = applyReview(record, $('answerText').value);
  if (!added) return say('No new contradicting pairs found in that reply.');
  state.memories = state.memories.map(m => m.id === record.id ? next : m);
  $('answerText').value = '';
  commit(); show(next); say(`Added ${added} disagreement(s).`);
};
async function fromClipboard() {
  if ($('answerText').value.trim()) return true;
  try { $('answerText').value = await navigator.clipboard.readText(); } catch { /* permission refused */ }
  if ($('answerText').value.trim()) return true;
  say('Could not read the clipboard. Long-press the box, paste, then tap the button again.');
  return false;
}
$('useAnswer').onclick = async () => {
  if (!await fromClipboard()) return;
  const record = current(), node = $('roleSelect').value;
  if (!record) return;
  const claims = parse(node, $('answerText').value);
  if (!claims.length) return say('Paste an answer with at least one claim.');
  const next = applyAnswer(record, node, claims);
  if (next.claims.length > LIMITS.claims) return say('This record has reached its claim limit.');
  state.memories = state.memories.map(m => m.id === record.id ? next : m);
  $('answerText').value = '';
  say(''); commit(); show(next);
};
$('reportBtn').onclick = () => { const r = current(); if (r) download('nous-report.md', report(r), 'text/markdown'); };
$('exportBtn').onclick = () => download('nous-memory-archive.json', JSON.stringify({ ...JSON.parse(exportArchive(state)), learning: adapt }), 'application/json');
$('importBtn').onclick = () => $('importFile').click();
$('importFile').onchange = async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > LIMITS.bytes) throw new Error('Archive exceeds 2 MB.');
    const text = await file.text();
    const result = importArchive(text, state);
    const { learning } = JSON.parse(text);
    if (learning && !adapt.recent.length) {
      adapt = loadAdapt({ getItem: () => JSON.stringify(learning) });
      try { storage.setItem(ADAPT_KEY, JSON.stringify(adapt)); } catch { /* reported by commit below */ }
      order.for = null; renderAdapt();
    }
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
$('resetAdapt').onclick = () => {
  if (!confirm('Forget everything learned from your ratings?')) return;
  adapt = fresh(); order.for = null;
  try { storage.setItem(ADAPT_KEY, JSON.stringify(adapt)); } catch { say('Could not save.'); }
  renderAdapt(); show(current() || null);
};
renderAdapt();
renderIdentity(); renderMemory(); show(null);
if (state.warning) say(state.warning);
if ('serviceWorker' in navigator && location.protocol !== 'file:')
  navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(e => say(`Offline mode unavailable: ${e.message}`));
