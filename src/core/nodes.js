import { hash } from './text.js';

// SIMULATED analytical roles: fixed templates, no model is called.
// Each claim: [text, reasoning, classification, topic?, stance?]
// Opposite stances on one topic are tensions written into the templates by design.
const define = (id, name, role, build) => Object.freeze({
  id, name, role,
  analyze(question) {
    const q = question.trim().replace(/[?!.।]+$/, '');
    const claims = build(q).map(([text, reasoning, classification, topic = null, stance = 0], i) =>
      ({ id: `${id}-${i + 1}-${hash(question)}`, node: id, text, reasoning, classification, topic, stance }));
    return { node: id, name, role, simulated: true, claims };
  }
});

export const NODES = Object.freeze([
  define('claude', 'Claude', 'Conceptual analysis', q => [
    [`The key terms in “${q}” should be defined before it is judged.`, 'Different definitions can yield different answers to the same wording.', 'assumption', 'definitions-first', 1],
    ['Descriptive and value-laden parts of the question may need separate answers.', 'Evidence alone does not settle what ought to be done.', 'hypothesis'],
    ['It is not yet known which reading of the question the asker intends.', 'The wording alone does not fix scope or context.', 'unknown']
  ]),
  define('grok', 'Grok', 'Adversarial examination', q => [
    [`Insisting on definitions first may stall inquiry into “${q}”.`, 'Hard cases can be examined before terms are settled, and may reshape them.', 'opinion', 'definitions-first', -1],
    ['The most familiar explanation could be incomplete because of unexamined incentives.', 'Those supplying an explanation can benefit from its acceptance.', 'hypothesis', 'familiar-explanation', -1],
    ['It is not yet known which counterexample would defeat the favoured answer.', 'No answer has been stress-tested here.', 'unknown']
  ]),
  define('gemini', 'Gemini', 'Systems-level synthesis', q => [
    [`“${q}” likely depends on interacting factors rather than one cause.`, 'Feedback between parts can change the effect of any single factor.', 'hypothesis', 'single-cause', -1],
    ['A local improvement might create costs elsewhere in the system.', 'Effects can be displaced across people or time horizons.', 'hypothesis'],
    ['The relevant stakeholders and time horizon are unknown.', 'The question does not specify them.', 'unknown']
  ]),
  define('deepseek', 'DeepSeek', 'Logical verification', q => [
    [`A testable answer to “${q}” should isolate one causal claim at a time.`, 'Bundled causes cannot be individually falsified.', 'opinion', 'single-cause', 1],
    ['The familiar explanation should stand until evidence discriminates against it.', 'Suspicion of incentives is not itself counter-evidence.', 'opinion', 'familiar-explanation', 1],
    ['A valid argument could still start from false premises.', 'Validity concerns form, not the truth of premises.', 'hypothesis']
  ]),
  define('chatgpt', 'ChatGPT', 'Metacognitive analysis', q => [
    [`The framing of “${q}” may embed an assumption.`, 'Questions often presuppose what they appear to ask.', 'hypothesis'],
    ['Confidence should not exceed the quality of the available evidence.', 'This is a methodological norm, not an empirical finding.', 'opinion'],
    ['No evidence about the subject matter has been examined by this system.', 'The simulated nodes read only the wording of the question.', 'unknown']
  ])
]);
