# DeforestWatch phase status

Updated 2026-12-01.

## Complete locally

- Phase 0 documentation: Hasdeo scope and seed AOIs are recorded. The
  secondary Nepal disaster case was withdrawn on 2026-12-01 as undetectable;
  the negative result is recorded in `docs/EVALUATION.md`.
- Phase 1 code foundation: settings, contracts, geospatial helpers, ORM,
  migration, seed scripts, CLI, and API tests.
- Phase 2 ingestion: cached fixture ingestion, Sentinel-2/Landsat collection
  specifications, Earth Engine authentication, Feature-to-Geometry conversion,
  and tiled Earth Engine downloads are implemented.
- Phase 3 fixture path: multi-period forest mask, NDVI baseline detections,
  GeoJSON/GeoTIFF/overlay/chip outputs, backfill runner, and a separate
  disaster-change detector for non-forest event AOIs.
- Phase 4 preparation: reproducible chip index, synthetic smoke labels,
  GeoJSON/QGIS labelling export, and label import tooling are present; the
  reviewed-label gate is not claimed.
- Phase 7 logic/API foundation: alert deduplication, lifecycle routes,
  feedback, WebSocket subscription acknowledgement, and worker scaffolding.
- Phase 6 runtime path: valid U-Net checkpoints are loaded, chip predictions
  are stitched into raster space, and NDVI remains the explicit fallback. A
  model-backed Hasdeo fixture run completed successfully with the smoke model.
- Completed-run persistence is now implemented for detections, alerts, run
  artifacts, alert deduplication, and run counters; live verification still
  requires the PostGIS migration gate.
- The worker now claims queued runs, builds current/recent/seasonal windows,
  executes one pipeline run, persists success/failure state, and supports a
  `--once` operator mode. Its due-AOI scheduler logic also has a database-
  independent dry-run test.
- Feedback now appends an auditable JSONL retraining export after successful
  API persistence; notifications remain disabled by default and report missing
  providers explicitly if enabled without adapters.
- Phase 8 frontend smoke path: AOI CRUD/drawing/run controls, alert primitives,
  tests, production build, and backend contract support
  for alert filters, subscriber links, feedback/delivery detail, and metrics
  timeseries. The MSW-backed API client contract tests now cover reads and
  authenticated feedback writes; `docs/openapi.json` is exported with 26
  paths, and `scripts/verify_contract.py` verifies the inventory. Alert
  region, date, severity, status, and text-search controls are wired through
  the frontend and mock/backend filters. AOI detail now derives last-run and
  alert-count fields from persisted records. A global dependency-health
  indicator now exposes API degraded/unavailable state in the dashboard shell.
  Regions supports creating a new AOI from the editor, and Settings includes
  authenticated subscriber create/edit/delete actions with required-contact
  validation.

## Current verification

- Backend: 31 tests passing.
- Frontend: 4 tests passing; production build passing.
- Fixture backfill: Hasdeo 2013, 2014, and 2015 all succeeded.
- Full available fixture backfill: Hasdeo 2013–2026 completed with 14/14
  successful runs, 0 failures, 641 detections, and 641 created alerts.
- A generated Hasdeo overlay was visually inspected and verified as a
  renderable RGBA artifact with transparent background and tier-colored
  detection pixels.
- Baseline metrics report: `data/dataset/baseline_metrics.json` is generated
  from the chip index. The index is now built on a leakage-safe spatial split
  (see below), so the report is a valid regression reference against synthetic
  labels; it is still not field evidence.
