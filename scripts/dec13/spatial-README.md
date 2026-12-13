# December 2026 spatial expansion

Generate the local review/import artifact (no database access):

```powershell
node scripts/dec13/spatial-generate.cjs C:/path/to/expansion/spatial.json
node scripts/dec13/spatial-verify.cjs C:/path/to/expansion/spatial.json
node --test scripts/dec13/spatial-test.cjs
node scripts/dec13/spatial-renderer-contract.cjs C:/path/to/expansion/spatial.json
node scripts/dec13/spatial-preview.cjs C:/path/to/expansion/spatial.json C:/path/to/spatial-review
```

The generator writes the 200-row contract array and a separate
`spatial.proof.json` audit companion. Only the first file is content for the
import pipeline. It contains 40 basic, 100 intermediate and 60 advanced items;
60 free and 140 premium items; and exactly 50 correct answers in each position.
The 24 subfamilies implement the eight spatial groups in the approved plan.

Inline SVGs use the same percent-encoded UTF-8 transport and visual palette as
the existing spatial generator. Every question has a new figure, and every
answer has numbered visual solution stages. Every answer option has its own
SVG, including unit-count graphics, labeled faces, boundary exits and operation
examples for the 54 items with numerical or named answers. Their original text
labels remain unchanged. All 200 items use the application's `shapes` type:
the real database loader normalizes the spatial topic to that type, so every
option must have an image even when the answer is a count or a face name.
There are 1,200 assets: 200 stems, 800 alternatives and 200 staged solutions.

The verifier does not import the new generator or its geometric helpers. It
independently solves the models, enumerates min/max tower arrangements and
exact coverings, folds cube orientations with 3D rotations, propagates paper
punctures, and traverses routes/reflected rays. Cube opposite-face checks reuse
the previously validated cube-net engine, independently of the new basis-vector
solver. It also binds option values to their actual displayed text/diagrams and
checks SVG cell/mark/path coordinates, counts, taxonomy, unique figures and
answer balance. Regression fixtures include reversed side views, hidden cubes,
diagonal folds, missing paper layers, constrained routes and corrupted SVGs.

For local browser review, install Playwright or set
`SPATIAL_PLAYWRIGHT_PATH` to an existing installation. Optionally set
`SPATIAL_CHROME_PATH` to a Chrome executable. Then run:

```powershell
node scripts/dec13/spatial-browser.cjs C:/path/to/spatial-review
```

This produces ten contact sheets, 24 narrow-screen samples and a 320/390px
layout report. It blocks HTTP requests. These are content-review HTML pages;
application/native renderer verification is a separate integration check.
The preview also writes six `answer-contact-*.html` sheets containing all 216
images added for the numerical and named alternatives.

The renderer-contract script runs the actual spatial normalization followed by
the app readiness gate on every row, then tests all SVGs with the shared URI
decoder and installed React Native SVG XML parser. Native host tags are inert
in that check; it does not claim simulator pixel or device-layout coverage.

The numerical difficulty bands are editorial assignments, not psychometric
calibration. Question accuracy checks do not substitute for independent visual
and Hebrew editorial review. No script in this set imports content remotely,
changes entitlements, or performs release actions.
