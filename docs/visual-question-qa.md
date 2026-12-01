# Mobile illustration review

The question editor and validation queue use the same `QuestionCard` as practice. Visual questions have a review panel with 320, 360, 390 and 430 logical-pixel frames, local 100%/150%/200% text controls, the actual image enlargement controls, image-load feedback, and a manual checklist. Opening a frame is not recorded as a completed check: a reviewer explicitly attests to each width and to the six checklist items.

## Review procedure

1. Save a new visual question as pending. In the editor, an existing question can also be reviewed with unsaved changes; the record applies only to that exact proposed content.
2. Inspect each of the four widths. Check complete bounds, fine details, all alternatives, RTL text and unchanged geometric directions. Open any explanation illustration too.
3. Open every illustration in the enlargement view. Check zoom, horizontal and vertical movement, reset, close, and that enlargement does not select an answer.
4. Select 200% text at each of the four widths, wait for every illustration (including any explanation illustration) to load, and inspect the complete question and alternatives. The legibility checkbox remains disabled until all four 200% frames have rendered and loaded; it is never checked automatically. The 150% view is available for additional inspection. These controls change text size and line spacing only in the preview, including answer labels, reading passages, explanations and enlargement controls; they do not update user settings. Check large text on actual supported devices too, including keyboard/screen-reader focus and neutral image labels. Width/text simulation is not a physical-device or assistive-technology test and does not enlarge text embedded in an SVG; inspect that through image enlargement.
5. Check that alternatives are meaningfully distinct and do not rely solely on color. URI equality and byte equality are useful automatic checks, but do not establish perceptual or mathematical uniqueness.
6. Save the review. The server write and read-back must succeed. This does not change the question's pending/publication status.
7. Approve separately when both question quality and this review pass. Bulk approval requires a current per-question review; it never generates attestations.

## Accessible visual exercises

Question instructions remain real scalable text. Images have explicit purpose labels, and embedded SVG title, description and ARIA metadata cannot replace those labels. Answer controls identify the alternatives; a separate enlargement button does not choose an answer. The SVG geometry is never mirrored by RTL layout.

Illustrated alternatives use one column unless there is room for at least 300 logical pixels per outer card (about 280 pixels of usable illustration width). The four mobile preview widths therefore use one column. This avoids shrinking paired diagrams when crossing from 360 to 390 pixels; sufficiently wide layouts still use two columns. This width rule improves available space but does not establish perceptual legibility by itself.

For a test of visual skill, a text alternative should identify the exercise without providing the information that answers it. For an ordinary information diagram, required data must also be available in text. These are different cases in [W3C's explanation of WCAG 2.2 SC 1.1.1](https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html). This feature alone is not a declaration of whole-product WCAG conformance or an equivalent nonvisual assessment.

## Version binding and persistence

`admin_state` stores one current review at `visual_question_qa:<questionId>`. The record includes reviewer account ID, review time, platform, widths, checklist version, checklist values, a SHA-256 content fingerprint and remote-asset digests. New saves also require `largeTextWidths`, the four widths with a rendered and fully loaded 200% text frame. This is rendering evidence, not an automatic legibility verdict. Historical records may omit this field; the panel explicitly identifies the absence instead of claiming that a 200% check occurred. Historical records remain compatible and can be reopened for the expanded procedure. It does not modify question statistics or approval flags.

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

Run `npm run verify:visuals` and `npm run typecheck`. The suites exercise mobile image sizing and the two-column width boundary, text/line-height scaling, SVG viewport normalization and neutral labels, pan bounds, content fingerprint changes, partial reviews, missing 200% rendering evidence, historical-review compatibility, pending saves, central bulk mutation gating, stale-edit races, persistence/read-back failures, byte snapshots, URL overwrites, duplicate remote image bytes, bounded downloads and failed-network behavior. Browser/device inspection supplements these checks; tests do not auto-complete the human checklist.
