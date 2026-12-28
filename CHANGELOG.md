# Changelog

[Archive](README.md) · [Releases](https://github.com/bormaxi8080/dow-ufo-archive/releases)

Dates use UTC. Each release has a matching Git tag. Major versions change the public formats or commands incompatibly, minor versions add capabilities and patches correct errors. The source schema and capture dates have separate identifiers.

## 1.13.1 — 2026-12-28

- Give theme styles and scripts versioned URLs on both entry pages so browsers with cached dark-only styles fetch the matching palette.
- Check the rendered background in both themes and verify that an older cached stylesheet cannot override the switch.

## 1.13.0 — 2026-12-28

- Add a light and dark theme switch to the archive and the Russian guide. Follow the system setting until a visitor chooses a theme, then remember that choice across pages and visits when browser storage is available.
- Adapt catalogue controls, record dialogs, charts, gallery and updates to both palettes.

## 1.12.1 — 2026-12-21

- Use the verified OSINTech support badge on both language entry pages and READMEs. Check its destination and new-tab behavior in CI.

## 1.12.0 — 2026-12-19

- Offer a Russian archive guide and snapshot search with direct original record links.

## 1.11.0 — 2026-12-19

- Align archive controls and reading surfaces with OSINTech while preserving all evidence.

## 1.10.0 — 2026-12-17

- Add an offline rights register for all 824 dated records and all published media. Display record-specific flags for photograph restrictions, external credits, local authorities and possible copyright references.
- Reconcile 602 distinct Drive attachments against both inventories. Record the verification scope and add automated provenance, notice and map checks.

## 1.9.1 — 2026-12-17

- Replace the third-party screenshot and map frame with original illustrations. Plot regional labels from the December snapshot using Natural Earth outlines.
- Use the Library of Congress rendition of Coast Guard photograph 5554 and cite its publication advisory.

## 1.9.0 — 2026-12-17

- Added an offline backup and recovery command for the committed project, dated inventories, original catalogue CSV, OCR bundle and attachments from both snapshots.
- Store identical files once by SHA-256. Preserve separate versions of changed documents and reconstruct each dated folder with its original filenames.
- Added checksum verification during backup and restore, a release manifest with a separate receipt, and recovery tests for corrupt data, incomplete inputs and existing destinations.
- Scheduled weekly repository validation, including CSV regeneration checks, OCR coverage and the cross-snapshot inventory. Offline disks are checked locally.

## 1.8.0 — 2026-12-17

- Added My research with snapshot-specific bookmarks, named collections, autosaved notes and a history of the last 100 distinct records. History can be paused or cleared.
- Added local JSON backup and restore with validation and confirmation before replacement. A visible warning reports unavailable storage and concurrent changes.
- Added BibTeX and RIS downloads for individual records and research lists. Citation links retain the exact snapshot and exclude private annotations.
- Added browser and regression checks for persistence, restore, collection membership, history and citation keys across both snapshots. The original files, OCR index and archive inventories remain unchanged.

## 1.7.0 — 2026-12-17

- Added page-level PDF search for the December and June snapshots. The 416 December PDFs and the earlier version of D042 have separate entries by file hash.
- Processed 14,744 pages in the December snapshot. OCR supplied 3,308 pages. No text was detected on 66 pages, including four entire image documents.
- Added a document reader with highlighted passages, match and page navigation, source page links and TXT downloads. Catalogue searches keep their previous behaviour.
- Added a lazy offline index, incremental PDFKit and Tesseract extraction, page quality flags, a coverage report and a downloadable text bundle.
- Added tests for text search, PDF editions, cache reuse, integrity and offline browsing. Original snapshots and attachments remain unchanged.

## 1.6.0 — 2026-12-17

- Added the December 17 catalogue with 602 records from nine releases through December 11. The June 5 edition remains available at its original URLs. The comparison shows 380 additions, 51 modified records and no removals.
- Documented the independent PURSUE UFO Tracker CSV copy, source digest and DVIDS media checks. The official catalogue returned HTTP 403 during collection.
- Indexed 601 distinct attachments across two Google Drive folders. The new folder adds 381 files, including a replacement for D042. The inventory reuses 220 verified June links.
- Added 295 PDF first pages, 59 video posters and 16 image previews. Existing image previews can be reused across captures when the record ID and source digest match.
- Updated the offline catalogue, CSV export, Atom feed and snapshot comparison. Added checks for the archived CSV, both Drive folders and a second independent CSV fallback for monitoring.
- Bundled the [December 17 availability check](https://github.com/bormaxi8080/dow-ufo-archive/actions/runs/50018825280). All 601 Drive viewers and 155 original MP4 links responded. The 446 original PDF and image requests were restricted.

## 1.5.0 — 2026-12-17

- Added Updates with release filters, NEW and UPDATED catalogue labels, snapshot history, availability counts and links to monitoring reports. The initial snapshot marks 64 records from May 22 as new.
- Added comparisons between reviewed snapshots, with added, modified and removed records, links to earlier editions, changed fields and CSV and JSON exports. The comparison command now accepts `--format csv`.
- Added an Atom feed for reviewed records with persistent IDs and snapshot-specific links.
- Scheduled checks of the official CSV, original files and public Drive viewers twice a week. An independent CSV copy provides separately labeled leads when the publisher is unavailable. Checks publish only aggregate results to a dedicated status branch.
- Added regression tests for monitoring, feed generation, historical links, exports and mobile layouts. The June 5 snapshot and mirror inventory remain unchanged.

## 1.4.0 — 2026-12-17

- Added Explore with a regional map, an incident timeline and statistics for the current search. Shared links preserve the view, filters, sort order and page.
- Added an offline map with zoom, keyboard navigation and grouped markers. The June 5 snapshot has 112 records across 36 mapped location labels. The location list also covers space, broad areas and missing locations.
- Added incident date sorting, a jump to year control and decade filters. The timeline spans 1945–2026 and keeps 65 undated records accessible.
- Added interactive breakdowns by agency, format and release date, plus counts of dated and linked records, distinct files and their combined size.
- Added browser and data checks for the new views. The snapshot, mirror inventory, CSV and JSON formats are unchanged.

## 1.3.0 — 2026-12-17

- Added a media gallery for all 222 records. Switching between the catalogue and gallery keeps the search, filters, sort order and page. Shared links restore the selected view.
- Added built-in video and audio players, on-demand PDF previews through Google Drive and full-screen photo viewing. The original and mirror links remain available.
- Added previous and next controls and arrow-key navigation across pages of matching records. Changing or closing a record stops playback.
- Included 77 DVIDS stills for 78 video records and first-page thumbnails for all 122 PDFs alongside the 14 existing photo previews. These previews work offline. Full playback and Drive previews require a connection.
- Added preview checksum checks and browser tests for media controls, navigation and cleanup. The June 5 snapshot, CSV and mirror inventory are unchanged.

## 1.2.0 — 2026-12-17

- Added two-way links between related records, with the source of each connection. The June 5 capture contains 83 links across 59 records, including reports, photographs and videos.
- Added quoted phrases and field-specific search for titles, summaries, record IDs, VIRINs and DVIDS IDs in the catalogue and Python exporter.
- Added location, related-record and inclusive incident or release date filters. Approximate incident periods match when they overlap the selected dates.
- Added shareable links that preserve the snapshot, query, filters, sort order and page. Closing a related record returns to the original selection.
- Updated the README preview and examples. Original snapshot files, mirror inventory and CSV columns are unchanged.

## 1.1.1 — 2026-12-17

- Aligned multi-word searches in the catalogue and Python CSV exporter. Both match all terms across fields in any order, ignoring case.
- Fixed validation of calendar dates, page numbers, catalogue links and file sizes. CI now checks every published checksum list and its mirror coverage.
- Flagged likely record ID changes in snapshot comparisons when a unique attachment matches. The report keeps the original added and removed IDs for review.
- Extended offline previews to all 14 image records in the June 5 snapshot. The seven-slide gallery is unchanged. Failed original image requests now offer a direct link to the Drive copy when available.
- Added [PURSUE Archive](https://war-gov-ufo-release-1.vercel.app/), [UFO Evidence](http://ufoevidence.org/) and [UAP Trace](https://uaptrace.org/) to Related projects in the README, catalogue and research guide. Replaced generated artwork and the schematic map with [credited photographs and site captures](img/CREDITS.md#related-project-previews).

## 1.1.0 — 2026-12-16

- Added OSINTech’s Buy Me a Coffee link to GitHub funding, the README, the catalogue header and footer, and the About dialog. The button artwork loads locally.
- Updated the catalogue screenshot to show the featured gallery and support button.
- Added a seven-image local archive slideshow with pause/play, keyboard navigation, touch gestures, reduced-motion support, and permanent snapshot-specific links to every catalogue record. Added validated preview provenance and browser regression checks.

- Added the original archive release of Apollo 12 image NASA-UAP-VM005 to the README and catalogue homepage, with source attribution and a link to the full image.

- Reconciled the 5 June capture with a complete paginated Drive folder inventory on 16 December: 221 of 221 unique files, 8,326,445,344 bytes; 116 previously unindexed attachments were already on Drive.
- Published a matching mirror JSON and a 223-entry SHA256SUMS file in the Drive capture folder; rebuilt the offline web index and updated coverage messaging.
- Added a strict complete-folder reconciliation tool, tests for pagination and identity/hash/size discrepancies, and a completeness check in CI. No source snapshot bytes or existing Drive attachment IDs were changed.

## 1.0.0 — 2026-12-15

- Declared the documented schema 2 subset, CSV columns and command-line interface stable.
- Added citation metadata, attribution guidance and a publication checklist.
- Added automated checks for manifests, web assets, exports, release metadata and local links, plus optional WebKit interface tests.
- Expanded the public Drive inventory to 105 of 221 expected files at 19:14 UTC on December 15. The index was partial at this check. The June 5 snapshot still contains 222 records.

## 0.5.0 — 2026-12-15

- Built an offline English catalogue with a format chart, incident timeline, source summaries and an 18-link research guide.
- Added full-text search, multi-select filters, sorting, image previews and CSV or JSON exports across all results.
- Linked verified Drive entries and kept original URLs available for the rest.

## 0.4.0 — 2026-12-15

- Added JSON reports of changed fields, catalogue IDs, download links and file paths.
- Separated changes in mirror coverage from verified differences in SHA-256 hashes.
- Included self-comparison and simulated change tests.

## 0.3.0 — 2026-12-15

- Published a UTF-8 CSV with the original summaries and a searchable Python export.
- Added an executed offline notebook covering integrity, agency totals, shared media, date coverage and keyword matches.

## 0.2.0 — 2026-12-15

- Added a field guide, a JSON Schema and a reproducible inventory for every capture.
- Indexed Drive URLs and provider checksums for 85 public attachments.
- Added offline checks for catalogue counts, file identity and downloaded bytes.

## 0.1.0 — 2026-12-15

- Published the portable June 5 catalogue and linked the partial Drive mirror.
- Added an English research guide, related projects and credited images.
- Documented the release policy and preserved the original capture date.

## Project history before versioning

- 2026-11-19 · Published the Oriol collection walkthrough.
- 2026-05-15 · Created the repository.