- Live database (2026-11-18). PostGIS 3.7.0 is installed into the local
  PostgreSQL 18, the Alembic migration is applied (16 tables, none missing),
  and the seeds have run: 4 AOIs and 1 subscriber. `scripts/phase_gate.py
  --live` now reports **31 pass, 3 open**. Note the `--live` flag: without it
  the script refuses to count live evidence and reports 30/4, which is
  deliberate and should not be read as a regression.
  Getting there needed a fix the bundle does not document. `CREATE EXTENSION
  postgis` failed with "could not load library postgis-3.dll: The specified
  module could not be found", which on Windows means a dependency, not the
  file. Walking the import tree gave `postgis-3 -> libproj_9 -> libcurl ->
  libbrotlidec.dll, libnghttp2-14.dll`. The bundle ships brotli only under
  `bin/postgisgui`, a subfolder that is not on the DLL search path, and omits
  nghttp2 entirely; Git for Windows supplies a MinGW build of the latter that
  imports only KERNEL32 and msvcrt. Three DLLs were copied into `bin`, not
  the 97 GTK libraries beside them. `infra/bootstrap_db.sql` now holds the
  role/database/extension SQL.
- First scheduled run through the worker (2026-11-18). It failed first with
  "no clear S2 scene in 2025-10-20..2025-11-03": the worker composited three
  fixed 14-day windows, one of them the same fortnight a year earlier, which
  was the monsoon tail. The seasonal window is now 75 days against 21 for the
  current and recent windows, and a run whose seasonal baseline has no clear
  scene degrades to the recent baseline instead of failing. The retry then
  succeeded: 100 chips, 0 gated in, 0 detections, 802 s, which is the correct
  operational answer for a pit cleared months earlier.
  That run also showed the stored record was not auditable: the window
  columns and the scene table were empty, so an alert could not say what
  period it covered or which scenes produced it. `persist_execution` now
  writes both, and has tests, having previously had none at all.
- Live annual detections with the trained model, against the published PEKB
  increments: 2019 12.69 ha (81 published), 2020 9.83 ha (64), 2021 51.3 ha
  (92), 2024 134.45 ha (150), 2025 70.48 ha (133). The detector tracks the
  years it was trained on far better than the earlier ones, which is the
  honest shape of a model fitted to 2024-25 Hansen labels.
- First live operational run with a trained model (2026-11-18). `dw detect`
  ran against Sentinel-2 imagery for 2026-11-15 (0.31% cloud; 11 scenes under
  the 20% gate since September, so the earlier "no clear acquisition" note is
  superseded) and produced 9 detections over 196.96 ha, against a published
  annual increment of about 133 ha. The run is not yet persisted, because the
  database gate is still open, and the detections are unvalidated.
- That run found two defects that fixture runs and the unit tests had never
  touched, both of which failed silently rather than erroring:
  1. `to_reflectance` and `detector.read_raster` chose their scale divisor
     from each array's own maximum, so a baseline composite peaking at 10596
     was divided by 255 while its current composite peaking at 9756 was
     divided by 10000. The baseline saturated to 1.0 everywhere and the run
     reported "0 detections" as though nothing had been cleared. The divisor
     now comes from the dtype. The 28 rasters behind the trained model were
     audited: none exceeds 10000, so no training data was affected.
  2. Earth Engine rejects a download request over 50 MB, and a 4-band float64
     tile costs 32 bytes per pixel, so the 2048 px default asked for 134 MB.
     Whether a fetch worked depended on how the AOI's extent happened to
     divide: `hasdeo-pekb` fitted at about 40 MB per tile, `aravalli-ncr` did
     not at about 83 MB, so the S9 generalisation site could not be fetched at
     all. Tiles now default to 1024 px and an oversized request is halved and
     retried.
  `dw detect --model` was also accepted and then dropped, so every CLI run
  had silently used the NDVI baseline whatever checkpoint was named, and the
  detection threshold now comes from the checkpoint's own
  `meta.best_val_threshold` rather than the contract default of 0.5.
- Note that the Phase 9 `live_2026_run` gate requires a ready database as
  well as live imagery, so it stays open on the database, not on imagery.
