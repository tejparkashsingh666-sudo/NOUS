# Project NOUS — Prototype 0.7

Live: https://tejparkashsingh666-sudo.github.io/NOUS/

A local-first, multi-perspective reasoning scaffold (PWA). **By default all five nodes are fixed templates; NOUS never calls an AI model.** You can paste in answers you get from AI apps yourself. NOUS is not conscious or sentient.

## Run on Android (Termux)
```
pkg install git python
git clone -b prototype-0.3 https://github.com/tejparkashsingh666-sudo/NOUS
cd NOUS
python -m http.server 8080
```
Open `http://localhost:8080` in Chrome, then menu → *Add to Home screen* / *Install app*. After one load it works offline. If the repository is private, Git will ask for your GitHub login.

`file://` does not work (ES modules and service workers need HTTP).

## Features
- Five isolated role nodes; synthesis only after all five finish.
- Claims labelled user-verified / assumption / hypothesis / opinion / unknown, with provenance.
- Disagreements preserved; possible-conflict check across your input and past questions.
- Memory: search, relevance/newest/oldest, delete, export, merge-import (2 MB, 200 records).
- Your own statements are labelled; add claims that support or challenge others; download a Markdown report.
- Contradiction check: copy all claims to an AI, paste back the clashing pairs. Backups include what was learned.
- Rate claims as useful or not: NOUS learns to reorder them and reports how well it guesses. This is simple statistics, not awareness.
- Fixed foundational identity, separate editable evolving layer.

## Tests
`npm test` (Node 20+, no dependencies). Manual checklist: `tests/manual-test-plan.md`.

## Limitations
- Node text is templated: it wraps your question and does not analyse its subject.
- The three role tensions are written into the templates.
- Classification and conflict detection are English keyword heuristics. They miss paraphrases, most antonyms and many negations.
- "User-marked verified" records your assertion and source; NOUS does not check it.
- "Accumulated notes" are typed by you; nothing is learned automatically.
- Re-running an archived question shows the saved analysis.
- Import merges records; it never replaces identity. Existing records win over duplicates.
- Storage is unencrypted localStorage. Do not store secrets.
