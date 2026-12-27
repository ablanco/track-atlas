# Routing, rendering, and presentation

[Architecture overview](../../ARCHITECTURE.md) · [Documentation index](../README.md)

## Routing and rendering

- `/[locale]` renders the homepage and `/[locale]/signup` renders signup
  in all six supported languages.
  The homepage hero includes a prominent localized Explore tracks link to the
  public explorer, available regardless of session state.
- `/[locale]/settings` renders account settings for authenticated users;
  guests redirect to the localized homepage. Settings metadata excludes indexing.
- `/[locale]/confirm-email` and `/[locale]/reset-password` inspect single-use
  account links. They do not require an
  existing session; the token supplies authority for the corresponding mutation.
  The proxy adds no-referrer, private/no-store, and noindex/nofollow headers.
- `i18n/routing.ts` uses always-prefixed locales and English as the default.
  `proxy.ts` negotiates unprefixed routes such as `/signup`, excluding API,
  framework, and file paths. `proxy.ts` strips any client-supplied internal
  `x-track-atlas-not-found` header and tags unsupported BCP-47 language prefixes
  (plus direct `/_not-found` requests in development) with that request header
  and `X-Robots-Tag: noindex, nofollow`. `next.config.ts` `beforeFiles` rewrites
  tagged requests internally to `/_not-found` in production (or `/` in
  development, where `/_not-found` would match `/[locale]` whereas `/` has no
  root `page.tsx`), bypassing Next.js 16.4.6's `x-middleware-rewrite` loopback
  host normalization (`127.0.0.1` -> `localhost`) that would otherwise proxy
  externally over HTTPS behind TLS termination (`next start --hostname
127.0.0.1` receiving public `Host` and `X-Forwarded-*` headers). Tagged
  requests return HTTP 404 with the standalone branded `app/global-not-found.tsx`
  document instead of becoming nested locale redirects (`app/[locale]/layout.tsx`
  and `i18n/request.ts` retain locale checks as defense in depth).
- `i18n/navigation.ts` supplies locale-aware links/navigation. The language
  switcher uses the shared shadcn select with a decorative Phosphor flag and
  native language names. Options come from the supported locales in
  `i18n/routing.ts`, with exhaustive display names in `i18n/languages.ts`.
  Selection navigates immediately, retaining the pathname and existing query
  policies, saving the locale preference, and preserving the theme. Account-link
  selectors retain only a single valid token and do not prefetch destinations.
- `app/[locale]/layout.tsx` is the root layout. It validates the locale, declares
  static locale parameters, loads Geist fonts through `next/font`, and provides
  the shared navigation, theme provider, and translation provider.
- Pages provide localized metadata and language alternates. Translation loading
  uses `next/root-params` and the request configuration in `i18n/request.ts`.

With `cacheComponents` enabled, public shells can be prerendered while
request-specific content streams under Suspense. Homepage Explore/Upload links
are available regardless of session state. Signup's `GuestForm` calls `await connection()` before
authentication and loading the current legal revisions. Signed-in visitors see an
already-signed-in notice and homepage link, or continue to upload when the fixed
upload intent is present, not the signup form; lookup failures
show an unavailable message rather than a registration form. The header auth
control also reads the session at request time under its own Suspense boundary;
failed lookups show unavailable/retry feedback, not a false guest state.
Session-dependent output must not enter a shared public cache.
Settings also calls `connection()` within its Suspense boundary before reading
the cookie and profile. Lookup failures show an unavailable alert without private
fields/forms. Only first/last/display name, email, confirmation status, date of birth, and the
optional avatar file ID reach the settings client. Date of birth remains a date-only `YYYY-MM-DD` string and is
displayed in a read-only date input without timezone conversion.

## Presentation and browser state