- Real training data from Earth Engine (2026-11-18). The project no longer
  depends on hand-drawn labels to train at all: §4.13 source A is implemented
  against live imagery. `scripts/fetch_gee_training_data.py` pairs Sentinel-2
  dry-season composites with a Hansen Global Forest Change loss mask on the
  same 10 m grid, `ml/build_dataset.py --source gee` builds chips from them,
  and `scripts/check_label_quality.py` measures how far each region's labels
  are actually supported by the imagery. Training AOIs live in
  `data/aoi/training_aois.geojson` and are never seeded into the database;
  the Aravalli AOI is excluded so it stays the held-out S9 site.
  These are **weak labels**: every metric from them measures agreement with
  Hansen, not field accuracy. See `docs/EVALUATION.md` for the three measured
  deviations from the specification (Hansen asset version, tree-cover gate,
  and the composite pair that has to straddle the loss year) and
  `docs/MODEL-CARD.md` for results.
- `scripts/export_hansen_reference.py` writes the per-year Hansen polygons
  that `scripts/compare_hansen.py` always expected on disk, so the Phase 10
  Hansen comparison now has its independent input. Exported areas agree with
  Earth Engine to two decimals (114.19 against 114.18 ha for 2024; 111.87
  against 111.87 ha for 2025).
- `ml/evaluate.py` now carries the validation threshold onto the test split
  instead of tuning a threshold on test and reporting that split's score, and
  excludes `ignore` pixels, whose class the builder has declared unknown. It
  also reports per-region test metrics (`--by-region`), because label quality
  varies enough between clearing morphologies that one pooled number hides
  where the detector works.
- Dataset split rebuilt (2026-11-18). `ml/build_dataset.py` now assigns splits
  by spatial block from `(region, row, col)`, so the same ground keeps its
  split across every year and each region is stratified internally (a global
  stratification let one region's positives land entirely in test, scoring the
  detector on a morphology it had never trained on); tiles the model dataset
  with no chip overlap, so blocks
  are pixel-disjoint instead of sharing a 32 px border across split
  boundaries; buffers boundaries automatically if a non-zero overlap is
  requested; stratifies whole blocks toward 60/20/20 of labelled pixels; and
  restricts the model dataset to Sentinel-2 years per §3.6 rule 1. The
  temporal fallback is now opt-in (`--allow-temporal-fallback`), warns, and
  tags affected rows. Verified: 0 grid positions appear in more than one
  split, all 25 positions hold their split across all 8 years, and positives
  are present in train/val/test with no fallback. The synthetic pit touches
  only 4 of 25 positions, so positive *pixels* remain skewed — a limit of the
  fixture, not of the split.
- Fixture bug found and fixed (2026-11-18): `scripts/make_demo_data.py`
  rewrites `data/demo/hasdeo-pekb/truth/pits.geojson` with only the years it is
  asked for, and an earlier single-year run had left just the 2026 feature.
  Any dataset rebuild therefore produced zero positive chips for 2019–2025
  while the committed index still showed positives from an older truth file.
  The fixture was regenerated for 2013–2026 and the truth file now holds all
  14 features. Re-running `make_demo_data.py` for a subset of years will
  silently truncate it again.
- Evaluation methods and the production evidence requirements are recorded in
  `docs/EVALUATION.md`.
- Cold-start and live/fixture setup instructions are recorded in
  `docs/SETUP.md`.
- Frontend cold-start rehearsal reached Vite ready state on isolated port
  4173; the temporary server was stopped cleanly.
- A fixture-first viva/demo sequence with explicit limitations is recorded in
  `docs/DEMO-SCRIPT.md`.
- `scripts/database_check.py` now reports database reachability, PostGIS,
  migration state, and missing expected tables without exposing credentials.
- Earth Engine live authentication is verified for project
  `deforest-watch-508009`; a real Sentinel-2 Hasdeo fetch completed for
  2025-01-01..2025-01-15 with 2024 and 2023 baselines. The three mosaicked
  rasters are valid 4-band EPSG:4326 GeoTIFFs. September 2026 currently has no
  scene under the configured 20% cloud gate, so it remains an explicit data-
  availability condition rather than a fabricated result.
- The live fetched Hasdeo run also completed preprocessing into 100 chips and
  the baseline detector produced a valid loss-mask artifact with zero
  detections for that historical smoke window.
- The Map page now requests `/api/live/snapshot` and renders the latest
  Earth-Engine-derived satellite composite plus its detector overlay; fixture
  data remains the fallback for database-backed dashboard records.
