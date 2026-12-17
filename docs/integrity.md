# Collection and integrity

[Overview](../README.md) · [Field guide](../data/README.md) · [Manifest](../data/snapshots.json)

## December 17 snapshot

This catalogue records **602 entries** across nine publication dates. December 17 is the capture date. The most recent release in the CSV is December 11.

| 2026 release | Records |
| --- | ---: |
| May 8 | 158 |
| May 22 | 64 |
| June 12 | 72 |
| July 10 | 40 |
| August 7 | 41 |
| September 18 | 75 |
| October 23 | 28 |
| November 20 | 43 |
| December 11 | 81 |

The official [war.gov CSV](https://www.war.gov/Portals/1/Interactive/2026/UFO/uap-data.csv) returned HTTP 403. We used the [PURSUE UFO Tracker CSV](https://pursueufotracker.com/uap-data-csv). The [archived input](https://drive.google.com/file/d/1Nyu28L8zhBMQvd5FdPvmh85D3IiIUJgj/view) has SHA-256 `d003b03368b9c44d25fbe7c7c3014611b8156d06314656a77dd72e41dced3a52`, matching the digest published by the tracker. This confirms consistency with that copy. Direct comparison with the publisher was unavailable.

To verify the archived input, use the original CSV downloaded from Drive. The flat CSV export in Git has different columns.

```sh
python3 scripts/validate_snapshot.py --date 2026-12-17 --source-csv /path/to/uap-data.csv
```

The snapshot represents the CSV as one logical page. It preserves source values in `raw_record` except for normalized line endings, twelve empty placeholder columns and an omitted Featured field when blank. Display fields trim surrounding whitespace. All 222 June IDs remain stable. We matched 218 by title and four corrected titles by source code (DOW-UAP-D042, DOW-UAP-D052, DOW-UAP-PR053 and NASA-UAP-D007). New IDs and changed source fragments derive from titles. Fragments are navigation aids and could not be tested against the restricted source page. The [comparison](comparison.md) includes changes to whitespace as well as substantive edits.

### Attachment evidence

- The 446 PDF and image URLs match entries in the tracker's [verification manifest](https://pursueufotracker.com/generated/verification-manifest.json). We compared 135 existing June hashes with that list. We checked sizes and SHA-256 for the other 311 files from the tracker's mirror. The Arabian Gulf PDF replaces the earlier Japan PDF for D042 in this edition only.
- The 156 video and audio entries resolve to 155 MP4 files via the DVIDS players. PR057a and PR057b share one file. We checked the player URLs and byte lengths, retained 85 unchanged links and hashed 70 new downloads from DVIDS. A different encoding can produce a different file size.
- The [December inventory](../data/mirror/2026-12-17.json) references 381 files in the December folder and 220 in the June folder. We checked the public reader permission, parent, file ID, size and SHA-256 in Drive. The combined total is 24,815,303,314 bytes. Hashes identify specific files and do not establish the cause of a reported event.

### Assemble a local copy

Download the [December folder](https://drive.google.com/drive/folders/1s5_GuvSTHr8lJ14YCe32WBpDW5vXosGD). Keep `war_gov_ufo_snapshot.json`, `war_gov_ufo_mirror.json`, `SHA256SUMS` and the `war_gov_ufo_asset_archive` subfolder together. Add the [June attachments](https://drive.google.com/drive/folders/1JSwqagSdLD_F9rjnJarrZLWCsqhvCnCO) to the same attachment subfolder, excluding `dow-uap-d42-range-fouler-debrief-japan-2023.pdf`. Keep the June metadata separate. The 603 checksums cover the two December metadata files and all 601 referenced attachments. The source CSV has its own digest above.

From the assembled folder run `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum -c SHA256SUMS` on Linux. From the Git checkout use the following commands to verify a local attachment set or audit both live folders with read-only credentials.

```sh
python3 scripts/validate_snapshot.py --require-complete --date 2026-12-17 --verify-dir /path/to/war_gov_ufo_asset_archive
python3 scripts/reconcile_mirror.py data/2026-12-17.json \
  --folder-id 1wSGeCt66lRS8P91mxs7MuFCsI1x8bKSa \
  --base-folder-id 1JSwqagSdLD_F9rjnJarrZLWCsqhvCnCO \
  --previous data/mirror/2026-12-17.json --output /tmp/december-review.json
```

For an offline folder audit, pair `--metadata-json` with `--base-metadata-json`. Only file IDs already listed in the selected snapshot's previous inventory are eligible for reuse from the older folder. All attachments in the new folder must belong to the selected snapshot.

## June 5 provenance

Oriol v.1 recorded catalogue pages from the [public source](https://www.war.gov/UFO/) on 5 June 2026. The captured metadata reports DOM pagination, 23 pages and 222 entries. Detail visits were disabled. The export includes catalogue summaries and media references. It does not include OCR or full document transcripts.

The collector reports 143 downloads, 79 skips and zero failures in the archive run. These counters describe that run. All 222 records carry a downloaded flag. The original run log is unavailable here, so the reason for each skip remains unknown.

For publication, [prepare_snapshot.py](../scripts/prepare_snapshot.py) replaced 445 workstation path prefixes with relative paths. A field-by-field comparison confirmed that all other values were preserved. Both public JSON copies had SHA-256 `cf512bd36844a20b3e11825145702b70250c77ad07ba3a9324674daeb26ef9f8` on 15 December 2026.

## Verify the June copy

Use Python 3.10 or newer from the repository root. These checks use only the standard library.

```sh
python3 scripts/validate_snapshot.py
python3 scripts/validate_snapshot.py --date 2026-06-05 --verify-dir /path/to/war_gov_ufo_asset_archive
```

The first command recomputes catalogue and mirror hashes, checks the relationships between pages, IDs and file references, then compares the results to the committed manifest. The second also reads the local files indexed in the mirror and fails on missing files, size changes or SHA-256 mismatches. Extra files are ignored.

On 15 December 2026 at 19:14 UTC, the index covered 105 files (681,885,854 bytes). A complete paginated folder audit on 16 December 2026 at 05:08:46 UTC recovered 116 previously unindexed entries; the file contents were already present. All 221 unique filenames and sizes match the snapshot (8,326,445,344 bytes), with no missing, extra or duplicate entries. Each Drive ID, parent and provider SHA-256 was checked via file metadata, and the 105 previous hashes agreed. The Drive snapshot JSON also matches the repository SHA-256. An independent download of `DOD_111688723.mp4` matched the Drive SHA-256 (`a38432ae56298abadf50de06103a6fbd591ea539e124ab1db25a4a511468cfb6`). The other upstream byte streams were not independently downloaded or compared: a match confirms consistency with the indexed copy, not authenticity of an event.

## Verify the June Drive dump

The [capture folder](https://drive.google.com/drive/folders/1Y77idt0kNKMem6Ijy4dCWIRsEqEazQQs) contains the original snapshot JSON, the 221-file attachment subfolder, the [complete mirror inventory](https://drive.google.com/file/d/1A495ws8aCNARhkZM6stdw_5Ia-dOEPdk/view?usp=drivesdk) and [SHA256SUMS](https://drive.google.com/file/d/1XxE0smZ_xK7mt8PPxecbTFfHdriu9hiq/view?usp=drivesdk). Both new metadata files were verified against their repository counterparts, [inventory](../data/mirror/2026-06-05.json) and [checksums](../data/mirror/2026-06-05.sha256). Download the capture folder with its filenames and nested layout intact. From the downloaded capture folder run `sha256sum -c SHA256SUMS` on Linux or `shasum -a 256 -c SHA256SUMS` on macOS; 223 files are listed (221 attachments, the snapshot and the mirror JSON).

To require complete coverage in the repository rather than just structural consistency:

```sh
python3 scripts/validate_snapshot.py --require-complete --date 2026-06-05
```

## Reconcile future inventories

The new [reconcile_mirror.py](../scripts/reconcile_mirror.py) follows every Google Drive `nextPageToken`, including empty pages, rejects incomplete searches, duplicate names and IDs, unknown files, missing hashes and incorrect size/parent evidence, and compares previously indexed hashes and IDs before writing an inventory. The live mode reads metadata only. Use a Google credential that can list the folder with the Drive metadata-readonly scope; install `google-auth` and `requests` for Application Default Credentials. Alternatively supply a completed offline metadata export with `folder_id`, `checked_at` (UTC), `pagination_complete: true` and `files` containing the Drive fields `id`, `name`, `size`, `sha256Checksum`, `mimeType`, `parents`, `webViewLink`, `trashed`. The exported list must be exhaustive, not a search preview. See [Drive files.list](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list).

```sh
python3 scripts/reconcile_mirror.py data/2026-06-05.json \
  --folder-id 1JSwqagSdLD_F9rjnJarrZLWCsqhvCnCO \
  --previous data/mirror/2026-06-05.json \
  --output /tmp/mirror-review.json
```

Review the output first. For a complete inventory accepted for publication, write the dated mirror and checksum file (use `--checksums-output data/mirror/2026-06-05.sha256` with `--output data/mirror/2026-06-05.json`), regenerate `data/snapshots.json` and `web/data.js`, run the tests, then update the two companion files in the Drive capture folder in place. Avoid re-uploading attachments merely because a preview omitted them.

Use a tagged release when citing a result. The mirror may grow independently of the Git history. Keep local originals outside the public repository and compare the portable output before release.