The shared header contains the brand, explorer navigation, and account controls.
Below 640px, the explorer link shows only its compass icon while retaining its
localized accessible name; larger screens also show the label. It has no tooltip.
Below 640px, the shared header's guest login button renders as a 44×44px button
displaying a sign-in icon while retaining its localized accessible name; larger
screens show the text label. Across viewports it matches the explorer link's
transparent resting surface and muted hover/focus highlight. On mobile, the
authenticated menu trigger shows only the avatar; desktop also shows the
username and dropdown caret. Missing or failed avatar images fall back to
the first and last name initials. The button retains the full accessible name.
Language navigation, GitHub, and the theme switch live in a shared page footer.
Public, user-collection, and private-list explorer pages hide the footer to
reserve the remaining height for their map and independently scrolling results.
The homepage adds marketing section links and uses a brand footer with language,
theme, and GitHub controls.

Viewport-height shells follow dynamic viewport units (`dvh`) so mobile browser
toolbars do not jump or clip floating controls: `app/[locale]/layout.tsx` omits
a fixed `h-full` on `<html>` and sizes `<body>` with `min-h-dvh flex flex-col`
so standard routes fill short viewports while growing naturally on scrollable
pages. Explorer routes (`/[locale]/tracks`, `/[locale]/users/[id]/tracks`, and
`/[locale]/lists/[id]`) lock `body` to `height: 100dvh` in `app/globals.css`
without setting `overflow: hidden` on `body`, allowing the explorer split view
to bound internal scrolling and keep the floating footer and mobile Map/List
pill within the dynamic viewport while private-list error/sign-in fallbacks
remain scrollable. Shared overlays, dialogs, bottom drawers, explorer filter
drawers, and the track photo lightbox also bound height with `dvh`
(`min-h-dvh`, `100dvh`, `90dvh`, `85dvh`, `20dvh`). The desktop-only sticky
administration sidebar (`components/admin/panel.tsx` and
`components/ui/sidebar.tsx`) intentionally retains `svh` (`calc(100svh - 2rem)`
/ `min-h-svh`) to avoid sticky-height jitter during vertical page scrolling.

`components/ui/` contains the shadcn/ui Base UI Vega primitives used throughout
existing pages: buttons, inputs, fields, alerts, avatars, dialogs, dropdown menus,
and the theme switch. Forms retain React actions and existing server validation;
no client form-state library is introduced. Field errors are associated with inputs
via `aria-describedby`; a focused form-level alert owns error announcements.
CAPTCHA remains the ALTCHA widget, with colors mapped to Vega tokens. Ordinary
page structure and locale navigation retain semantic HTML. File inputs share a
semantic-border vertical divider between the native file chooser button and the
filename, including the avatar and Track upload pickers.

### Form field surfaces

Form controls use `bg-card` (`#ffffff`) in light mode to separate editable
fields from the warm off-white `--background` (`#f7f8f4`) page canvas while
retaining `dark:bg-input/30` in dark mode:

- Shared `components/ui/` primitives — `Input`, `Textarea`, `SelectTrigger`
  (with `hover:bg-muted/50` in light mode and `dark:hover:bg-input/50` in dark
  mode), outer `InputGroup`, and unchecked `RadioGroupItem` (preserving
  `data-checked:bg-primary` when selected) — plus the shared raw `adminControlClass`
  string in `components/admin/shared.ts` follow this convention.
- `InputGroupInput` and `InputGroupTextarea` stay `bg-transparent dark:bg-transparent`
  so the outer `InputGroup` owns a single unified surface with no seams around
  inline addons (such as `components/password-input.tsx` visibility toggles or
  settings email confirmation badges).
- Controls inside elevated `bg-card` or `bg-popover` containers — including
  staged photo caption inputs (`components/photo-picker.tsx`), the admin record
  edit form (`components/admin/edit-form.tsx`), dialogs, the homepage footer
  `LanguageSelect`, and map basemap `SelectTrigger` overlays
  (`components/explore-map-renderer.tsx`, `components/track-map-renderer.tsx`) —
  keep clear boundaries via their 1px `--input` border (`#779294` light /
  `#5b858b` dark), `shadow-xs`, and focus-visible `--ring` treatment.
- Outline `Button` controls (`components/ui/button.tsx`) keep `bg-background` in
  light mode to remain visually distinct from text and selection fields, while
  `altcha-widget` already maps `--altcha-color-base` to `var(--card)`.