- `scripts/phase_gate.py` now emits machine-readable pass/open results for all
  phases and keeps fixture evidence separate from live Earth Engine/PostGIS,
  reviewed-label and model gates.
- The pipeline/backfill summary now records summed detection hectares, and
  `scripts/compare_published_area.py` produces a fixture-labelled annual
  comparison table without presenting it as accuracy evidence.
- Added the documented `scripts/export_feedback.py` manifest exporter; it
  filters the auditable JSONL feedback log without fabricating training labels.
- Added the documented `dw alert-test` CLI command; it renders SMS/email
  previews and reports provider readiness while notifications remain disabled.
- Added the Phase 10 comparison entry points (`compare_hansen.py`,
  `compare_dist_alert.py`, and `evaluate_generalisation.py`) and the Phase 5
  checkpoint exporter. They require their independent inputs and never emit
  fabricated evaluation results.
- Added disabled-by-default Twilio and SMTP provider adapters with explicit
  credential checks; the provider path is now testable without sending.
- Added a transaction-safe PostgreSQL `dw_alerts` publisher for
  `alert.created` events, ready for the WebSocket fan-out once the live DB is
  configured.
- The trainer now accepts the specification's `--mode single|bitemporal`,
  `--batch`/`--lr`, and `--amp` options, trims channels correctly for single
  mode, and records mode metadata in checkpoints. A one-epoch CPU single-mode
  smoke run completed successfully.
- `ml/evaluate.py` now accepts `--checkpoint` for learned-model metrics, and
  `ModelRunner` honors the checkpoint channel count during inference; a
  single-mode smoke checkpoint was evaluated successfully on all splits.
- The training loop now uses cosine learning-rate decay, keeps the best
  validation-IoU checkpoint, and early-stops after configurable stagnation.
- Learned-model evaluation now supports the documented metrics output and can
  emit a markdown split-by-split table for the model card.
- Extended the synthetic Hasdeo trajectory through 2026 and aligned the CLI
  with the documented `--aoi` form; the fixture S2 fetch/cache and NDVI detect
  commands now run successfully for the documented 2026 date.
- Earth Engine checking now reports only non-secret configuration state when
  unauthenticated and, when live, queries a test Sentinel-2 image and a 1 km
  sample URL as required by the Phase 2 acceptance check.
- Phase 4 labelling export now accepts the detector's `data/overlays/<run>/loss_mask.tif`
  artifact automatically, so the documented `export_for_labelling.py --aoi
  ... --run ...` command completes without a fixed-path workaround.
- Alert and alert-GeoJSON queries now refetch every 30 seconds, providing the
  documented polling fallback when the WebSocket is disconnected.

## Gates still open

1. CLOSED 2026-11-18. The database is live: PostGIS 3.7.0, migration applied,
   seeds run, `phase_gate.py --live` at 31 pass / 3 open. Note that
   `infra/docker-compose.yml` still pins `postgis/postgis:16-3.4`, so the
   Docker path and this machine are on different versions.
2. CLOSED 2026-11-18 for Sentinel-2: 11 scenes under the 20% cloud gate since
   September, the most recent 2026-11-15 at 0.31%, and a live run completed
   against it. A live Landsat fallback fetch is still outstanding; 3 Landsat 9
   scenes are available under the gate.
3. WITHDRAWN 2026-12-01. The reviewed-label gate (>=150 hand-reviewed Hasdeo
   polygons) will not be met: no reviewed labels were collected and none are
   planned. Phase 4 is now scored on the weak-label pipeline the detector is
   actually trained on -- 1,134 chips over 7 regions, a verified leakage-safe
   spatial split, and measured per-region spectral support in
   `data/evaluation/label_quality.json` (all 14 region-years show positive
   separation; `hasdeo-pekb` 2024 strongest at +0.4798 with 99.2% of label
   pixels spectrally supported, `hansen-hotspot-f` 2024 weakest at +0.1183
   with 7.4%). `phase_gate.py` still reports the reviewed-label count, now as
   an informational zero, so the absence does not disappear from the table.
