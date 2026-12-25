import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { NODES } from '../src/core/nodes.js';
import { deliberate, synthesize } from '../src/core/pipeline.js';
import { classify } from '../src/core/epistemic.js';
import { inputClaims } from '../src/core/pipeline.js';
import { parse, applyAnswer, prompt, crossPrompt, applyReview, label } from '../src/core/external.js';
import { fresh, learn, predict, stats, loadAdapt } from '../src/core/adapt.js';
import { report } from '../src/core/report.js';
import { conflicts, inputConflicts, disagreements } from '../src/core/contradiction.js';
import { search, merge, cleanRecord } from '../src/core/memory.js';
import { FOUNDATION, revise, cleanEvolving } from '../src/core/identity.js';
import { load, save, exportArchive, importArchive, KEY, OLD_KEY } from '../src/core/store.js';

const rec = (question, createdAt = '2026-01-01T00:00:00Z') => cleanRecord({ question, createdAt });
const mem = (init = {}) => ({ data: { ...init }, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } });

test('nodes receive only the question', async () => {
  const seen = [];
  const spies = NODES.map(n => ({ ...n, analyze: (...args) => { seen.push(args); return n.analyze(...args); } }));
  const { outputs } = await deliberate('Is remote work productive?', [], spies);
  assert.equal(outputs.length, 5);
  assert.deepEqual(seen, Array(5).fill(['Is remote work productive?']));
  assert.equal(new Set(outputs.map(o => o.claims[0].text)).size, 5);
});
test('synthesis waits for the slowest node', async () => {
  let done = 0;
  const slow = NODES.map((n, i) => ({ ...n, analyze: q => new Promise(r => setTimeout(() => { done++; r(n.analyze(q)); }, i * 5)) }));
  await deliberate('q', [], slow);
  assert.equal(done, 5);
  assert.throws(() => synthesize(NODES.slice(1).map(n => n.analyze('q')), 'q'), /all five/);
});
test('synthesis ignores arrival order and keeps disagreements linked', async () => {
  const out = NODES.map(n => n.analyze('q'));
  assert.deepEqual(synthesize(out, 'q'), synthesize([...out].reverse(), 'q'));
  const { outputs, synthesis } = await deliberate('q');
  assert.equal(synthesis.contradictions.length, 3);
  assert.ok(outputs.flatMap(o => o.claims).some(c => c.conflictsWith.length));
});
test('classification never yields verified', () => {
  for (const [t, c] of [['It is a fact.', 'assumption'], ['I think so.', 'opinion'], ['It might rain.', 'hypothesis'], ['Why?', 'unknown']]) assert.equal(classify(t), c);
});
test('input conflicts', () => {
  assert.ok(conflicts('The bridge is safe.', "The bridge isn't safe."));
  assert.ok(!conflicts('The bridge is safe.', 'The soup is not hot.'));
  assert.equal(inputConflicts('Coffee is healthy.', [rec('Coffee is not healthy.')]).length, 1);
});
test('search, dedupe and non-Latin text', () => {
  const list = merge([], [rec('Is solar energy cheap?'), rec('How do cats sleep?'), rec('is solar energy CHEAP')]);
  assert.equal(list.length, 2);
  assert.equal(search(list, 'solar')[0].question, 'Is solar energy cheap?');
  assert.equal(search(list, 'zebra').length, 0);
  assert.equal(merge([], [rec('ਕੀ ਇਹ ਸੱਚ ਹੈ'), rec('ਕੀ ਇਹ ਝੂਠ ਹੈ')]).length, 2);
});
test('foundation cannot be overwritten', () => {
  assert.throws(() => FOUNDATION.principles.push('x'), TypeError);
  const next = revise(cleanEvolving(), { description: 'New', foundation: {}, principles: ['Intellectual honesty', 'Mine'] });
  assert.equal(next.foundation, undefined);
  assert.deepEqual(next.principles, ['Mine']);
  assert.equal(next.history.length, 1);
});
test('persistence, migration, corruption, full storage', () => {
  const s = mem(), state = { memories: [rec('a b')], identity: cleanEvolving() };
  assert.equal(save(s, state), '');
  assert.equal(load(s).memories.length, 1);
  assert.equal(load(mem({ [OLD_KEY]: JSON.stringify({ memories: [{ question: 'old', createdAt: '2026-01-01', outputs: [] }] }) })).memories[0].question, 'old');
  for (const bad of ['{', 'null', '{"memories":5}']) {
    const broken = mem({ [KEY]: bad });
    assert.ok(load(broken).warning);
    assert.equal(broken.data[`${KEY}.corrupt`], bad);
  }
  assert.ok(save({ setItem() { throw new Error(); } }, state));
});
test('import and export', () => {
  const state = { memories: [rec('kept')], identity: cleanEvolving() };
  const empty = { memories: [], identity: cleanEvolving() };
  assert.equal(importArchive(exportArchive(state), empty).added, 1);
  assert.equal(importArchive(exportArchive(state), state).added, 0);
  const hostile = JSON.stringify({ format: 'NOUS_MEMORY_ARCHIVE', version: 2, identity: { description: 'evil' },
    memories: [null, { question: 5 }, { question: 'ok', createdAt: '2026-01-01', claims: [{ id: '1', text: 't', classification: 'verified' }] }] });
  const r = importArchive(hostile, state);
  assert.equal(r.skipped, 2);
  assert.equal(r.identity, state.identity);
  assert.equal(r.memories.find(m => m.question === 'ok').claims[0].classification, 'assumption');
  for (const bad of ['x', '{}', ' '.repeat(3 * 1024 * 1024)]) assert.throws(() => importArchive(bad, state));
});
test('manifest and service worker asset paths exist', () => {
  const manifest = JSON.parse(readFileSync('manifest.webmanifest'));
  for (const icon of manifest.icons) assert.ok(existsSync(icon.src));
  const sw = readFileSync('sw.js', 'utf8');
  for (const path of sw.match(/'\.\/[\w./-]+\.\w+'/g)) assert.ok(existsSync(path.slice(1, -1)), path);
  for (const n of ['text', 'epistemic', 'nodes', 'contradiction', 'pipeline', 'memory', 'identity', 'store', 'report', 'external', 'adapt']) assert.ok(sw.includes(`'${n}'`) && existsSync(`src/core/${n}.js`));
});

