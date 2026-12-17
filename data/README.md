# Data dictionary

[Overview](../README.md) · [JSON Schema](schema.json) · [Inventory](snapshots.json) · [Integrity](../docs/integrity.md)

Each dated JSON file is a portable Oriol schema 2 export. The [current snapshot](2026-06-05.json) contains one object. Extra fields are preserved. The schema specifies the required public subset.

| Field | Meaning |
|---|---|
| `metadata.snapshot_date` | Capture date in UTC. The date in the filename uses ISO order. |
| `metadata.archive_url`, `archive_csv_url` | Upstream endpoints recorded at collection time. They may return newer material. |
| `archive_page_links` | Catalogue links, including fragments used by the source site. |
| `catalog_pages` | Page number, URL, record count and text captured from each results page. |
| `documents` | One item per catalogue entry. The array can contain multiple references to one file. |

## Inside documents

| Field | Use |
|---|---|
| `id` | Source-derived identifier. Match within a capture and compare across captures. A renamed identifier may appear as removal plus addition. |
| `title`, `agency`, `catalog_page_number` | Title, publishing agency and original position by page. |
| `description`, `raw_record` | Prefer a populated description, then the original “Description Blurb”. Raw rows preserve original labels, capitalization and blank cells. |
| `incident_date`, `incident_location` | Verbatim strings. May be a year, range, approximate period, region, blank or N/A. Preserve uncertainty. |
| `release_date` | US month/day/year string for publication. Two dates occur in this snapshot, May 8 and May 22, 2026. |
| `document_kind`, `document_type` | Normalized category and source code. Audio files may use MP4 containers. |
| `detail_url`, `download_url` | Catalogue entry and resolved external media. Access and content can change. |
| `media_page_url`, `dvids_video_id` | Optional media context and upstream video identifier. |
| `download_path` | Relative path to the collected file. Use the basename here for mirror lookups. Seven source filenames in `download_file_name` differ from the saved names. |
| `download_bytes`, `downloaded_at` | Size and acquisition time when recorded. A second reference can omit both fields and include `download_duplicate_of_url`. |
| `downloaded`, `download_status` | Collector status at capture time. Check the dated mirror inventory for current published coverage. |

## Search and related records

The site builder and the CSV exporter use [the same derived metadata](../scripts/catalogue.py). These fields stay outside the original JSON and flat export columns.

- The June capture has 137 VIRINs in the original `Image VIRIN` column. Search prefers a populated `virin` value, then reads this source column. DVIDS searches use `dvids_video_id`. Terms are case-insensitive. A quoted phrase must match within one field after whitespace normalization.
- Locations use the original incident labels. **Unknown** groups empty and `N/A` locations. Incident ranges overlap inclusively. A year or decade covers its full period. A qualifier such as “Late 2025” is searchable at year precision. Two-digit years use the century ending in the capture year. Original dates are preserved in the results.
- **Linked document** resolves an explicit `related_document_url` to one download. **Source pairing** resolves an unambiguous title, ID or source code from `PDF Pairing` or `Video Pairing`. **Same file** marks two rows sharing a download path. Connections are bidirectional within a single capture. The June snapshot has 12 direct document links, 70 other pairings and one shared-file pair.
- Unresolved and ambiguous references are skipped. Matching a place, date or DVIDS ID alone does not create a link. A relationship describes the source material and does not establish that two events are the same.

## Counting units

The 222 unique IDs point to 221 unique paths. Both PR057 records refer to one file. Use record counts for catalogue coverage and distinct paths for storage. An individual incident may have several records. Missing descriptions, unknown dates and redactions do not imply a negative finding.

The [mirror inventory](mirror/2026-06-05.json) maps saved filenames to public Drive URLs, byte counts and provider SHA-256 values. An absent entry means availability was unverified at the check date.

The [verified Drive checksum list](mirror/2026-06-05.sha256) is relative to the downloaded capture folder (not the Git checkout) and covers 223 files: the 221 attachments, the portable snapshot and the complete mirror JSON. See [verification instructions](../docs/integrity.md).

## Featured images

[featured.json](featured.json) lists seven slideshow images in `slides` and seven additional images in `record_previews`. Together they provide offline previews for all 14 June image records. Each preview links to a record ID and snapshot, and has separate dimensions and SHA-256. The source hash must match the dated mirror. Regenerate `web/data.js` with `python3 scripts/build_site.py`. The builder rejects unknown records, duplicate previews, inconsistent hashes and invalid paths.
