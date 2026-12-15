# Comparing two captures

[Overview](../README.md) · [Data dictionary](../data/README.md)

One capture is available in this repository. A June 14 screenshot in the [project history](https://github.com/bormaxi8080/bormaxi8080/blob/main/CHANGELOG.md#jun-2026--ufo-archive-structured-research-dataset) reports 294 entries. A screenshot cannot establish which rows were added, edited or removed. No second dataset was reconstructed from it.

Use the following once you have a second portable schema 2 JSON. Both inputs must pass structural checks.

```sh
python3 scripts/compare_snapshots.py data/2026-06-05.json newer.json > changes.json
python3 scripts/compare_snapshots.py data/2026-06-05.json newer.json \
  --mirrors data/mirror/2026-06-05.json newer-mirror.json > changes-with-files.json
```

- **Added and removed IDs** refer to the two catalogues. A renamed source ID may look like two independent changes. Check the URL and media ID.
- **Changed records** list metadata fields, source links and original columns that differ. Timing, download status and ordering are ignored. Look up the same ID in both files to inspect the values.
- **Added and removed paths** count stored filenames, independent of how many catalogue entries refer to them.
- **File comparison** is null unless you supply both mirror inventories. Hashes are compared only for matching paths in both inventories. Differences in coverage are reported separately. A different hash establishes a byte change, even if the size is unchanged. Investigate the cause separately.

For an offline control, compare the June 5 file to itself. There should be no record or path changes. Tests simulate a changed summary, URL, record ID, file hash and missing mirror entry without modifying the published archive.