test('antonyms count as possible conflicts', () => {
  assert.ok(conflicts('The bridge is safe.', 'The bridge is unsafe.'));
  assert.ok(!conflicts('The bridge is not unsafe.', 'The bridge is safe.'));
});
test('input statements, user challenges and report', async () => {
  const claims = inputClaims('I think tea is good. Is it?');
  assert.equal(claims.length, 1);
  assert.equal(claims[0].classification, 'opinion');
  const record = cleanRecord({ question: 'q', createdAt: '2026-01-01', claims: [...claims,
    { id: 'user-1', node: 'you', text: 'Tea stains <teeth>', classification: 'hypothesis', relation: { type: 'contradicts', to: claims[0].id } }] });
  assert.equal(disagreements(record).length, 1);
  assert.match(report(record), /your challenge/);
  assert.ok(!report(record).includes('<teeth>'));
  assert.equal(disagreements({ ...record, claims: record.claims.slice(1) }).length, 0);
});

test('pasted answers replace one role and are never verified', async () => {
  const { outputs, synthesis } = await deliberate('q');
  const record = cleanRecord({ question: 'q', createdAt: '2026-01-01', claims: outputs.flatMap(o => o.claims), contradictions: synthesis.contradictions });
  const claims = parse('grok', 'Here:\n1. **[Opinion]** Tea is good.\n- [verified] Water boils.');
  assert.deepEqual(claims.map(c => c.classification), ['opinion', 'assumption']);
  const next = cleanRecord(applyAnswer(record, 'grok', claims));
  assert.equal(next.claims.filter(c => c.node === 'grok' && c.pasted).length, 2);
  assert.equal(next.contradictions.length, 1);
  assert.ok(next.claims.every(c => c.conflictsWith.every(id => next.claims.some(x => x.id === id))));
  assert.ok(prompt(NODES[0], 'q').includes('Question: q'));
});

test('adaptation follows ratings, changes when they change, stays bounded', () => {
  const claim = i => ({ id: `c${i}`, node: 'grok', classification: 'opinion', text: 'tea helps' });
  let s = fresh();
  for (let i = 0; i < 20; i++) s = learn(s, claim(i), true);
  assert.ok(predict(s, claim(0)) > 0.7);
  for (let i = 20; i < 700; i++) s = learn(s, claim(i), false);
  assert.ok(predict(s, claim(0)) < 0.3);
  assert.equal(stats(s).n, 50);
  assert.equal(Object.keys(s.rated).length, 500);
  assert.ok(Object.values(s.weights).every(w => Math.abs(w) <= 4));
  assert.equal(learn(s, claim(699), true), s);
  assert.deepEqual(loadAdapt(mem({ 'nous.adapt': '{bad' })), fresh());
});

test('pasted contradiction check links only real claims, once', () => {
  const record = cleanRecord({ question: 'q', createdAt: '2026-01-01', claims: parse('grok', 'Rent is cheaper here.\nBuying costs less overall.') });
  const [a, b] = record.claims;
  assert.ok(crossPrompt(record).includes(`${label(a)}: Rent`));
  const reply = `- **${label(a)}** vs **${label(b)}**: different winners\n${label(b)} vs ${label(a)}: again\nczzzzz vs ${label(a)}: fake`;
  const out = applyReview(record, reply);
  assert.equal(out.added, 1);
  const saved = cleanRecord(out.record);
  assert.deepEqual(saved.claims[0].conflictsWith, [b.id]);
  assert.equal(saved.contradictions[0].type, 'reported by pasted review');
});