### Avatar shape

Track Atlas uses size-proportional rounded-square (squircle) avatars across
`components/ui/avatar.tsx` rather than circles. Rounded-square corners align
avatars with the application's geometric radius scale and visually distinguish
user identities from circular cartographic map markers, waypoints, and the
circular `BrandMark` emblem, while keeping the 128×128 Settings upload preview
consistent with the Track details author portrait.

- `Avatar` applies `rounded-md` (8px) for `sm` (24px: Track comments, Explorer
  result-row uploaders, and `components/user-menu.tsx`, which keeps `size="sm"`
  with `max-sm:size-8` on mobile so the avatar stays concentric with its
  `rounded-md` trigger button), `rounded-lg` (10px) for `default` (32px:
  Following list and Explorer collection headers), and `rounded-xl` (14px) for
  `lg` (40px) as well as 128×128 portraits on Track details and Settings.
- `AvatarImage`, `AvatarFallback`, and `Avatar`'s subtle `::after` inner border
  ring use `rounded-[inherit]` so caller overrides propagate cleanly; the
  Settings preview keeps `bg-muted object-contain` for full-aspect upload
  inspection and `rounded-none after:hidden` for empty/unavailable text states.
- `AvatarGroupCount` mirrors `Avatar`'s size-proportional radii, while
  `AvatarBadge` remains `rounded-full` as a status dot.
- Matching avatar `Skeleton` placeholders (`rounded-md` at 24px in Track
  comments, `rounded-lg` at 32px in Following and Explorer rows) and the small
  `ExploreEntryHint` button wrapper (`rounded-lg`) follow the same rounded-square
  geometry. Administration views render no visual avatars.

### Action cursors

`app/globals.css` supplies a base-layer pointer cursor for semantic click targets:
links with destinations, buttons, summaries, native selects/options, action inputs,
checkboxes/radios, file pickers (including their chooser button), sliders, and
equivalent ARIA action roles. Labels that activate a control use a pointer too.
Descendant text, icons and thumbnail images inherit the target's cursor; portals
use the same global convention. Shared menu items, select items/scroll arrows and
input-group focus addons explicitly use pointer utilities. Explorer result rows
also use a pointer because clicking their non-link content selects the Track.

Native `:disabled` (including inherited fieldset disabling), `aria-disabled=true`
and Base UI `data-disabled` states use `not-allowed`, including descendants.
`data-disabled=false` remains enabled. These state rules sit outside Tailwind
layers so pointer utilities cannot make an unavailable action appear enabled.
Activating labels follow contained, adjacent or shared-Field disabled controls;
fieldset labels follow their controls’ native disabled state. Links and controls
in the first legend remain actionable under native fieldset rules. ALTCHA’s
separate checkbox/label wrapper has a scoped disabled-label rule. New labels must retain one of these
associations when their control can become unavailable. Cursor styles do not
alter pointer events, keyboard semantics, focus indicators or touch handling.

The source audit for #80 covers:

| Area                            | Targets covered                                                                                                                                                                                |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Homepage and navigation         | Header/footer links, mobile navigation, demo tabs, locale options, theme switch, account menu                                                                                                  |
| Authentication and account      | Login/signup/recovery/reset/confirmation/legal forms, ALTCHA native checkbox, password visibility, profile/avatar/password/preferences and confirmation dialogs                                |
| Explorer, collections and lists | Filters, range sliders, spatial controls, result rows, pagination, bookmarks, list creation/rename/delete and floating footer                                                                  |
| Track details and uploads       | Metadata editing, activity/difficulty/visibility, tags, GPX/photo pickers, staging actions, gallery thumbnails/carousel, votes, discussion, sharing/tools, weather, waypoints and map controls |
| Following and administration    | Follow/unfollow, preference controls, sidebar links, table actions, selection checkboxes, native filters, page-size options, pagination and mutation dialogs                                   |

