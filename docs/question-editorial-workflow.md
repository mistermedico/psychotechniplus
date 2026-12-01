# Question skills, availability, and editorial reviews

## Separate decisions

`questionType` remains the legacy renderer. `taxonomy` describes the skill being
assessed: domain, skill, subskill, response format, solution family, and editorial
difficulty. Existing nonempty `subtopicId` values are preserved because they may
participate in visual-review fingerprints. New canonical subskills live in
`taxonomy.subskillId`.

Classification is independent of content review and publication. `rule_based`
means that a matching rule assigned the classification; it is not a manual
correctness check. `reviewed` applies to the classification only. Confidence is
an editorial rule score, not an empirically calibrated probability. Measured
difficulty remains `null` until actual usage evidence is available.

The coverage screen includes catalog entries at every level from 1 to 10,
including empty cells. It separately counts approved questions, usable pools,
free availability, and solution families. A vacant cell is a planning signal,
not a reason to inflate a question's difficulty.

## Availability

The shared helper checks publication status, structural quality, general/smart
assignment, visible topics, active targets, and account access settings. It
describes eligibility to enter a pool; template constraints, requested level,
history, and account quotas still influence actual selection.

Visual-review readiness is shown separately. Older approved visual questions
are not silently removed merely because they lack a new review record. A new
visual approval or a change to approved visual content continues to use the
existing visual QA gate.

## Content review and waiting reasons

Private `question_editorial_reviews` records contain workflow state, structured
reasons, priority, next action, reviewer, timestamp, and the exact content
revision. Automatic triage has no claimed content-review timestamp or reviewer.
Saving a review never changes publication status or practice flags.

The review editor binds to saved content. Unsaved changes and changed content
revisions block attestation. After saving a new content revision, the reviewer
must explicitly load and inspect that revision before attesting again.

## Persistence and concurrency

Deploy both migrations before the frontend. `content_revision` advances on
substantive question changes; `row_revision` advances on every question update.
Classification-only and access/assignment edits do not claim a new content
review. Any substantive edit resets classification readiness, including a
difficulty edit accompanied by an updated taxonomy object.

The new admin question RPC compares expected row revisions and saves a batch
atomically. The review RPC compares both content and review revisions, stamps
the signed-in reviewer on the server, and appends history. Ordinary users cannot
read the private review tables or invoke admin writes. Review history has no
authenticated update/delete grants.

The client locks overlapping question mutations, preserves newer realtime
records during rollback, and merges editorial metadata by revision. Visual
review changes force a fresh metadata read.

These compare-and-save guarantees apply to the new RPC workflow. Existing
admin table permissions are retained for compatibility; older admin clients
that write directly do not gain the RPC's concurrency checks. The question
revision trigger still runs for those writes.

## Backfill and verification

`scripts/build-question-taxonomy.py` reads a supplied snapshot, accepts explicit
reviewed overrides, and writes artifacts outside this public repository. It
does not write to the database. Raw question banks and per-question review
evidence should remain in the private audit package.

Run `npm run verify:editorial`, `npm run verify:visuals`, and `npm run typecheck`.
The editorial checks exercise semantic hierarchy, actual eligibility, review
bindings, and controlled response ordering against the real admin store.
Database migrations were also checked in rollback-only transactions for RLS,
stale writes, history, status preservation, and classification invalidation.
