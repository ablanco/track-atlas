# Changelog

Notable changes to Track Atlas are recorded here. Versions follow Semantic
Versioning.

## 1.2.0 — 2026-11-30

### Added

- Follow uploaders from Track details, manage a private Following page, and see
  follower counts on collections.
- Receive daily email summaries of new public Tracks from followed uploaders,
  with independent digest preferences and secure unsubscribe confirmation.
- View a six-day weather forecast at a Track's start point, with local-day
  summaries and detailed forecast popovers powered by MET Norway.
- Show or hide individual Tracks on explorer maps while preserving the current
  selection, map view, and search criteria.

### Changed

- Display category-specific waypoint icons with support for more GPX symbols.
- Use consistent pointer cursors for interactive controls across all languages
  and themes.
- Add database-backed digest delivery, bounded retry and quota handling, a
  scheduled delivery command, and example systemd service and timer units.
- Update the privacy notice for following, digests, and weather; existing
  accounts must accept the new revision.

### Fixed

- Let Track descriptions use the full available content width.

## 1.1.2 — 2026-11-17

### Changed

- Upgrade Next.js from 16.4.2 to 16.4.6 for security fixes.
- Reserve version number updates for the release process.

### Fixed

- Keep canonical and other page metadata in the initial production HTML head,
  including localized homepages and crawler responses.
- Show Track upload progress once instead of duplicating the progress indicator.
- Use numbered pagination for speed chart sections, with bounded page links,
  localized accessible controls, and preserved scroll position.
- Avoid a Next.js development static-shell invariant by retaining default
  metadata streaming in development.

## 1.1.1 — 2026-11-10

### Changed

- Share basemap loading, switching, and failure handling across explorer and Track
  detail maps, with consistent retry behavior and cleanup after navigation.
- Centralize photo draft management for uploads and Track edits, preserving photo
  order, captions, and retry state while releasing unused browser resources.
- Centralize Track upload attempts so uncertain retries retain the original file,
  metadata, photos, and request identity until the server confirms the outcome.
- Add a project release skill covering preparation, publication, and deployment.

### Fixed

- Allow website-restricted Mapbox Satellite tokens by sending only the site origin
  as the referrer for Mapbox metadata and tile requests.
- Show basemap loading failures in an error toast instead of overlapping map tools.

## 1.1.0 — 2026-11-09

### Added

- Automated AlmaLinux 10 release builds and packaging for VPS deployment.
- Automatic VPS deployment after publishing stable release packages, with pinned
  SSH host verification, serialized activation, and application rollback on failed
  health checks. Existing release assets can also be deployed manually.
- Database and user management command documentation.

### Changed

- Identify Tracks on explorer and detail maps using colors and start/end icons.

### Fixed

- Use `no-reply@trackatlas.net` in current legal documents and the example email
  sender configuration, preserving historical legal revisions.
- Avoid external HTTPS rewrites for encoded administration detail URLs behind a
  reverse proxy.

## 1.0.0 — 2026-11-06

Initial release.

### Added

- Account signup and login, persistent sessions, email confirmation, password
  recovery, profile settings, and private avatars, with ALTCHA protection.
- GPX 1.0/1.1 uploads with private or public visibility, recorded segment
  boundaries, and atomic multi-track imports with independent downloads.
- Interactive Track maps with selectable basemaps, retained waypoints,
  distance and elevation statistics, and elevation and speed charts.
- Public Track search and owner collections with activity, difficulty, distance,
  elevation, viewport, and geographic corridor filters.
- Private lists for organizing accessible Tracks.
- Track photo galleries, metadata editing, visibility controls, and deletion.
- Track votes, popularity ranking, comments, owner replies, and configurable
  discussion email notifications.
- Public Track sharing and temporary, authorized GPX Studio handoff.
- English, Spanish, French, Portuguese, German, and Italian interfaces, with
  responsive layouts and light, dark, and system themes.
- Versioned legal documents, adult signup, recorded legal acceptance, and
  renewal when required documents change.
- Administrative model browsing and controlled mutations, plus a staff-operated
  permanent account erasure workflow.
- Private local or Backblaze B2 file storage, Brevo transactional email,
  upload cleanup tooling, and an initial PostgreSQL/PostGIS schema migration.
- Opt-in search indexing, localized metadata, social previews, structured data,
  and sitemap discovery.
- Bounded online database pruning for expired sessions, unusable account links,
  CAPTCHA replay records, and obsolete email-limit buckets.