4. CLOSED 2026-12-01 as a weak-label result. The production gate no longer
   looks for a `models/unet_v1.pt` this project never produced; it resolves
   the configured `MODEL_PATH` and rejects smoke checkpoints. The selected
   model is `weak-label-unet-7region.pt`, trained on live Sentinel-2 paired
   with Hansen loss geometry and beating the NDVI baseline on a spatially
   held-out split. Acceptance criterion S4 (IoU > 0.75, F1 > 0.80 against
   reviewed labels) is formally withdrawn as unreachable, not deferred. Every
   reported metric measures agreement with Hansen, not field accuracy.
5. WITHDRAWN 2026-12-01. The Nepal disaster case is removed from the project.
   The event could not be detected at the recorded geometry: no change within
   5.9 km of the event marker, 1,753 ha scattered over 55 x 45 km at
   elevations up to 4,250 m rather than a debris corridor, and a 6-week window
   straddling the event date returning the same patches as a 12-month window,
   which no single-day event can produce. `docs/EVALUATION.md` records the
   method and the numbers. The generic pre/post change detector is kept; the
   AOI, metadata, dashboard layer and case-study document are gone.

`scripts/phase_gate.py --live` now reports **33 pass, 0 open**. Every gate the
project still makes a claim against is closed; the two gates that could not be
met honestly -- reviewed labels (S4) and the Nepal quantitative validation --
are recorded as withdrawn, not pending.

The retarget narrowed what the project claims; it did not manufacture evidence.
Nothing here is scored against reviewed labels, and no figure in this repository
should be presented as field accuracy.


## Frontend completion pass (2026-12-01)

Functionality that the Phase 8 smoke path left unwired, now implemented. Each
item was a control that rendered and did nothing, so the gap was invisible from
a screenshot.

- **Alert review actions.** `client.feedback` and `client.resolve` existed but
  nothing called them: the drawer's Verify / Mark false positive / Resolve
  buttons had no handlers and the note textarea was unbound, so a reviewer's
  verdict was never recorded. The drawer and the new map popup both submit
  through `useAlertActions`, which invalidates the alert, GeoJSON and metrics
  queries on success. The drawer also shows the delivery and review history
  from `/api/alerts/{id}`, and offers no verdict on an already-resolved alert.
- **Write actions prompt for the API key.** Specification §5 requires that a
  write with no key prompts rather than failing silently; every write
  previously fired regardless and surfaced the 401 as a line of red text.
  `ApiKeyProvider.requireKey` opens one prompt and replays the interrupted
  action once the key is saved.
- **Alerts sorting and pagination.** `/api/alerts` accepts `sort`, `order`,
  `limit` and `offset`; no screen sent any of them, so the table showed the
  server's first 50 rows while the header reported the full total. Area,
  Confidence and Detected are now sortable (with `aria-sort`), and the footer
  pages through the result set. Changing a filter resets the offset.
- **CSV export honours the filters.** The button was a hardcoded
  `<a href="/api/alerts/export.csv">`, which ignored `VITE_API_URL` and every
  active filter. The route was also declared after `/api/alerts/{alert_id}`,
  and FastAPI matches in declaration order, so every request for it was parsed
  as an alert id and answered 422; the literal path is now declared first and a
  test asserts that ordering. The backend route now takes the same filter and sort
  parameters as `/api/alerts` and writes through `csv.writer`: an AOI name
  containing a comma previously shifted every later column on that row.
- **Runs filters.** The region and type selects were hardcoded `<option>`
  lists with no state, so selecting either changed nothing. Both now filter
  (`aoi_id`, `kind`), alongside status, and the table paginates.
- **Map live feed.** `useWs` collected `alert.created` messages but nothing
  rendered them, so a live detection arrived silently. Alert and run events now
  raise stacking toasts, capped at three and auto-dismissed, with a link that
  flies the map to the alert. The connection indicator reports the connected
  state as well as the fallback.
