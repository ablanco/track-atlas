# Testing and verification

[Documentation index](README.md) · [Operations](operations.md#commands)

## Required checks

For application changes, run `pnpm lint`, `pnpm exec tsc --noEmit`, `pnpm build`,
and the suites relevant to the change. Report failing or skipped checks. For
shared UI, verify all six supported languages, light/dark themes, and hydration. Authentication,
CAPTCHA, and account-email changes need unit, database, and browser coverage,
including rejection/replay paths and the real widget.

Use a migrated **development database**, never production. Automated email tests
must use capture or mocked delivery. Use a separate database for concurrently
running suites that exercise shared email limits, or run them sequentially.

## Release packaging

The release workflow runs lint, TypeScript checks, and a production build in an
AlmaLinux 10 x86-64 container with Node.js 24. Packaging includes installed
maintenance dependencies and excludes local configuration, uploads, and build
caches. `node --test tests/release/package.test.mjs` checks secret/cache exclusion,
checksums, preserved pnpm symlinks, and rejection of mismatched or unsafe tags.
A local packaging check can use `bash scripts/package-release.sh . /tmp/track-atlas-release v1.0.0`
after installing dependencies and building a clean tagged checkout. Extract into
an empty directory and verify startup and CLI resolution before deploying.
The workflow does not replace the feature-specific unit, database, or browser
suites required for application changes.

Run `node --test tests/release/*.test.mjs` for all release tooling tests.
Deployment tests execute the real shell script inside temporary directories with
substituted platform commands; they never connect to a VPS or a database. They
cover checksum/tag rejection, existing-directory protection, production migration
execution, migration failure before activation, and rollback after restart or
local/public health-check failure. Validate workflow syntax with `actionlint`,
and check `scripts/deploy-release.sh` with `bash -n` and `shellcheck`. The build
workflow runs release tooling tests before packaging.

These checks do not prove production SSH, SELinux, systemd, or database
compatibility. Run the installed VPS script with `--check` as the deployment
account before the first deployment. A real deployment applies migrations and
restarts the production service; do not use it as an automated smoke test.

## Suite coverage

| Command                                    | Coverage / prerequisite                                                                                                                                                                                                                          |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm test:db:unit`                        | Database configuration and lazy connection initialization; no live database.                                                                                                                                                                     |
| `pnpm test:auth`                           | Validation, password/session/CAPTCHA policy, account actions, and mocked/captured email.                                                                                                                                                         |
| `pnpm test:storage`                        | File validation, local permissions, and B2 wire behavior on loopback.                                                                                                                                                                            |
| `pnpm test:tracks`                         | GPX parsing, derivation, chart waypoint projection/clustering, map styles, input counters, bounded workers, and large tracks.                                                                                                                    |
| `pnpm test:db`                             | Migrated database: account/session flows, legal gates, replay, tokens, and email limits.                                                                                                                                                         |
| `pnpm test:storage:db`                     | Migrated database: file, avatar, and photo lifecycle, quotas, and failures.                                                                                                                                                                      |
| `pnpm test:tracks:db`                      | Migrated database: tracks, explorer, lists, votes, GPX Studio, comments, and notifications.                                                                                                                                                      |
| `pnpm test:erasure:db`                     | Migrated database: permanent erasure, concurrency, storage failures, and retries.                                                                                                                                                                |
| `pnpm exec tsx --test tests/ui/*.test.tsx` | UI JSX component suites: `InputGroup` surfaces, admin edit validation, `track_data` sample table, elevation map highlight/chart-waypoints store, `WaypointIcon`, Elevation chart waypoints, email preferences, and legal renewal; no DB/browser. |
| `pnpm test`                                | HTTP rendering, localization, metadata, and legal/account-link routes; production-mode server required.                                                                                                                                          |
| `pnpm test:e2e`                            | Chromium UI, accessibility, themes/locales, real CAPTCHA, and capture-only account flows.                                                                                                                                                        |

Point `TEST_BASE_URL` at the task-owned server when running `pnpm test`. Its
cache-header assertions require production mode: Next.js development responses
replace page Cache-Control with `no-store`, omitting the explicit `private` directive.
For the managed capture harness, build with the same `EMAIL_TEST_METADATA` setting
used at startup so both select `.next-e2e`.

The generic `pnpm test:db` script does not include all database suites. Select the
feature suites too; administration has focused commands below. Apply all pending
migrations with `pnpm db:migrate`. Limiter clock tests need `CREATE SCHEMA`
privileges for isolated test schemas; runtime code exposes no clock or CAPTCHA
verification bypass. Tests use rollback or uniquely named fixtures with scoped
cleanup. Signup cases serialize within their file to respect the hashing guard.

## Password strength

`pnpm test:auth` covers shared scoring, multilingual common-password rejection,
score-2/3/4 boundaries, UTF-8 bounds, repetition, and action rejection without
credential echoes or mutation. `pnpm test:db` includes
`tests/db/password-strength.test.ts`: rejected signup, unchanged hashes/sessions
and reset authority after weak attempts, corrected reset, exact whitespace
preservation and replay rejection.

Run `pnpm exec playwright test tests/e2e/password-strength.spec.ts tests/e2e/signup.spec.ts tests/e2e/captcha.spec.ts tests/e2e/settings.spec.ts tests/e2e/account-emails.spec.ts --workers=1`
against a migrated loopback development database using the managed capture-only
harness. Coverage includes localized meter text in all six languages, both themes,
frontend rejection without requests, actual server rejection of tampered action
payloads, real ALTCHA, settings confirmation, reset completion and existing login.

## HTTP tests and browser harness

`pnpm test` uses `http://localhost:3000` unless `TEST_BASE_URL` is set. Start the
application separately before running these HTTP checks and set the target
explicitly when using a task-owned server. The complete suite includes admin
document cache-header assertions: run it against `pnpm start` after a production
build. Next development mode intentionally overrides document Cache-Control with
`no-store`, omitting the production `private` directive.

Install Chromium once:

```bash
pnpm exec playwright install chromium
```

By default, Playwright runs two workers and starts its own application at
`http://127.0.0.1:3100`, with isolated build output, capture-only email, and an
ephemeral local upload directory. It does not reuse your development server,
send real email, or access B2. Set `E2E_PORT` to isolate another run, for example
`E2E_PORT=3138 pnpm exec playwright test --workers=1`. Use separate migrated
loopback databases for concurrent runs and suites sharing email limits.

`tests/helpers/email-test-server.ts` starts a private ephemeral loopback sink
with a bearer secret and metadata under `/tmp/opencode`. Harness-only
`EMAIL_TEST_SINK_URL` and `EMAIL_TEST_SINK_TOKEN` are rejected in production.
Browser tests validate capture compatibility before creating fixtures. To target
an existing browser-test server with `TEST_BASE_URL`, configure a compatible
private capture harness and `EMAIL_TEST_METADATA` first. File endpoint tests skip
external servers because they require harness-owned isolated storage.

Development mode hides the Next.js indicator so it cannot cover mobile controls.
`pnpm db:down` preserves data; `docker compose down -v` deletes the volume.

### Cursor convention

Run `E2E_PORT=3280 pnpm exec playwright test tests/e2e/cursors.spec.ts --workers=1`
against a migrated task-owned loopback database named `track_atlas_cursor_*`.
The suite refuses other databases and uses the managed capture-only email/local
storage harness. It checks rendered computed cursors on representative public,
signed-in and administrator controls in all six locales and both themes, nested
icons/text/images, portals, disabled state contracts and real pending preference
controls, native fieldset disabling, file chooser buttons, text entry and map
dragging. It retains the shared hydration/error fixture. See the
[presentation audit and exceptions](architecture/presentation.md#action-cursors).

To verify production CSS ordering against the same local fixtures, build and run
serially (the cursor suite seeds sessions and never submits email-sending forms):

```bash
EMAIL_TEST_METADATA=/tmp/opencode/cursor-build.json APP_ORIGIN=https://127.0.0.1:3280 pnpm build
E2E_SERVER_MODE=production E2E_PORT=3280 pnpm exec playwright test tests/e2e/cursors.spec.ts tests/e2e/theme.spec.ts --workers=1
```

### Form field surfaces

Run `pnpm exec tsx --test tests/ui/input-group.test.tsx` to verify `InputGroup`
light/dark surface classes and transparent `InputGroupInput`/`InputGroupTextarea`
inner controls without a database or browser. Run
`pnpm exec playwright test tests/e2e/form-surfaces.spec.ts --workers=1`
against a migrated loopback development database using the managed capture-only
harness. Coverage verifies light-mode `bg-card` (`#ffffff`) and dark-mode
`dark:bg-input/30` surfaces across shared `components/ui/` controls (`Input`,
`Textarea`, `SelectTrigger`, `InputGroup` with transparent `InputGroupInput`,
and checked/unchecked `RadioGroupItem`), hover/focus-visible/disabled/`aria-invalid`
states, file-input vertical dividers, nested `bg-card` photo-picker caption
inputs, settings and explorer filter controls, homepage/standard footer
`LanguageSelect`, and all six supported locales in both themes with zero
hydration or console errors. Admin filter-bar and `bg-card` edit-form `control`
surfaces are verified in `tests/e2e/admin-ui.spec.ts`. Map basemap
`SelectTrigger` surfaces, borders, hover, focus-visible rings, and dark-mode
styling for both explorer and Track detail renderers are verified in
`tests/browser-map/basemap-preference.spec.ts`
(`pnpm exec playwright test --config=playwright.explore-map.config.ts tests/browser-map/basemap-preference.spec.ts`).
See the [form field surfaces convention](architecture/presentation.md#form-field-surfaces).

## Explorer and private lists

```bash
pnpm exec playwright test tests/e2e/explore-ui.spec.ts tests/e2e/explore-access.spec.ts --workers=1
pnpm exec playwright test tests/e2e/lists-ui.spec.ts tests/e2e/track-lists-access.spec.ts --workers=1
```

The `map display` cases in `explore-access.spec.ts` exercise real public,
collection and private-list routes, metadata authorization and WebGL maps with
synthetic provider tiles. They cover independent keyboard toggles, hide-all and
restoration, overlapping paths/endpoints, selection/highlight and color recovery,
delayed geometry/retry, basemap changes, camera preservation/explicit Fit,
spatial criteria, filter/page/history identity reconciliation, refresh, Activity,
locale and authorization cleanup. All six locales run in light desktop and dark
mobile layouts, including List/Map switching and hydration diagnostics. Run the
focused cases with `--grep 'map display' --workers=1` on the first command above.

These use the migrated development database and managed capture harness. The list
UI suite isolates response/error states; the acceptance suite exercises real
persistence and authorization. Focused list backend coverage:

```bash
pnpm exec tsx --conditions=react-server --test tests/db/lists.test.ts
```

The isolated map-component suite uses real WebGL/workers and deterministic HTTP
responses; it needs no database or email configuration:

```bash
pnpm exec playwright test --config=playwright.explore-map.config.ts
```

## Administration, discussion, and votes

Focused admin backend checks: `pnpm exec tsx --conditions=react-server --test tests/db/admin-mutations.test.ts tests/db/admin-comments.test.ts`. These require a migrated development database; use a separate database when running alongside other database suites. Email delivery is mocked.

Track discussion backend (including its DB/HTTP tests), GPX Studio handoff, track voting and explorer ranking checks run with `pnpm test:tracks:db`, including
paginated comments and owner replies, posting limits/cascades, session-bound GPX links, concurrent votes and authorization changes during lock waits. Apply migrations
with `pnpm db:migrate` first. Discussion notification/preferences backend checks
(mock transport only) run with
`pnpm exec tsx --conditions=react-server --test tests/db/discussion-notifications.test.ts`.
`DISCUSSION_EMAIL_DAILY_LIMIT` defaults to 250 attempts per UTC day, separately
from account email; set it to 0 to pause discussion sending. Focused localized browser coverage:
`pnpm exec playwright test tests/e2e/tracks.spec.ts --grep "details votes refresh"`.

Localized discussion and notification-preference browser checks (migrated
loopback development database, isolated capture-email/local-storage harness):
`pnpm exec playwright test tests/e2e/comments.spec.ts --workers=1`.

## Legal pages, signup, and session renewal

Public legal-page HTTP and frozen historical-text checks (running server):
`TEST_BASE_URL=http://localhost:3000 node --test tests/legal-pages.test.mjs`.
Localized legal navigation, revision/language switching, keyboard, mobile,
theme persistence and hydration checks (capture-only browser harness, no account
or database mutations):
`pnpm exec playwright test tests/e2e/legal-pages.spec.ts --workers=1`.
The [legal revision contract](architecture/legal-and-erasure.md#public-legal-documents-and-revision-contract)
describes how to publish corrections and material changes without rewriting
historical documents.

Adult signup and legal acceptance checks run in `pnpm test:auth`, `pnpm test:db`
and `pnpm exec playwright test tests/e2e/signup.spec.ts tests/e2e/captcha.spec.ts`.

Existing-session legal renewal uses `/{locale}/accept-legal`. Focused database
checks: `pnpm exec tsx --conditions=react-server --test tests/db/legal-gate.test.ts`.
Localized real-ALTCHA renewal, stale-action rejection, themes, language switching
and pending-session logout: `E2E_PORT=3139 pnpm exec playwright test tests/e2e/legal-gate.spec.ts --workers=1`.
Use a separate migrated loopback database and capture-only browser harness.

## Permanent account erasure

Run `pnpm test:erasure:db` and
`E2E_PORT=3140 pnpm exec playwright test tests/e2e/account-erasure.spec.ts --workers=1`.
The database suite uses fake/failing and private local object stores; browser
coverage uses the capture-only harness. Tests advance only their own tombstones;
operators must follow real deadlines in the [runbook](account-erasure.md).

## Shared footer

`pnpm exec playwright test tests/e2e/explorer-footer.spec.ts tests/e2e/legal-pages.spec.ts tests/e2e/homepage.spec.ts`.
Use a migrated local development database; the browser harness captures email.

## Recorded segment boundaries

`pnpm test:tracks` covers parser/worker limits and timing, chart separators through
envelope sampling/section pagination, and map world-copy/endpoint data. Run
`pnpm test:tracks:db` on a migrated loopback development database
for publication, HTTP data/original reads, constraints, 100-segment spatial queries
and plans, the shared 2,048-vertex display budget and unavailable fallback.

`E2E_PORT=3175 pnpm exec playwright test tests/e2e/tracks.spec.ts tests/e2e/explore-access.spec.ts tests/e2e/explore-ui.spec.ts tests/e2e/explorer-footer.spec.ts --workers=1`
uses capture-only email and ephemeral local storage. Track acceptance uploads real
GPX bytes and checks disjoint/shared-endpoint breaks, local timestamp resets,
numbered keyboard endpoints, chart paths/markers, localized segment errors,
unchanged downloads and the full 100,000-point details map. English/Spanish and
light/dark checks include hydration diagnostics. The isolated browser-map suite
uses MultiLineString HTTP fixtures with the real renderer and workers; singleton
observer assertions still count original points, not geometry parts.

Admin read coverage:
`TEST_BASE_URL=http://127.0.0.1:3221 node --test tests/admin-routing.test.mjs`
checks encoded singleton/composite detail URLs in all six locales, with document
and RSC requests and forwarded HTTPS headers. Run against a production build
started with `pnpm start --hostname 127.0.0.1 --port 3221` to reproduce the
loopback-host rewrite failure; a default-host or development server can mask it.
These unauthenticated routing checks need no database and preserve access denial.

`pnpm exec tsx --conditions=react-server --test tests/admin/*.test.ts tests/db/admin.test.ts`.
Run email-limit/mutation suites sequentially when sharing a development database.

## Multi-track parser and preview contract

`pnpm test:tracks` includes `tests/tracks/gpx-document.test.ts` at the confirmed
parser/worker seam: ordered independent outputs, exact singleton bytes,
standalone GPX 1.0/1.1 with inherited namespaces and track-local extensions,
indexed later-track failures, shared upload limits, structural preview and
Unicode title boundaries. `gpx-performance.test.ts` also processes 100 independent
tracks with 100,000 points through one native worker and reparses every isolated
output to compare its full derived data. Diagnostics report host-specific
elapsed time and sampled process RSS; RSS is not a per-worker V8 heap bound.
The existing singleton/segment, worker interruption and admission tests remain.
The representative GPX 1.0/1.1 files in `tests/fixtures/gpx/` additionally check
verbatim XML/value/order, repeated positions, shared endpoints, backward/overlapping
segment times, partial elevations and inherited/local-shadow namespaces, including
QName text spanning CDATA. The HTTP/database suite uploads the same fixtures and
reparses actual downloads before and after sibling privacy/deletion changes.

## Multi-track backend publication

`pnpm test:tracks:db` includes service/HTTP checks for ordered independent
outputs, copied metadata and first-only photos, isolated downloads and access,
all-or-none storage/DB failures, lost commit acknowledgements, same-attempt
retries/conflicts, two concurrent pending attempts (including generic file
admission), final-slot quota races, actual output bytes, deletion tombstones,
independent spatial/admin reads, full 100-output publication and account erasure.
Use a migrated loopback development database. Fault injection is
at object-store/PostgreSQL boundaries; tests do not send email. Existing singleton
and segmented publication coverage remains. `pnpm test:storage:db` and
`pnpm test:erasure:db` cover the shared quota, cleanup and erasure lifecycles;
admin checks use the focused commands above. Fresh initialization uses the
first-release `0000_initial-schema.sql` baseline. Run `pnpm db:migrate` twice to
verify initial application and subsequent no-op behavior; the integration suite
checks that the baseline hash is recorded exactly once.

## Upload attempt protocol

`pnpm exec tsx --conditions=react-server --test tests/tracks/upload-attempt.test.ts`
runs the focused protocol/state suite through the public `UploadAttempt` interface;
it also runs in `pnpm test:tracks`. No database, browser, or email configuration
is required. It covers malformed success acknowledgements (including ordered,
unique IDs and the 100-output boundary), singleton and receipt-scoped collection
destinations, lost/unknown acknowledgements and processing, definitive rejection
and correction, frozen File/metadata/photo identities/order/captions/request ID
after draft mutation and expiry, duplicate pending submissions, readiness/edit
eligibility, and identity reset only after confirmed success. These checks inspect
returned multipart requests and acknowledgement results; the existing browser
suite below retains form reset, navigation, Activity, and photo lifecycle wiring.

The controlled pending-response browser regression runs with
`pnpm exec playwright test tests/e2e/tracks.spec.ts --grep "upload progress appears once" --workers=1`.
It covers all six locales, both themes, mobile/desktop widths, a single visible
live status outside busy ancestors, disabled/busy submission, duplicate submission
prevention, and recovery through uncertain-result guidance and validation errors.
It uses the migrated loopback development database and managed capture harness.

## Multi-track upload UI

`E2E_PORT=3190 pnpm exec playwright test tests/e2e/tracks.spec.ts --grep 'multi-track|capped preview|successful upload resets|keyboard validation, retry|photo picker restores|photo staging admits' --workers=1`
uses the migrated loopback development database, capture-only
email and ephemeral local storage. Browser slices exercise the real bundled
preview worker, file/title replacement, Unicode suffix bounds, 10 MiB / 100-Track /
100,000-point preview, English/Spanish indexed errors, both themes and hydration,
lost-response replay to the collection success toast, first-only
photo captions/order, owner/guest access, singleton details, Activity recovery and
two concurrent photo uploads with a third queued.
The service confirmation seam in `tests/db/tracks.test.ts` covers current-owner
access, missing/foreign/deleted attempts and the complete 100-output projection.
Browser fixture teardown removes photos/receipts/Tracks in one transaction to
respect deferred publication constraints. Additional real browser acceptance covers later-track server validation with
retained drafts/staged photos and correction, a count-only toast beyond explorer
pagination with working collection filters, upload-only results excluding older
Tracks, scope persistence across refresh, and independent sibling edits/privacy/deletion
with unchanged surviving downloads and full map geometry. These checks retain
English/Spanish, light/dark and hydration diagnostics.

Run the broad integrated regression with a task-owned, migrated loopback
development database, capture-only email and ephemeral local storage:

```bash
pnpm exec playwright test tests/e2e/tracks.spec.ts tests/e2e/explore-access.spec.ts tests/e2e/explore-ui.spec.ts tests/e2e/explorer-footer.spec.ts tests/e2e/lists-ui.spec.ts tests/e2e/track-lists-access.spec.ts tests/e2e/admin-read.spec.ts tests/e2e/admin-ui.spec.ts tests/e2e/admin-labels.spec.ts tests/e2e/admin-photo-preview.spec.ts tests/e2e/admin-comments.spec.ts tests/e2e/comments.spec.ts tests/e2e/theme.spec.ts --workers=1
pnpm exec playwright test --config=playwright.explore-map.config.ts
```

Run these browser commands sequentially, or assign distinct `--output` directories;
both configurations otherwise use `test-results`, so a concurrent invocation can
remove another run's trace artifacts.

`tests/tracks/basemap-lifecycle.test.ts` exercises the shared lifecycle interface
used by both renderers, with real style resolution and controlled platform time.
It covers initial/switch deadlines, details/explorer Street policy, obsolete
attempts and removed sources, repeated failures/recovery, localized style changes
and Activity teardown. Run it with `pnpm test:tracks`; the isolated WebGL suite
below verifies its React/MapLibre wiring and retains geometry/camera/drawing checks.

The focused `basemap-error-toast.spec.ts` browser-map suite forces provider tile
failures through both renderers, checks one shared error toast per attempt,
dismissal and retry, and covers all six locales in both themes with hydration
checks. Run it with
`pnpm exec playwright test --config=playwright.explore-map.config.ts basemap-error-toast`;
it uses fixture geometry and requires no database or real email.

The `satellite-referrer.spec.ts` browser-map suite uses a fixture public token and
provider routes that reject missing or excessive referrers. It verifies metadata
and image tile loading in both renderers under a document-level no-referrer
policy, without leaking page paths or queries. The pure policy tests in
`tests/tracks/map-request.test.ts` also reject lookalike hosts, alternate ports and
non-HTTPS destinations. These suites never use a real Mapbox token.

The live hosted-basemap case is optional (`RUN_LIVE_BASEMAP=1`); deterministic
fixtures run real WebGL and workers without relying on provider availability.
Keep large-data thresholds and existing timeout/resource assertions intact.
Run the combined admin backend fixtures serially:

```bash
pnpm exec tsx --conditions=react-server --test --test-concurrency=1 tests/admin/*.test.ts tests/db/admin.test.ts tests/db/admin-mutations.test.ts tests/db/admin-comments.test.ts
```

Concurrent admin read/mutation files can delete one another's fixture targets.
Erasure/last-admin checks require a dedicated database without pre-existing active
administrators. Serialize the generic database files with `--test-concurrency=1`
when their concurrent limiter checks exhaust the shared connection budget; this
preserves the tests' internal concurrency and quotas.

## Search discovery and social previews

Use a migrated loopback development database and the managed capture-only harness:

```bash
SEO_INDEXING_ENABLED=true APP_ORIGIN=https://127.0.0.1:3198 EMAIL_TEST_METADATA=/tmp/seo-build-metadata pnpm build
SEO_INDEXING_ENABLED=true E2E_SERVER_MODE=production E2E_PORT=3198 pnpm exec playwright test tests/e2e/seo.spec.ts tests/e2e/homepage-canonical.spec.ts --workers=1
SEO_INDEXING_ENABLED=false APP_ORIGIN=https://127.0.0.1:3198 EMAIL_TEST_METADATA=/tmp/seo-build-metadata pnpm build
SEO_INDEXING_ENABLED=false E2E_SERVER_MODE=production E2E_PORT=3198 pnpm exec playwright test tests/e2e/seo.spec.ts tests/e2e/homepage-canonical.spec.ts --workers=1
pnpm exec tsx --conditions=react-server --test tests/seo/*.test.ts
pnpm exec tsx --conditions=react-server --test --test-concurrency=1 tests/db/tracks.test.ts tests/db/photos.test.ts
```

Run each build and its matching browser invocation sequentially. Homepage metadata
includes prerendered data, so rebuild when changing deployment settings rather
than changing only the server flag. The production capture harness
connects over loopback HTTP and configures the trusted public origin as HTTPS;
assertions distinguish the transport URL from public metadata URLs. A production
build is required to verify the installed crawler workaround. Keep pnpm install
scripts enabled so both the page-entry patch and compiled-renderer postinstall
patch apply. The Track response is large enough to catch hidden progressive
chunks even when metadata and all-ready blocking already work. The opt-in run checks localized server-rendered
headings, body text and verbatim multiline descriptions with JavaScript disabled
and a crawler user agent, plus metadata, canonical links, JSON-LD, text normalization, themes,
owner/administrator privacy, gallery ordering/removal, stripped anonymous JPEG
previews, edits, sitemap and duplicate exclusions. The default run checks noindex,
empty sitemap, robots and resource availability. The focused SEO tests cover all
supported canonical/alternate languages and Open Graph regional identifiers, plus
anonymous eligibility, owner deactivation, deletion and invalid IDs. Existing
Track/photo suites retain GPX/file invariants and withdrawal coverage. No real
email is sent. Production builds require a trusted HTTPS `APP_ORIGIN`.

The homepage canonical suite checks all six locales with JavaScript disabled for
ordinary, Googlebot and Twitterbot user agents. It requires exactly one canonical
in the parsed document's head, reciprocal language links, matching social metadata,
query-free URLs and query-specific noindex. Separate HTTP requests inject hostile
Host/forwarded headers, and both indexing modes verify sitemap consistency.

For the rendered partial-failure check, use a dedicated migrated loopback database
whose name starts with `track_atlas_seo_review_`, and add
`SEO_TEST_SCHEMA_FAULTS=true` to the production browser command. Run it alone:
the test temporarily renames the vote table at the PostgreSQL boundary, verifies
generic noindex metadata and the unavailable body with no public OG/JSON-LD in
both locales, then restores the table in `finally`. It also temporarily substitutes
a read view hiding GPX rows to verify unavailable-backing-file exclusion without
weakening attached-file invariants, restoring the table in `finally`. No application
test bypass is installed. Ordinary runs verify separate guest, owner and
administrator sessions. Eligible pages have no `X-Robots-Tag` header;
their metadata decides indexing. Excluded paths retain the noindex header.

## Track toolbox sharing

On a migrated isolated loopback development database, run the capture-only
browser harness with `E2E_PORT=3203 pnpm exec playwright test tests/e2e/tracks.spec.ts --grep toolbox --workers=1`.
The browser platform boundary controls native sharing and clipboard outcomes;
assertions observe real controls, saved versus draft edits, localized payloads,
feedback timing, dialog selection/focus/dismissal, both themes and hydration.
Native operating-system share sheets and destination previews are outside this
automated browser seam.

## Retained GPX waypoints

`pnpm test:tracks` covers pure/native-worker extraction of GPX 1.0/1.1 names,
descriptions, off-path/unnamed points, invalid coordinate skipping, whole-document
limits and multi-track isolation. `pnpm test:tracks:db` checks authorized HTTP reads
from retained private originals, guest public/owner/foreign/inactive access,
integrity failures, byte-exact downloads and explorer omission. Extraction is
read-time, so existing singleton originals require no data migration or backfill.

On a migrated isolated loopback development database, run the capture-only
browser harness:

```bash
pnpm exec playwright test tests/e2e/tracks.spec.ts --grep 'retained waypoints|waypoints wrap|waypoint location pages|waypoint grouping' --workers=1
```

Category coverage additionally runs all six languages in both themes (dark at
mobile width), with real WebGL and synthetic provider responses:

```bash
pnpm exec playwright test tests/e2e/tracks.spec.ts --grep 'POI categories' --workers=1
```

The synthetic category fixture covers all 35 category icons, generic unsafe input,
homogeneous and mixed coincident groups, endpoint overlap, localized popup text,
keyboard activation, Close/Escape focus restoration, unchanged downloads and
icon consistency through all four basemaps. Parser/native-worker tests cover
all 40 source symbols (with store/lodging aliases), normalization, field precedence,
duplicate fields, exact extension namespaces,
legacy files without categories and markup/URL fallback. The retained-waypoint
HTTP test also checks read-time category extraction without persistence changes.

These use real rendered WebGL maps and provider fixtures, checking English/Spanish,
light/dark, desktop/mobile, plain text and no embedded fetches, coincident endpoints,
keyboard popup dismissal/focus, path-only framing, byte-exact originals, dateline
aliases, precise source grouping, marker/popup pagination, real touch input, and
navigation cleanup. The broader Track and
explorer browser suites retain the no-waypoint, isolated multi-track and full
100,000-point regressions.

## Language coverage and input counters

`node --test tests/message-catalogs.test.mjs` validates all six catalogs, including
recursive key parity, nonempty text, ICU formatting at several counts, matching
arguments, nonempty rich legal links, and cross-catalog terminology checks
outside `Legal.documents.*` (English `log in`/`log out` and sentence-case
`track`, sentence-case track nouns in Spanish/French/Portuguese/Italian,
European Portuguese session/character/tag copy, German capitalized standalone
`Track` nouns, and harmonized French/German/Italian auth and track copy).
`pnpm test:tracks` includes `tests/tracks/input-counter.test.ts` covering frozen
`TRACK_LIMITS` and `DISCUSSION_LIMITS`, trimmed Unicode code-point counting,
status bands (`normal`/`approaching`/`limit`/`exceeded`), and threshold-only
announcement transitions. `pnpm test:auth` covers all six birthday
formats, account-email rendering, recovery language, and legal-renewal destinations.
The HTTP localization/homepage suites also cover all six locales; legal revision digest pins protect published text in all six languages while
retaining the original English/Spanish pins.

On a migrated loopback development database, run the capture-only browser harness:

```bash
pnpm exec playwright test tests/e2e/localization.spec.ts tests/e2e/theme.spec.ts --workers=1
pnpm exec playwright test tests/e2e/tracks.spec.ts --grep "input counters render localized" --workers=1
```

The localization suite checks every language in both themes at mobile width,
query-preserving language switching, legal-link text, and successful signup with
real local CAPTCHA verification in each new language. It verifies date-only
birthdays and the recorded legal-acceptance locale in PostgreSQL. The focused
counter case checks `InputCounter` rendering, `tabular-nums`, live status and
polite live-region transitions, light/dark themes, and zero hydration/console
errors across all six locales.

## Online database pruning

Run `pnpm test:prune:db` against a migrated loopback development database with
`CREATE SCHEMA` privileges. Tests use disposable schemas and a test-only database
clock to verify eligibility, active protection retention, batch bounds, overlapping
cleaners, skipped row locks, in-flight email writers, daily budgets across a
midnight table-lock wait, and expired CAPTCHA replays after a deletion wait.
No email is sent or external storage accessed. Authentication regression coverage
also uses `pnpm test:auth`, `pnpm test:db`, and the capture-only browser harness:

```bash
pnpm exec playwright test tests/e2e/captcha.spec.ts tests/e2e/signup.spec.ts tests/e2e/login.spec.ts tests/e2e/account-emails.spec.ts --workers=1
```

## Shared photo drafts

`pnpm test:tracks` includes `tests/tracks/photo-draft.test.ts`, exercising the shared
mutable draft interface with controlled transport, object URLs and clock. It covers
malformed success, deterministic two-slot admission, removed/superseded completions,
stable keys/captions/order, detached submission values, synchronous lease gates,
attached photos and Activity release/recovery. Browser acceptance retains real
photo upload, expiry/retry, edit persistence, gallery ordering and Activity tests.
The `photo draft rejects malformed success` cases additionally verify retry and
caption focus retention in all six locales and both themes, with hydration checks.

Run against a task-owned migrated loopback database and the managed capture-only
harness:

```bash
pnpm test:storage
pnpm test:tracks
pnpm test:storage:db
pnpm test:tracks:db
pnpm exec playwright test tests/e2e/tracks.spec.ts --grep 'photo|successful upload resets|owners edit tracks|keyboard validation, retry|multi-track lost response|multi-track later server rejection' --workers=1
```

## Speed chart sections

Use the migrated loopback development database and managed capture-only harness:

```bash
pnpm exec playwright test tests/e2e/tracks.spec.ts --grep 'speed chart pagination|accessible analytics charts|partial chart gaps|100,000 recorded points|fragmented 100,000-point' --workers=1
```

Speed pagination coverage observes the rendered chart's distance axis and visible
controls: first/middle/last sections, numbered selection, bounded ellipses,
unavailable controls, keyboard and touch, unchanged URL/scroll, single-section
omission and reset on another Track. All six locales run at mobile width in both
themes with hydration diagnostics. Existing analytics and upper-limit cases
retain gaps, tooltips, segment boundaries, rendering budgets, and elevation
section navigation; `pnpm test:tracks` checks the underlying chart calculations.
The shared browser error fixture also rejects Next.js static-shell invariants.
Development retains default metadata streaming to avoid the Next.js 16.4.6
validation bug; use the production SEO harness for initial-head metadata checks.

## Elevation chart map highlight

```bash
E2E_PORT=3192 pnpm exec playwright test tests/e2e/tracks.spec.ts --grep 'elevation chart hover|elevation chart highlight' --workers=1
```

Coverage verifies pointer hover/leave, keyboard stepping/blur, unchanged map
viewport, non-interactive `aria-hidden="true"` / `pointer-events: none` marker
rendering, speed-chart isolation, light/dark themes, multi-segment shared
cumulative distances and hidden boundary separators, antimeridian unwrapping,
multi-section and client-navigation clearing, and partial/absent elevation
tracks. Unit coverage runs in `pnpm test:tracks` and
`pnpm exec tsx --test tests/ui/track-highlight.test.tsx`.

## Elevation chart waypoints

```bash
pnpm exec tsx --conditions=react-server --test tests/tracks/chart-waypoints.test.ts
pnpm exec tsx --test tests/ui/waypoint-icon.test.tsx tests/ui/track-highlight.test.tsx tests/ui/elevation-chart-waypoints.test.tsx
```

`tests/tracks/chart-waypoints.test.ts` (included in `pnpm test:tracks`) covers
within-segment edge projection, the inclusive `100 m` lateral proximity
threshold, single closest-pass selection and deterministic tie-breaking on
loops and out-and-backs, GPX track segment-break isolation, antimeridian
(`±180°`), high-latitude wide-longitude edges and polar coordinates,
`projectChartWaypointsFromTrackData` payload validation, hierarchical
bounding-box pruning on 100,000-point Tracks, elevation interpolation and
Measurement gaps, Chart section filtering, and `44 px` horizontal pixel-space
clustering.

The UI component suites require no database or browser and share
`tests/helpers/mini-dom.ts` for lightweight DOM hydration/interaction checks:
`tests/ui/waypoint-icon.test.tsx` verifies regular-weight `aria-hidden` icons
and `generic` (`MapPin`) fallback across all Waypoint categories;
`tests/ui/track-highlight.test.tsx` covers the isolated chart-waypoints store
slice, `useTrackChartWaypoints(false)` subscription gating, and synchronous
unmount/`<Activity>` cleanup in `TrackHighlightProvider`; and
`tests/ui/elevation-chart-waypoints.test.tsx` covers shared Base UI `Popover`
single/cluster details, plain-text rendering, shared `WaypointPages` 50-item
cluster pagination, hover/focus/click and `Escape`/outside-click/close-button
dismissal (including preserving clicked cluster-member highlights on pointer
leave, avoiding focus theft on `Escape` during hover preview, and clearing stale
cluster IDs across re-clustering), and race-free highlight handoff in
`ElevationHighlightCoordinator`. Browser E2E coverage in
`tests/e2e/tracks.spec.ts` verifies Elevation chart waypoint icons and vertical
guide lines, off-path exclusion, clustering, portaled hover/click/keyboard
details, clicked cluster-member persistence, `Escape` hover-preview focus
preservation, synced map highlight without moving the map viewport, section and
navigation cleanup, HTTP 500 `/api/tracks/:id/data` graceful degradation,
light/dark themes, and localized copy.

## Following foundation

`pnpm exec tsx --conditions=react-server --test tests/db/following.test.ts` uses a
migrated task-owned loopback database named `track_atlas_follow_*`. It exercises
session-owned services/HTTP, concurrent desired states, publication batches and
immutable private/public evidence, preference independence/token revocation,
pagination and inactive identities, avatar integrity and unfollow during I/O,
account-lock expiry/deactivation races, first-stage erasure, migration constraints,
audit triggers and admin exclusions. It sends no email. Run with the ordinary
Track, account-email, erasure and pruning regressions sequentially to avoid shared
limiter conflicts. Integrated UI/delivery/browser coverage belongs to #74–#76.

## Durable digest delivery and opt-out

Use a migrated, task-owned loopback development database named
`track_atlas_follow_*` (the earlier `track_atlas_digest_75` is also accepted);
never point these suites at production. The shared naming convention allows
Following and digest suites to run together against one task-owned database. The focused
processor suite clones migrated table constraints into disposable schemas and
controls PostgreSQL time there, without adding an application clock bypass.
Transport is mocked, including acceptance and ambiguous outcomes.

```bash
pnpm test:digests:db
pnpm exec tsx --conditions=react-server --test tests/auth/digest-renderer.test.ts tests/auth/email.test.ts
pnpm exec tsx --conditions=react-server --test --test-concurrency=1 tests/db/prune.test.ts tests/db/account-emails.test.ts tests/db/account-email-service.test.ts tests/db/email-clock.test.ts tests/db/account-erasure.test.ts
E2E_PORT=3276 pnpm exec playwright test tests/e2e/following.spec.ts tests/e2e/digest-opt-out.spec.ts --workers=1
```

Public processor coverage includes concurrent/repeated runs, closed-day inclusion,
catch-up/expiration, unconfirmed deferral, budget independence/zero/resume, rejection
retry delays/exhaustion, uncertainty, persistence failure after acceptance,
midnight before/inside dispatch, final follow/consent/access withdrawal and pruning.
Integrated acceptance creates actual multi-track GPX uploads from two uploaders
through `createTrack`, establishes follows through `setFollowing`, and checks one
captured digest containing every new output while excluding pre-follow uploads.
A controlled monotonic clock also checks that zero/expired run budgets defer work
and later bounded invocations eventually deliver to all recipients once. A stable
cohort of more than 100 unconfirmed/future-retry jobs tests progress to eligible
recipients in the middle and tail across repeated short runs. Empty-window tests
check closure at limit zero without token issuance and preservation of the final
same-day quota slot for actual content.
Opt-out HTTP checks scanner GET, strict bodies/CSRF, invalid/expired/concurrent
replay and independent preference effects. Renderer checks all six catalogs,
literal user text, grouping and bounded overflow.

The managed loopback browser harness forces capture-only email and ephemeral
storage; these opt-out cases seed dedicated purpose tokens and send no email.
All six languages run in both system color schemes, observing native keyboard
confirmation, scanner-safe GET, security headers, asset-free content, POST result
without query token and replay. Browser tracing is disabled for this file because
the URLs/forms contain bearer authority. The standalone confirmation has no
React hydration boundary. Run normal lint, typecheck and build plus account,
Track, erasure and pruning regressions after changes to shared transport/maintenance.
Run browser and production builds serially: both generate Next route types.
Install locked dependencies inside the checkout with
`pnpm install --frozen-lockfile --offline` when the local store is available; an
external node_modules symlink cannot validate normal Turbopack builds.

`E2E_WEBPACK=1` selects the supported development webpack fallback in the managed
harness when external dependency symlinks cannot be resolved by Turbopack. Normal
checkouts retain the default bundler; production browser mode is unaffected.

## Following UI acceptance

`tests/e2e/following.spec.ts` uses the managed capture-only email harness and an
independent migrated loopback development database whose name begins
`track_atlas_follow_`. Run it serially, for example:
`E2E_PORT=3174 pnpm exec playwright test tests/e2e/following.spec.ts --workers=1`.
Set DATABASE_URL privately for that task database before migrating/running.
Use locally installed dependencies for this styled browser suite; the project
uses the Turbopack Tailwind loader.
The harness owns ephemeral local file storage, captures all email and refuses
unverified external servers. Browser fixtures create only synthetic accounts and
clean up their own records. No real email or production database is permitted.

Coverage includes persisted desired follow state across Tracks, guest login
entry, owner hiding, unconfirmed followers, independent digest preferences,
failed-change retention, private account isolation, inactive identity redaction,
complete pagination/clamping, history/session refresh, six locales, light/dark
rendering and keyboard operation. The shared fixture fails on hydration, blocking
route and uncaught browser errors. Foundation HTTP/DB tests remain in
`tests/db/following.test.ts`; delivery/token verification belongs to its own suite.

## Start-point weather

```bash
pnpm test:weather
pnpm exec tsx --conditions=react-server --test tests/db/tracks.test.ts
E2E_PORT=3261 pnpm exec playwright test tests/e2e/weather.spec.ts --workers=1
```

Use a migrated isolated loopback development database. The forecast service seam
injects HTTP transport and clock, testing recorded-order reference, local IANA
zones/DST, current horizon, units, missing/partial/stale data, failures, expiry,
conditional requests, coalescing, 512-key capacity and provider admission/cooldown.
The authorized Track seam tests private/public access before and after cache
warming, foreign viewers, withdrawal/inactive owners and separate multi-track
starts with segment breaks and a loop. Existing Track HTTP tests retain session,
legal eligibility and backing-file integrity coverage.
The browser suite covers all six languages in both themes, dark at mobile width,
anonymous public Track display, localized forecast timestamps and units, partial
values, attribution and keyboard access, no provider requests from the browser,
hydration and usable details after failure. The managed email harness preloads
`tests/helpers/weather-preload.mjs` into the child Node process; it intercepts
all MET HTTP requests, so ordinary Track browser regressions also stay offline.
Latitude 41 is a deterministic provider-failure fixture, not an application flag
or configurable provider URL. No real email or provider traffic is sent.

Weather browser coverage also checks initially collapsed local-day summaries,
keyboard popover opening, Escape/close/outside dismissal, focus restoration,
viewport bounds and exclusive day selection. Daily temperature ranges use
available six-hour samples; popovers keep full interval information.
