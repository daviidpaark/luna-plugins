# Changelog

All notable changes to `luna-plugins` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.16] - 2026-12-29

### Fixed
- **Release List:** A newly followed artist who shares a release with someone already followed gets all of their releases, not only the newest 20. The same goes for an artist whose first read failed partway or was cut short. The first sync after updating reads every artist in full once, to fill in what earlier syncs missed.

## [0.1.15] - 2026-12-21

### Changed
- **Library Badges:** Bundled `library-badges` 0.2.9, which hides the page counter while a page is fullscreen.

## [0.1.14] - 2026-12-17

### Added
- **Random Library, Release List:** In Year range, a decade works as a start or end like a year does, as on RateYourMusic: click 1980s then 2010s for 1980–2019, or 1984 then 1990s for 1984–1999. Decades light up with their years.

## [0.1.13] - 2026-12-16

### Added
- **Random Library, Release List:** Hide an artist with the eye button on a Discover cover. Hidden artists are left out of Discover and Release List, a Hidden button on each shows them again, and Settings > Hidden in either plugin lists them with + Restore. The list is shared with Spotify through Streaming Library (0.2.9 or later); another service's artist is hidden here when the name and at least one release match.

## [0.1.12] - 2026-12-16

### Added
- **Random Library, Release List:** A release date picker modelled on RateYourMusic's: pick All time, Recent (last 7 to 90 days, this month, last month, this year, last year), a year or decade, a year range, or custom dates, with years and decades chosen on a decade-by-year grid. In Random Library it narrows Albums and Discover, so Shuffle and Random pick only from that period.

## [0.1.11] - 2026-12-15

### Fixed
- **Random Library, Release List:** Opening the pages failed with "TIDAL's router isn't ready yet" after TIDAL's React Router update dropped the `branches` property Luna looks for; the plugins now find the router themselves.

## [0.1.10] - 2026-12-13

### Changed
- **Library Badges:** Bundled `library-badges` 0.2.8 with the Deezer library badge.

## [0.1.9] - 2026-12-09

### Changed
- **Library Badges:** Bundled updated `library-badges` 0.2.7 with combined self-hosted library icons (Navidrome/Plex/Jellyfin) and compact per-icon artist page counts.

## [0.1.8] - 2026-12-09

### Changed
- **Library Badges:** Bundled `library-badges` 0.2.7 with Apple Music library badge and `music.apple.com` support.

## [0.1.7] - 2026-12-06

### Fixed
- **Streaming Library:** Deduplicate TIDAL releases (matching `dropDuplicates` and sending `explicit`) before pushing to Streaming Library, avoiding duplicate cards in Releases, Discover, and Coming Soon.

## [0.1.6] - 2026-12-06

### Fixed
- **Streaming Library:** Pushes now declare `provider: "tidal"` and skip empty pushes before anything is loaded, preventing accidental overwrites of a Spotify container.

## [0.1.5] - 2026-12-05

### Changed
- **Random Library & Release List:** Anchored the Editions popover below its chip instead of overlapping the neighboring card, added pulsing loading placeholders (respecting `prefers-reduced-motion`), and styled the search input with a Lucide search icon and clear button.
- **Library Badges:** Bundled `library-badges` 0.2.6 UI refinements.

## [0.1.4] - 2026-12-05

### Fixed
- **Random Library & Release List:** Fixed Discover freezing and scroll chugging on large catalogs by separating edition grouping and artist-balanced shuffling from saved-library flagging, skipping full IndexedDB catalog reads on tab switches via lightweight catalog metadata, preloading smaller chunks (30 cards) ahead of TIDAL's scroll container with a reused observer and without triggering layout measurements on vertical growth, caching formatted card dates, throttling Release List sync checkpoints and UI updates, skipping Streaming Library snapshot serialization when unconfigured or unchanged, and deferring off-screen card layout.
- **Library Badges:** Bundled `library-badges` 0.2.5 performance improvements.

## [0.1.3] - 2026-12-05

### Fixed
- **Release List:** Releases with missing or invalid dates now group under "Unknown date" at the bottom instead of crashing the All time view.
- **Streaming Library:** Automatic Release List pushes now skip unchanged catalogs instead of re-uploading on every sync.

## [0.1.2] - 2026-12-05

### Added
- **Release List:** An All time range, which shows every release the Catalog depth setting loaded.

## [0.1.1] - 2026-12-05

### Added
- **Random Library:** A Discover tab of releases by the artists you follow that aren't in your collection, from Release List's releases. It shuffles so every artist gets an equal turn, filters by type (albums and EPs at first), can show what you've saved, and picks a random release.
- **Streaming Library:** Random Library and Release List can send what they load to a [Streaming Library](https://github.com/daviidpaark/streaming-library) container for Tidal, which serves them as a website for your phone. Set its sync address in either plugin's settings; Random Library sends saved albums and followed artists after each refresh, and Release List its feed after each sync, with albums that aren't out yet as Coming Soon.
- **Release List:** A Catalog depth setting (90 days, 180 days, 1 year, All time). All time loads every followed artist's whole discography, so Discover and Streaming Library get everything; the feed still shows up to 180 days.

## [0.1.0] - 2026-11-30

### Added
- **Random Library:** Saved albums and followed artists in a shuffled, searchable grid, with each artist's discography grouped by edition.
- **Release List:** New and upcoming releases from followed artists, day by day. Releases TIDAL dates in the future are listed as out once all of their tracks can be played.
- **Library Badges:** [library-badges](https://github.com/daviidpaark/library-badges) inside TIDAL's desktop app.