Text entry retains the browser's text cursor, and ordinary text outside targets
remains selectable without a pointer. Non-actionable confirmed-email badges use a non-actionable cursor. MapLibre's canvas keeps its grab/grabbing/box-zoom cursors;
drawing overlays and gestures retain their existing behavior. Drawer drag handles
keep grab/grabbing and sidebar rails keep directional resize cursors. Photo slides
are swipe surfaces rather than click targets; their thumbnails and navigation
buttons use pointers. Draggable photo staging rows retain native drag behavior.
Disabled states take precedence over these exceptions when applicable.

The rendered-cursor browser suite checks representative public, signed-in and
administrator views in every locale and both themes, including nested content,
portals, pending/re-enabled controls, native fieldset disabling, file chooser
pseudo-elements, text entry and map dragging. It is not an exhaustive traversal
of every route or every possible pending/error state; unused drawer/rail primitives
are audited in source. Native operating-system select/file dialogs are outside
the computed-style browser seam.

`app/globals.css` owns the Track Atlas brand light/dark semantic colors, radius
scale, navy-tinted shadow scale (`--shadow-color`, `--shadow-2xs` through
`--shadow-xl`), and navy-tinted modal/drawer overlay token (`--overlay`). Navy,
green, teal, orange, off-white, and white anchors feed readable light and
navy-tinted dark treatments; routine hover surfaces use subtle teal tints, while
orange highlights remain restrained, and `--info*` tints align to the navy hue.
Elevation and speed have independent green/orange chart tokens, with
brand-derived administration series; `components/ui/chart.tsx` scopes dark chart
tokens to `[data-theme="dark"]`. `components/brand-mark.tsx` renders the
approved compact SVG artwork inline in the header, preserving its geometry with
brand-token fills and a theme-aware outline; application controls continue to
use Phosphor icons. See [brand theme](../brand-theme.md) for the agreed color
roles. The Tailwind dark variant follows `data-theme`, matching the existing
provider rather than introducing a second class-based theme. `styles/tokens.css`
retains spacing, typography, content width, and the semantic z-index scale
(`--z-base`, `--z-sticky`, `--z-floating`, `--z-sidebar`, `--z-overlay`,
`--z-popover`, `--z-toast`, `--z-skip`). `styles/themes.css` supplies the map
illustration palette (including theme-aware road and tertiary/quaternary preview
track tokens) and stable recorded-path overlay tokens. Components use semantic
colors, including `foreground` for body text and `primary` for actions. Global
styles include visible keyboard focus (overridden to `--brand-orange` on the
dark navy homepage header so light-mode focus remains visible), `scroll-behavior:
smooth` paired with `data-scroll-behavior="smooth"` on `<html>` (reset to `auto`
under `prefers-reduced-motion`), GPU-only `transform`/`opacity` and color
transitions with active press feedback, and globally scoped `altcha-widget`
token bindings. `components.json` configures the Base UI Vega preset and
Phosphor icons; generated icon imports must still follow the per-icon import
convention.

`next-themes` applies `data-theme` to the document and stores the preference under
`track-atlas-theme` in local storage; the default follows the system. The theme
control is a keyboard-accessible sun/moon switch: checked means dark, and clicking
saves the opposite of the resolved theme as an explicit light/dark preference.
It follows live system changes until an explicit preference is saved; there is no
system option in the control. It stays disabled until hydration, with CSS positioning
the active indicator from `data-theme` even before hydration. The pnpm
patch in `patches/next-themes@0.4.6.patch` retains the startup script for SSR and
hydration but prevents remounting it on client navigation. Preserve and recheck
this behavior when upgrading the dependency.

