# Practice expansion for iOS 1.2.0

The question bank and the app have separate release paths. The bank contains 600 new records in the exp26 namespace. The app contains 72 new IQ practice items, 64 reasoning questions, 24 visual search boards, 12 rule-switching boards and 28 interactive construction tasks. Reverse recall, N-back and Go/No-Go generate rounds and are outside the count of 800.

| Bank topic | Total | Free | Premium | Difficulty 1–3 | 4–7 | 8–10 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Quantitative | 240 | 72 | 168 | 60 | 120 | 60 |
| Spatial | 200 | 60 | 140 | 40 | 100 | 60 |
| Logic | 100 | 30 | 70 | 12 | 50 | 38 |
| Verbal | 60 | 18 | 42 | 8 | 30 | 22 |

## Reproduce the bank offline

The CI step “Verify the 1.2.0 question bank, training content and interactive games” runs all four generators into a temporary directory followed by independent solution, SVG and app-readiness tests. The final --verify-only command checks the SHA-256 of the canonical 600 records without producing an import file. The digest includes explanation images and answer options. Difficulty labels are editorial estimates. The app reports IQ practice scores as raw scores.

All 200 spatial records have illustrated options with text. The combined text and image advisory is expected and covered by the spatial solver and diagram comparison. Preparation includes the app's spatial normalization step before checking each row for practice eligibility.

## Preparing an import

The optional preparation mode requires a directory with generated files, live-before.json containing the existing id, question_text, media_url and validation_status values, the matching server digest and a JSON array containing deleted IDs in the expansion namespace. The digest is MD5 of concatenated per-record MD5 hex strings ordered by id in C collation. Each inner hash is over UTF-8 id, question_text (empty for null) and validation_status joined by U+001F. Pass the directory, digest and deleted-ID array as three positional arguments to prepare-bank.mjs.

This only writes reviewed.json locally. The import guard blocks previously used or deleted IDs. Deployment used insert-only, hidden staging followed by a single activation of the 600 matching rows. Regenerating the bank does not change any deployed record. Do not overwrite live editorial changes from this snapshot.
