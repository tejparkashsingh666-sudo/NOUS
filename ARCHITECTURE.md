# Architecture

`question → 5 nodes (question only) → synthesis (all five required) → record → localStorage`

| File | Role |
|---|---|
| `src/core/nodes.js` | Simulated roles and claim templates |
| `src/core/pipeline.js` | Isolation, completion gate, claim links |
| `src/core/epistemic.js` | Heuristic classification |
| `src/core/contradiction.js` | Declared tensions, negation-based conflicts |
| `src/core/memory.js` | Validation, dedupe, search, limits |
| `src/core/identity.js` | Frozen foundation, evolving layer with history |
| `src/core/store.js` | Persistence, 0.2 migration, import/export |
| `src/app.js` | UI only |
| `sw.js` | Versioned offline shell; bump `VERSION` on every asset change |

Claim: `{id, node, text, reasoning, classification, conflictsWith, source?}`.

Synthesis sorts by node id, so no node is favoured by arrival order. Isolation is a code convention enforced by tests, not a security sandbox.

Migration: the 0.2 key is read once and left untouched. Old records keep their question only, because 0.2 outputs had no provenance.

A real provider adapter would implement `analyze(question)` (async is supported), keep keys off the client, label model and timestamp, and handle failures.