Icons use individual Phosphor imports appropriate to Server or Client Components.
Shared interactive surfaces reuse `components/ui/` primitives — including
`Drawer`, `Popover`, `Pagination`, `Alert`, `Dialog`, and `Skeleton` — across
explorer filters, bookmark pickers, lists, following, track details, uploads,
settings, and administration (keeping native `<select>` in administration per
`docs/architecture/administration.md`). Active navigation links mark the current
route with `aria-current="page"` inside `<Suspense>` boundaries so Cache
Components prerendering remains intact, while keeping resting transparent button
surfaces on the homepage and signup header. Route and section Suspense fallbacks
render layout-matching `Skeleton` placeholders with `role="status"` and
`sr-only` loading labels; deferred Track details sections (`AnalyticsCharts` and
`TrackWeather`) sit inside stable `min-w-0` block wrappers (rather than
`display: contents`, which drops `space-y-*` margins) so Base UI overlay
isolation markers do not mutate streaming roots before hydration. Numeric
telemetry, counts, dates, coordinates, and admin tables use `tabular-nums`;
headings use `tracking-tight` and `text-wrap: balance`, and long-form prose caps
measure around `65ch` with `text-wrap: pretty`. Localized unknown paths under
`/[locale]/[...rest]` render the branded `app/[locale]/not-found.tsx` view,
matching the entity-level `not-found.tsx` pages for Tracks, Lists, and user
collections. Unsupported root locale prefixes are tagged by `proxy.ts` and
rewritten internally via `next.config.ts` `beforeFiles` to `/_not-found` in
production (or `/` in development) so they render `app/global-not-found.tsx`
(enabled via `experimental.globalNotFound`, preserving `app/[locale]/layout.tsx`
as the root layout for `next/root-params`) with HTTP 404, no redirect, Track
Atlas branding, theme support, a primary `/en` link, and links to all six
supported languages.
All password fields use `components/password-input.tsx`: initially masked inputs
using shadcn `InputGroupInput` with a localized `InputGroupButton` inside an
inline-end `InputGroupAddon`, using Phosphor Eye/EyeClosed icons. The input group
owns the shared border, focus ring, and invalid styling; the visibility button
does not overlap the editable input.
Visibility is local to each field; toggling preserves the value, form attributes,
and validation associations without submitting the form. Disabled inputs (including
settings fieldsets) also disable their toggle. Reset forms clear passwords by name
so revealed fields are cleared too.
Bounded text and tag fields use the shared `InputCounter` component
(`components/input-counter.tsx`) backed by pure status/transition helpers in
`lib/input-counter.ts` and the `InputCounter` message namespace across all six
catalogs. Visible counts render with `tabular-nums` in phrasing-only `<span>`
markup (so inline editors inside `<h1>` remain valid HTML) and associate with
their controls via `aria-describedby`. A separate visually hidden
`aria-live="polite"` `<span>` without `role="status"` stays silent on mount and
announces only threshold transitions (`approaching` at 80%, `limit`, and
`exceeded`), clearing silently when returning to `normal` or stepping back from
`limit` to `approaching`.
The signup form uses React `useActionState`, pending-submit feedback, field
errors, and a focused form-level alert after errors. ALTCHA loads after hydration,
uses a native checkbox and local translations for every supported language, inherits theme colors,
and resets after an unsuccessful submission. JavaScript is required for signup
verification. `types/altcha.d.ts` covers upstream language-pack JS/declaration
filename mismatch.

The header login trigger is disabled until hydration. Login and settings
confirmations compose shadcn `Dialog` and `DialogContent` directly from
`components/ui/dialog.tsx`, without an additional modal adapter. Base UI supplies
the portal, overlay, background isolation, scroll lock, focus trapping and
restoration. Callers select initial email/Cancel focus and final trigger focus,
and cancel all dismissal paths while pending. `DialogContent` provides shared
sizing, scroll bounds, and a localized Phosphor close button, disabled through
`closeButtonProps` during pending actions. Closing discards the form/password/proof. Pending login also
disables signup navigation. Unique input IDs and scoped widget lookups allow the
modal to coexist with signup. Confirmation dialogs restore their connected
trigger without scrolling. Destructive controls use Vega's `destructive` token.
Background signup status uses the implicit live-region semantics of `role=status`
without redundant `aria-live`: this avoids the dialog hide-others behavior
mutating individual streamed form descendants before they hydrate.

### Homepage and upload entry

