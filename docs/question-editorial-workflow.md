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
including empty cells. It separately counts approved questions, ordinary and
adaptive practice, free availability, conditional simulation candidates, and
solution families. A vacant cell is a planning signal, not a reason to inflate
a question's difficulty. A reviewed-only cell passes `classification=reviewed`
to its question-list drilldown, including zero cells and the pending queue.

## Availability

The shared helper describes the existing runtime selectors; it does not change
question selection or authorization. The three public entry points currently
expose only `target_psychometric` when `isActive !== false` and `comingSoon` is
false. Ordinary/adaptive topic navigation also requires a matching
`topic.targetId` and excludes the English topic. A different target can be
active in the data while remaining hidden from public navigation.

| Availability field | Meaning |
| --- | --- |
| `generalPool` | Approved and not explicitly excluded from the general pool. Navigation, quality and account access are checked by the fields below. |
| `generalFree`, `generalPremium` | Ordinary practice eligibility, including structural quality, visible target/topic, question/topic access and the free difficulty cap. |
| `adaptivePool` | The same underlying general pool. `practice-session.tsx` does not use the legacy smart assignment to build adaptive practice. |
| `adaptiveFree`, `adaptivePremium` | General eligibility plus permission to enter mode `adaptive`. The free difficulty cap still applies. |
| `smartAssigned` | The saved `smartPracticeEligible` flag, independent of publication. It is an administrative assignment, not an availability claim: neither the adaptive planner nor `generateSmartExamQuestions` currently enforces it. |
| `simulationCandidate` | Approved, structurally valid, assigned to the visible psychometric target. A candidate may be included only if a template selects it and a complete exam can be assembled. |
| `simulationPremium` | Conditional simulation candidacy for a premium account. Simulation selection does not inspect the general/smart flags or the topic access/visibility used by ordinary practice. A template or an `anyTopic` fallback can therefore include a topic hidden from ordinary navigation. |
| `simulationFree` | Always false, matching the explicit premium check in both the practice screen and session entry, even if the configurable simulation feature gate is open. |
| `assignedTargets[].active`, `.visible` | Separate data activation from public navigation visibility. `activeTargets` and `visibleTargets` retain the same distinction. |

Simulation candidacy is intentionally conditional: this helper does not inspect
active templates, difficulty ranges, pinned questions, exclusion rules, or
whether enough distinct questions exist to build a complete exam. The interface
says “candidate, according to template,” not “appears in this exam.” Requested
level, history and account quotas can also narrow ordinary/adaptive selection.

Coverage uses `general`, `adaptive`, `freeGeneral`, `freeAdaptive`, and
`simulationCandidates` for those separate counts. `smartAssigned` is a separate
count of the saved administrative flag. The deprecated coverage field `smart`
is an alias for `adaptive`, solely for existing report compatibility; it never
means the administrative flag or simulation candidacy. The legacy question-list
URL `pool=smart` likewise resolves to `adaptive`. New links use the explicit
names. `families` counts distinct families in ordinary/adaptive practice;
`simulationFamilies` counts distinct conditional simulation candidate families.

Visual-review readiness is shown separately. Older approved visual questions
are not silently removed merely because they lack a new review record. A new
visual approval or a change to approved visual content continues to use the
existing visual QA gate. Structural failures already enforced by the loader
(such as missing required assets or a mismatched SVG title) do affect displayed
availability; a missing visual-review record alone does not.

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
