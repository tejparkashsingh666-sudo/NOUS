import { LABELS } from './epistemic.js';
import { disagreements } from './contradiction.js';

const line = s => String(s).replace(/\s+/g, ' ').replace(/[<>\[\]]/g, '\\$&');

export function report(record) {
  const claims = record.claims.map(c => {
    const target = c.relation && record.claims.find(t => t.id === c.relation.to);
    return `- **${LABELS[c.classification]}** (${line(c.node)}${c.pasted ? ', pasted by you' : ''}): ${line(c.text)}\n  - Reasoning: ${line(c.reasoning)}`
      + (target ? `\n  - You say it ${c.relation.type}: ${line(target.text)}` : '')
      + (c.source ? `\n  - Your source (not checked): ${line(c.source)}` : '');
  });
  const open = disagreements(record).map(d => `- ${line(d.type)}: ${line(d.a)} / ${line(d.b)}`);
  return `# NOUS reasoning report\n\nQuestion: ${line(record.question)}\nDate: ${record.createdAt}\n\n> Node claims are simulated templates unless marked as pasted. Nothing here is independently verified.\n\n## Claims\n\n${claims.join('\n') || 'None'}\n\n## Open disagreements\n\n${open.join('\n') || 'None detected'}\n`;
}
