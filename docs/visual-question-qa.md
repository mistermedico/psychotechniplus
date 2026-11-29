# Mobile illustration review

The question editor and validation queue use the same `QuestionCard` as practice. Visual questions have a review panel with 320, 360, 390 and 430 logical-pixel frames, the actual image enlargement controls, image-load feedback, and a manual checklist. Opening a frame is not recorded as a completed check: a reviewer explicitly attests to each width and to the six checklist items.

## Review procedure

1. Save a new visual question as pending. In the editor, an existing question can also be reviewed with unsaved changes; the record applies only to that exact proposed content.
2. Inspect each of the four widths. Check complete bounds, fine details, all alternatives, RTL text and unchanged geometric directions. Open any explanation illustration too.
3. Open every illustration in the enlargement view. Check zoom, horizontal and vertical movement, reset, close, and that enlargement does not select an answer.
4. Check large text and the actual supported devices, including keyboard/screen-reader focus and neutral image labels. A width simulation is not a physical-device or assistive-technology test.
5. Check that alternatives are meaningfully distinct and do not rely solely on color. URI equality and byte equality are useful automatic checks, but do not establish perceptual or mathematical uniqueness.
6. Save the review. The server write and read-back must succeed. This does not change the question's pending/publication status.
7. Approve separately when both question quality and this review pass. Bulk approval requires a current per-question review; it never generates attestations.

## Accessible visual exercises

Question instructions remain real scalable text. Images have explicit purpose labels, and embedded SVG title, description and ARIA metadata cannot replace those labels. Answer controls identify the alternatives; a separate enlargement button does not choose an answer. The SVG geometry is never mirrored by RTL layout.

For a test of visual skill, a text alternative should identify the exercise without providing the information that answers it. For an ordinary information diagram, required data must also be available in text. These are different cases in [W3C's explanation of WCAG 2.2 SC 1.1.1](https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html). This feature alone is not a declaration of whole-product WCAG conformance or an equivalent nonvisual assessment.

## Version binding and persistence

`admin_state` stores one current review at `visual_question_qa:<questionId>`. The record includes reviewer account ID, review time, platform, widths, checklist version, checklist values, a SHA-256 content fingerprint and remote-asset digests. It does not modify question statistics or approval flags.

The fingerprint covers the effective content after `ensureSpatialVisualAssets`: instructions, passage, type, topic, subtopic, targets, difficulty, images, ordered alternatives, answer key and explanation. Changes invalidate the previous attestation. Publication status and practice eligibility are excluded, so approval itself does not invalidate a review.

All mutations routed through `updateQuestionsAndSync`, including topic/target/difficulty bulk changes, require a matching review when the resulting visual question is validated and its reviewed content changes. The exact prepared version that passed the check is written; a newer local or realtime edit during the check aborts the operation. Existing validated content is not retroactively hidden merely because it predates this feature. Saving pending content does not require a completed review.

The central gate is an admin-application quality control. Direct SQL, service-role writes, and another application must enforce equivalent rules separately. It is not a substitute for database write authorization.

## Remote files and failure behavior

For external image URLs, the review preview downloads and renders an exact byte snapshot as a data URI. It records byte SHA-256 hashes, source-URI hashes, size and MIME type. Save and approval fetch current bytes again and compare them. This detects replacing a file at the same URL, and comparing the converted snapshots also identifies identical option images served from different URLs.

Downloads omit credentials and browser caches. They are limited to two simultaneous files, 10 seconds per file, 4 MB per file, 12 MB per question and eight remote images. Streaming downloads enforce the size while reading; native non-streaming responses need a declared size. Inline image data requires no download. Failed HTTP requests, CORS restrictions, unidentifiable image types, timeouts, size failures, missing read-back, missing review fields or stale content block attestation/approval and show an actionable error.

Use a new immutable/versioned URL for each replacement. Byte comparison occurs at review/save/approval, not continuously after publication. An externally hosted file can still change later; changing an approved asset requires another question update and review. New questions in the accompanying content batch use inline SVG data.

## Authorization prerequisite

Production `admin_state` policies were inspected before implementation. Private keys must be readable and writable only by the authenticated `is_app_admin()` role; only the existing public allowlist (`templates`, `settings`, `public_daily_challenges`) may be read publicly. Do not add `visual_question_qa:*` to that allowlist. Some older repository migrations contain a broad legacy policy and do not describe the current production policy; verify this prerequisite when provisioning another environment.

## Regression verification

Run `npm run verify:visuals` and `npm run typecheck`. The suites exercise mobile image sizing, SVG viewport normalization and neutral labels, pan bounds, content fingerprint changes, partial reviews, pending saves, central bulk mutation gating, stale-edit races, persistence/read-back failures, byte snapshots, URL overwrites, duplicate remote image bytes, bounded downloads and failed-network behavior. Browser/device inspection supplements these checks; tests do not auto-complete the human checklist.