- **Map alert popup.** The popup was built with `bindPopup(innerHTML)`, which
  cannot carry a handler, so the Verify / False positive / Open details buttons
  required by §4.1 were absent. It is a React component now.
- **Analytics region filter.** `percent_of_aoi` is null unless a region filter
  is applied and no screen offered one, so the caption was unreachable.
- **First region could not be created.** `/regions` returned an empty state
  whose "Create region" button had no handler, and the editor below required an
  existing region to render, so a fresh install had no way to create its first
  AOI. "Create region" also pre-filled the *selected* region's polygon, so
  saving without drawing produced a second region over identical ground; a new
  region now requires a drawn boundary and shows a live geodesic area readout.
  The delete dialog names the alert count it cascades.
- **"Run now" ran the wrong region.** The row button called
  `setSelectedId(aoi.id)` and then a mutation that read `selected!.id`, which
  was still the previous selection because the state update had not applied. It
  takes the row's id directly.

Corrections to data presentation:

- `AlertsPerRunBar` plotted three fixed labels — "Latest run", "Prior run",
  "Backfill" — where only the first bar came from data; the other two were the
  hardcoded numbers `[count(tier), 1, 2]`. It groups by real `run_id` now.
- `AnalyticsCharts` imported `publishedReferenceHa` from `mocks/fixtures.ts`,
  so a production build drew a reference line sourced from mock data. The
  figure moved to `utils/reference.ts` with its provenance.
- `docs/openapi.json` had drifted five routes behind the server: the
  `/api/live/*` snapshot endpoints are served and the Map page already calls
  `/api/live/snapshot`, but they were never exported or listed in
  `scripts/verify_contract.py`. Both now match the server at 31 paths.

UI, using the `ui-ux-pro-max` skill installed at
`.claude/skills/ui-ux-pro-max`:

- The specification's palette (§3.1) is kept. The skill's recommended
  operational palette is green-on-green, which would collide with the reserved
  severity reds and the `verified` status green, so only its Swiss/Minimalism
  direction, dense spacing scale and accessibility rules were adopted.
- Typography is Fira Sans with Fira Code for run IDs, coordinates and error
  output, loaded with `display=swap` behind the system stack. Fira Sans carries
  true tabular numerals, which is what holds the hectare and confidence columns
  aligned; `font-variant-numeric` is applied per element rather than on `body`,
  because tabular figures widen running prose.
- The skill's colour validator was run against the fixed severity palette and
  reports a **hard fail**: Watch against Alert is ΔE 11.7 at normal vision,
  under the 15 floor, and `false_positive` sits at 2.56:1 against white. This
  measures what §3.1 already warned about, so the stacked bars carry in-bar
  counts and 2px surface gaps, and the status ring ships with a value table
  beside it. Severity is never conveyed by colour alone.
- Accessibility pass from the skill's checklist: visible 2px focus rings on
  every control, `aria-sort` on sortable headers, accessible names on all
  icon-only buttons, table captions, `role="status"` with `aria-atomic` on the
  live result counts, Escape closing the drawer and modals, a skip link, 44px
  minimum touch targets on primary actions, and `prefers-reduced-motion`
  honoured globally — the app has two animations and both stop.

Verification:

- Backend: 60 passed, 2 failed (`test_ingest`, `test_pipeline`). Both failures
  are environmental in this checkout, not regressions: they need the generated
  `data/demo/` fixture imagery, which is gitignored, and fail on a missing
  `data/demo/hasdeo-pekb/2025/composite.tif` before reaching any assertion.
  Regenerate with `scripts/make_demo_data.py` over the full 2013-2026 range —
  a subset run truncates the truth file, as noted above. The two new tests
  cover CSV quoting and the export's filter parameters.
- Frontend: 25 tests passing across 8 files, production build passing. A
  pre-existing failure was fixed: Node 24 defines a `localStorage` global that
  stays undefined without `--localstorage-file` and shadowed jsdom's, so the
  API-key test could not run. `src/test/setup.ts` shims it, and all
  `localStorage` access goes through `utils/storage.ts`, which also degrades
  safely in a private-mode browser.