The homepage is a localized marketing page with a dark brand hero, an
illustrative interactive Viewport/Arrow/Line search demo, grouped links for all
supported activity types, GPX ownership benefits, and free-use/MIT open-source
messaging. The final call-to-action section displays the full detailed logo from
`logos/vector-simple.svg`, served as a cleaned SVG asset to the left of the text, on a light circular
background for contrast. The logo and centered text form a centered desktop group;
the logo is hidden on mobile. Its map preview uses sample tracks and makes no network map requests;
real basemaps and explorer overlays retain their existing behavior. A locally
hosted, project-owner photograph of the Pyrenees uses a native `<picture>` with
AVIF/WebP sources and a JPEG fallback, each in 960px and 1920px widths. The
below-fold image loads lazily; the original is not used by the homepage. Ownership
and derivative encoding details are recorded in `public/images/ATTRIBUTION.md`.
The header uses shadcn’s Base UI Navigation Menu for the explorer link, with a
decorative Phosphor compass icon alongside its localized label.
Account controls remain alongside the menu.
Site icons derive from the simplified artwork in `app/favicon2.svg`. Next.js
file-based metadata serves its unchanged copy at `app/icon.svg`, a transparent
16/32/48px `app/favicon.ico`, and an opaque white 180px `app/apple-icon.png`
across all six locales.
The hero strip links to the GPX, map search, activities, and open-source sections
on the landing page. The homepage keeps its navy header background and light text
while using the same shared header spacing and responsive layout as other pages.
Scoped CSS selects the homepage colors, keeping the header shell static.
The footer also keeps a stable server-rendered shell; scoped CSS selects its
homepage composition and hides it on pages marked as explorers. Other pages retain their
application navigation. A stable `display: contents` shell around page content
keeps Base UI overlay markers off page elements that are still hydrating; header
and footer composition selectors look through this shell. CSS Modules use
Next's native handling, excluded from the global Tailwind loader rule.

Homepage Explore links open the public explorer; Upload links open
`/tracks/upload?login=1`, where guests see the existing login dialog with a
signup option. Login refreshes upload eligibility on that page. Signup accepts
only the exact `intent=upload` marker and redirects to upload after registration;
all other values retain the normal home destination. Locale switching preserves
signup/upload query parameters. A one-day, HttpOnly, SameSite=Lax cookie records
this fixed upload intent after successful login/signup so a matching signed-in
user's confirmation result can offer Continue to upload. It contains no token
or user identity and never authorizes upload or a redirect to user-supplied URLs.
Unconfirmed accounts see the confirmation notice, rate-limited resend control,
and a confirmation recheck button backed by a session-authorized Server Action.
An unconfirmed result shows a localized toast; confirmation refreshes the upload
form, including after confirmation in another tab. Existing server-side confirmation, CAPTCHA,
session, and upload authorization requirements remain enforced.

The approved design and verification scope live in `docs/homepage-redesign.md`.

## Search discovery and link previews

Indexing is disabled unless `SEO_INDEXING_ENABLED=true`. The localized layout
excludes pages by default; only homepages and anonymously eligible public Track
details opt in. Query-bearing versions use noindex and a query-free canonical.
The proxy emits noindex for excluded requests and leaves eligible responses
without an affirmative indexing header, so page metadata can exclude later
content failures. Existing private/no-store and no-referrer protections remain.
Utility pages remain excluded;
robots.txt permits their crawling in enabled deployments so noindex can be read.

In production, metadata streaming is disabled with `htmlLimitedBots: /.*/` so canonical links,
language alternatives, social metadata and request-specific robots directives
arrive in the initial HTML head for every user agent, including unrecognized
crawlers and browsers without JavaScript. Homepage metadata remains request-time
because query-bearing URLs must be noindex. This setting applies application-wide:
responses wait for metadata resolution, trading earlier streamed UI for reliable
head metadata. Cache Components and Partial Prefetching remain enabled.

Development uses Next.js's default metadata streaming. In Next.js 16.4.6,
disabling streaming for every user agent causes development static-shell
validation to report an invariant on Track details with dynamic metadata, even
though the page renders. Keeping the development default avoids this framework
error while preserving production head metadata. Verify initial-head metadata
against a production build; development browser tests reject static-shell
invariants alongside other blocking-route diagnostics.

