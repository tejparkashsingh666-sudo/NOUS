import { NODES } from './nodes.js';
import { declaredTensions, inputConflicts, statements } from './contradiction.js';
import { classify } from './epistemic.js';
import { hash } from './text.js';

// Statements found in the user's own input, kept apart from node output.
export const inputClaims = question => statements(question).slice(0, 10).map((text, i) => ({
  id: `you-${i + 1}-${hash(question)}`, node: 'you', text, reasoning: 'Taken word for word from your input; labelled by keyword heuristic.',
  classification: classify(text), conflictsWith: []
}));

export function synthesize(outputs, question, memories = []) {
  const done = new Set(outputs.filter(o => o?.claims?.length).map(o => o.node));
  if (done.size !== NODES.length || !NODES.every(n => done.has(n.id))) throw new Error('Synthesis requires all five completed node outputs.');
  // Canonical order so arrival order cannot favour a node.
  const claims = [...outputs].sort((a, b) => a.node.localeCompare(b.node)).flatMap(o => o.claims);
  const contradictions = [...declaredTensions(claims), ...inputConflicts(question, memories)];
  return {
    summary: `${claims.length} claims collected; ${contradictions.length} disagreement(s) left open. No consensus or truth score is assigned.`,
    contradictions,
    unknowns: claims.filter(c => c.classification === 'unknown').map(c => c.text),
    verdict: 'Simulated perspectives are not independent authorities. Agreement would not be proof.'
  };
}

export async function deliberate(question, memories = [], nodes = NODES, onNode = () => {}) {
  // Each node is handed the question string and nothing else.
  const outputs = await Promise.all(nodes.map(async node => {
    const output = await node.analyze(question);
    onNode(output);
    return output;
  }));
  const synthesis = synthesize(outputs, question, memories);
  // Provenance: link each claim to the claims it disagrees with.
  for (const claim of outputs.flatMap(o => o.claims))
    claim.conflictsWith = synthesis.contradictions.filter(c => c.claimIds.includes(claim.id)).flatMap(c => c.claimIds.filter(id => id !== claim.id));
  return { outputs, synthesis };
}
