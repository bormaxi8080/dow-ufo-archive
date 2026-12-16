# Collection and integrity

[Overview](../README.md) · [Field guide](../data/README.md) · [Manifest](../data/snapshots.json)

## Provenance

Oriol v.1 recorded catalogue pages from the [public source](https://www.war.gov/UFO/) on 5 June 2026. The captured metadata reports DOM pagination, 23 pages and 222 entries. Detail visits were disabled. The export includes catalogue summaries and media references. It does not include OCR or full document transcripts.

The collector reports 143 downloads, 79 skips and zero failures in the archive run. These counters describe that run. All 222 records carry a downloaded flag. The original run log is unavailable here, so the reason for each skip remains unknown.

For publication, [prepare_snapshot.py](../scripts/prepare_snapshot.py) replaced 445 workstation path prefixes with relative paths. A field-by-field comparison confirmed that all other values were preserved. Both public JSON copies had SHA-256 `cf512bd36844a20b3e11825145702b70250c77ad07ba3a9324674daeb26ef9f8` on 15 December 2026.

## Verify a copy

Use Python 3.10 or newer from the repository root. These checks use only the standard library.

```sh
python3 scripts/validate_snapshot.py
python3 scripts/validate_snapshot.py --date 2026-06-05 --verify-dir /path/to/war_gov_ufo_asset_archive
```

The first command recomputes catalogue and mirror hashes, checks the relationships between pages, IDs and file references, then compares the results to the committed manifest. The second also reads the local files indexed in the mirror and fails on missing files, size changes or SHA-256 mismatches. Extra files are ignored.

On 15 December 2026 at 19:14 UTC, the index covered 105 files (681,885,854 bytes). A complete paginated folder audit on 16 December 2026 at 05:08:46 UTC recovered 116 previously unindexed entries; the file contents were already present. All 221 unique filenames and sizes match the snapshot (8,326,445,344 bytes), with no missing, extra or duplicate entries. Each Drive ID, parent and provider SHA-256 was checked via file metadata, and the 105 previous hashes agreed. The Drive snapshot JSON also matches the repository SHA-256. An independent download of `DOD_111688723.mp4` matched the Drive SHA-256 (`a38432ae56298abadf50de06103a6fbd591ea539e124ab1db25a4a511468cfb6`). The other upstream byte streams were not independently downloaded or compared: a match confirms consistency with the indexed copy, not authenticity of an event.

## Verify the complete Drive dump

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