`tracks/public.ts` is a session-free, minimal public projection shared by Track
metadata, header decisions and sitemap eligibility. Its query requires public
visibility, an active owner, and a ready GPX owned by that owner. No owner or
administrator session can broaden this authority. Track metadata is resolved at
request time; React memoization lasts only for that request. Database errors fail
closed. Metadata and page content share a request-scoped detail/session/vote read;
if it fails, metadata is generic and noindex and the unavailable page has no public
Open Graph or JSON-LD. Public authority remains anonymous even for authenticated
requests. Ordinary detail/content and image authorization remain independent.

Next.js 16.4.6 retains the Track Suspense streaming behavior that requires a
workaround for HTML-limited bots when metadata blocks. The workaround has two
parts: `patches/next@16.4.6.patch`
makes that bot rendering path wait for completed HTML, and the root `postinstall`
script `scripts/patch-next-crawler.mjs` prevents large completed boundaries from
being split into hidden chunks that still need JavaScript. It sets an unlimited
progressive chunk size only when the renderer waits for all content. With blocking
metadata configured for every user agent, ordinary document requests also use this
completed-HTML path. Cache Components and Partial Prefetching remain enabled.

The pnpm patch covers CJS/ESM page-entry templates. The install script updates the
pinned package's compiled Node renderer variants and source helpers; it validates
every target before writing, accepts already-patched content, and rejects an
unknown version or unexpected contents. Keep install scripts enabled. Rebuild and
rerun the production no-JavaScript crawler checks when upgrading Next.js; remove
the workaround only after the upstream renderer passes, including large pages.

Homepages and eligible Tracks have absolute canonical URLs and reciprocal links
for every supported locale, plus Open Graph locale/alternate-locale and Twitter
summary-large-image metadata.
URLs use validated `APP_ORIGIN`, never request headers or email credentials.
Track titles preserve user-written names; descriptions collapse whitespace and
truncate at 200 Unicode code points with an ellipsis. Visible descriptions remain
unchanged. JSON-LD describes a WebSite or WebPage and actual displayed text,
without invented ratings, geography or route claims. JSON serialization escapes
`<` to prevent user text terminating the script element.

The preview is the current first ready gallery photo's large JPEG display URL;
no original or overlaid photo is used. The existing endpoint reauthorizes each
read and retains private/no-store. Photo-less Tracks and homepages share the
branded 1200×630 JPEG composed from the attributed homepage photograph using
`scripts/generate-seo-preview.mjs`. Visibility changes, deletion and owner
deactivation stop subsequent public retrieval; external caches cannot be recalled.

Robots and sitemap use request-time execution. Disabled deployments advertise no
sitemap and return an empty URL set, while allowing preview/framework resources.
Enabled sitemaps list only query-free localized homepages and eligible Tracks
with language alternatives. Authority failures return an error rather than a
partially authoritative sitemap. Search engine inclusion and social presentation
remain decisions of those external services; structured data promises no rich
result eligibility.

## Supported languages

The shared browser-safe `i18n/locales.ts` registry defines English (`en`), Spanish
(`es`), French (`fr`), European Portuguese (`pt`), German (`de`), and Italian (`it`).
Regional browser preferences for supported languages normalize to the language-only
route before negotiation, retaining quality weights, cookie precedence and explicit
route precedence. For example, `pt-PT,en;q=0.5` selects `/pt`.
Routes always include the locale prefix, English is the default, and the language
selector displays each language's native name. All six message catalogs cover
UI, metadata, account email, and immutable legal document translations. Discussion
email preferences and templates accept all six locales. Bundled ALTCHA language
packs load after hydration. Birthday inputs retain date-only strings, with
month/day/year in English and day/month/year in the other five languages.
Public metadata and sitemap entries link every supported language. Map labels
prefer `name:<locale>` and retain the existing generic-name fallback.

Adding a language requires updating the registry, catalogs, language names, bundled
CAPTCHA translations, email templates, and Open Graph regional identifiers.
Persisted legal-acceptance and discussion-email locale constraints require a new
migration. The first-release baseline permits all six current languages.
