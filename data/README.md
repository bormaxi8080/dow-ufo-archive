# Data dictionary

[Overview](../README.md) · [JSON Schema](schema.json) · [Inventory](snapshots.json) · [Integrity](../docs/integrity.md)

Each dated JSON file is a portable schema 2 snapshot. The [current snapshot](2026-12-17.json) contains one object. Extra fields are preserved. The schema specifies the required public subset.

| Field | Meaning |
|---|---|
| `metadata.snapshot_date` | Capture date in UTC. The date in the filename uses ISO order. |
| `metadata.archive_url`, `archive_csv_url` | Upstream endpoints recorded at collection time. They may return newer material. |
| `metadata.capture_url`, `capture_copy`, `capture_sha256` | December CSV source, archived copy and SHA-256 of the original bytes. |
| `archive_page_links` | Catalogue links, including fragments used by the source site. |
| `catalog_pages` | June has 23 captured pages. December uses a single logical page for all CSV rows. |
| `documents` | One item per catalogue entry. The array can contain multiple references to one file. |

## Inside documents

| Field | Use |
|---|---|
| `id` | Source-derived identifier. Match within a capture and compare across captures. A renamed identifier may appear as removal plus addition. |
| `title`, `agency`, `catalog_page_number` | Title, publishing agency and original position by page. |
| `description`, `raw_record` | Prefer a populated description, then the original “Description Blurb”. Raw rows preserve original labels, capitalization and blank cells. |
| `incident_date`, `incident_location` | Verbatim strings. May be a year, range, approximate period, region, blank or N/A. Preserve uncertainty. |
| `release_date` | US month/day/year string for publication. The December snapshot has nine release dates. |
| `document_kind`, `document_type` | Normalized category and source code. Audio files may use MP4 containers. |
| `detail_url`, `download_url` | Catalogue entry and resolved external media. Access and content can change. |
| `media_page_url`, `dvids_video_id` | Optional media context and upstream video identifier. |
| `download_path` | Relative path to the collected file. Use the basename here for mirror lookups. In June, seven source filenames in `download_file_name` differ from the saved names. |
| `download_bytes`, `downloaded_at` | Size and acquisition time when recorded. A second reference can omit both fields and include `download_duplicate_of_url`. |
| `downloaded`, `download_status` | Collector status at capture time. Check the dated mirror inventory for current published coverage. |

## Search and related records

The site builder and the CSV exporter use [the same derived metadata](../scripts/catalogue.py). These fields stay outside the original JSON and flat export columns.

- The June capture has 137 VIRINs in the original `Image VIRIN` column. Search prefers a populated `virin` value, then reads this source column. DVIDS searches use `dvids_video_id`. Terms are case-insensitive. A quoted phrase must match within one field after whitespace normalization.
- Locations use the original incident labels. **Unknown** groups empty and `N/A` locations. Incident ranges overlap inclusively. A year or decade covers its full period. A qualifier such as “Late 2025” is searchable at year precision. Two-digit years use the century ending in the capture year. Original dates are preserved in the results.
- **Linked document** resolves an explicit `related_document_url` to one download. **Source pairing** resolves an unambiguous title, ID or source code from `PDF Pairing` or `Video Pairing`. **Same file** marks two rows sharing a download path. Connections are bidirectional within a single capture. The June snapshot has 12 direct document links, 70 other pairings and one shared-file pair.
- Unresolved and ambiguous references are skipped. Matching a place, date or DVIDS ID alone does not create a link. A relationship describes the source material and does not establish that two events are the same.

## Counting units

December has 602 record IDs and 601 paths. June has 222 IDs and 221 paths. Both PR057 records refer to one file. Use record counts for catalogue coverage and distinct paths for storage. An individual incident may have several records. Missing descriptions, unknown dates and redactions do not imply a negative finding.

The [mirror inventory](mirror/2026-12-17.json) maps saved filenames to public Drive URLs, byte counts and provider SHA-256 values. An absent entry means availability was unverified at the check date.

The [December checksum list](mirror/2026-12-17.sha256) covers 601 attachments and two metadata files. Merge the dated attachment folders as described in the [verification instructions](../docs/integrity.md#december-17-snapshot). The [June checksum list](mirror/2026-06-05.sha256) covers the original 223 files.

## Featured images

[featured.json](featured.json) lists seven slideshow images in `slides` and 23 additional images in `record_previews`. Together they provide offline previews for all 30 December images, including the original 14 from June. The gallery reuses previews only for the same record and source hash across editions. Each preview links to a record ID and snapshot, and has separate dimensions and SHA-256. The source hash must match the dated mirror. Regenerate `web/data.js` with `python3 scripts/build_site.py`. The builder rejects unknown records, duplicate previews, inconsistent hashes and invalid paths.