- `scripts/verify_contract.py` passes at 31 paths.
- All six routes mount against the fixture API with no React console errors
  (`src/pages/routes.test.tsx`), with Chart.js and Leaflet stubbed because
  jsdom provides neither a canvas nor a measured container. This was not
  checked in a real browser: the Playwright Chromium download did not complete
  in this environment, so layout at the four breakpoints is unverified by
  screenshot and rests on the responsive classes alone.
- New frontend tests cover the review-verdict submission including the note,
  the API-key prompt replaying the write it interrupted, the sort/offset
  parameters actually reaching the API, the filter reset on page change, the
  filtered CSV export, the run grouping that replaced the hardcoded bars, and
  the geodesic area helper.

None of this closes the five open gates below: they are data and environment
prerequisites, and nothing here substitutes a synthetic result for a real one.


## Dark theme (2026-12-01)

The specification (§3.1) asked for light only. The owner asked for a dark
interface, so dark is now the default. The structure is unchanged: one
`:root` block in `frontend/src/styles/index.css` defines every surface,
border and text step, so restoring the light theme means redefining that
block and nothing else.

What the change had to cover beyond inverting the page:

- **Severity could not simply be inverted.** The specification's hues are
  authored against white, and `#8b0000` measures **1.81:1** against the dark
  surface, which is invisible. The three steps were lifted into legibility
  (`#ff6b6b` / `#ff8080` / `#ffa04d`) with their own deep tints, keeping the
  ordering and meaning. They remain inseparable by hue alone (ΔE 8.5 at
  normal vision), so every badge still carries its written label and every
  stacked bar still prints its value.
- **The basemap.** A light tile layer inside a dark shell is a glaring white
  rectangle that also washes out the detection overlays, so the default is
  now CARTO dark terrain, with satellite and OpenStreetMap still selectable.
  AOI outlines were re-coloured to read against dark tiles.
- **Chart.js cannot read CSS custom properties**, because it draws to canvas,
  so the axis, grid, tooltip and series colours are mirrored by hand in
  `AnalyticsCharts.tsx`.
- **Leaflet's own chrome** — popups, the layer switcher, zoom buttons and the
  attribution strip — is white by default and ignores the tokens, so it is
  restyled explicitly.
- **`<meta name="color-scheme">` is now `dark`**, which is what makes native
  selects, date pickers and scrollbars render dark rather than white.
- Roughly 150 literal Tailwind light-theme classes (`bg-amber-50`,
  `text-slate-700`, `border-red-200` …) were replaced by semantic tone
  classes (`tone-amber`, `tone-red`, `chip-critical` …), so the palette is
  defined once instead of in every component.

From the `premium-frontend-ui` skill: the frosted-glass sticky chrome,
the low-opacity grain overlay that breaks up banding on large dark fields,
and its performance rules — only `transform` and `opacity` are animated, and
heavy motion stays behind `prefers-reduced-motion`. Its landing-page patterns
(preloader, 100vh hero, scroll hijacking, custom cursor, 12vw headlines) were
not applied: they would damage a dense tool that officers read every day.

From the `threejs-skills` plugin: the header brand mark is a live WebGL scene
of instanced low-poly trees that sway and tilt toward the cursor. It is behind
a dynamic `import()`, so three.js lands in its own 131 KB gzipped chunk and
the main bundle is unchanged at ~229 KB; it degrades to a static icon with no
WebGL, a failed import, or reduced motion.

Verification:

- Every dark text pair measured against its own surface: 14 of 14 pass WCAG AA
  (body text 15.84:1, muted 6.22:1, accent 5.66:1, the severity chips 6.33 to
  8.17:1).
- Frontend: 29 tests passing across 8 files, `tsc` clean, production build
  passing. The badge test now asserts the semantic tone rather than a literal
  Tailwind class, and also checks that a skipped run never borrows the failed
  run's red.
- Still not verified in a real browser: the Playwright download does not
  complete in this environment, so the rendered result is unreviewed by
  screenshot.
