export const CLASSES = ['verified', 'assumption', 'hypothesis', 'opinion', 'unknown'];
export const LABELS = { verified: 'User-marked verified', assumption: 'Assumption', hypothesis: 'Hypothesis', opinion: 'Opinion', unknown: 'Unknown' };

// Keyword heuristic (English only). It never returns "verified": only a user can assert that.
export function classify(text) {
  const t = text.trim();
  if (/\?$|\b(unknown|unclear|not known|don['’]t know)\b/i.test(t)) return 'unknown';
  if (/\b(i think|i believe|i feel|in my (view|opinion)|should|ought|better|worse|best|worst)\b/i.test(t)) return 'opinion';
  if (/\b(if|might|may|could|perhaps|possibly|probably|hypothes\w+|suggests?)\b/i.test(t)) return 'hypothesis';
  return 'assumption';
}
