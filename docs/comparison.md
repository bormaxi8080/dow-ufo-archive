# Comparing two captures

[Overview](../README.md) · [Data dictionary](../data/README.md)

The [December 17 snapshot](../data/2026-12-17.json) adds 380 records to the [June 5 snapshot](../data/2026-06-05.json). There are 51 modified records and no removals. Changes include whitespace in source fields. D042 now describes the Arabian Gulf and links to a different PDF. Both versions remain accessible under the same record ID.

Run the comparison from the repository root. Both inputs must pass structural checks.

```sh
python3 scripts/compare_snapshots.py data/2026-06-05.json data/2026-12-17.json > changes.json
python3 scripts/compare_snapshots.py data/2026-06-05.json data/2026-12-17.json --format csv > changes.csv
python3 scripts/compare_snapshots.py data/2026-06-05.json data/2026-12-17.json \
  --mirrors data/mirror/2026-06-05.json data/mirror/2026-12-17.json > changes-with-files.json
```

- **Added and removed IDs** list every source identifier that appears in only one capture. A rename can produce both an addition and a removal.
- **Rename candidates** (`rename_candidates`) link an old ID and a new ID for manual review. The comparison looks for a unique matching SHA-256 in the supplied inventories, falling back to a unique matching download URL when hash evidence is incomplete. Different file types, conflicting known sizes or hashes, and ambiguous shared files block a match. Each candidate records `old_id`, `new_id` and `matched_by`. The original ID lists are preserved.
- **Changed records** list metadata fields, source links and original columns that differ. Timing, download status and ordering are ignored. Look up the same ID in both files to inspect the values.
- **Added and removed paths** count stored filenames, independent of how many catalogue entries refer to them.
- **File comparison** is null unless you supply both mirror inventories. Hashes are compared only for matching paths in both inventories. Differences in coverage are reported separately. A different hash establishes a byte change, even if the size is unchanged. Investigate the cause separately.

The default JSON report retains the full ID, path, rename and file comparison. CSV gives one row per affected record with `from`, `to`, `status`, `id`, `title` and `fields`. When both inventories are supplied, a SHA-256 change on the same path adds `mirror.sha256` to the affected records. Text cells beginning with a spreadsheet formula character are escaped.

The [Updates page](https://bormaxi8080.github.io/dow-ufo-archive/#updates) uses the same comparison for every pair of published snapshots. Pick the newer edition in Snapshot and choose an earlier one under Snapshot comparison. The CSV and JSON downloads cover the entire comparison, independent of catalogue filters. Removed records link to their earlier snapshot. A release date within a snapshot cannot establish that a record was removed.

For an offline control, compare the June 5 file to itself. There should be no record or path changes. Tests simulate a changed summary, URL, record ID, file hash and missing mirror entry without modifying the published archive.
