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

On 15 December 2026 at 19:14 UTC, 105 files (681,885,854 bytes) matched the exported names and sizes. Google Drive provided hashes for these public files. No independent comparison to every upstream byte stream was made. A match confirms consistency with the indexed copy. It cannot authenticate the original event.

Use a tagged release when citing a result. The mirror may grow independently of the Git history. Keep local originals outside the public repository and compare the portable output before release.
