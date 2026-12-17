# Maintaining the archive

[Overview](README.md) · [Field guide](data/README.md) · [Comparisons](docs/comparison.md) · [Release history](CHANGELOG.md)

## Report a correction

Include the release tag, capture date, record ID, field and a link to evidence. Describe what the source actually says and what you propose to change. Keep personal contact details and workstation paths out of reports. Use English for code, documentation, links’ descriptive text and interface copy. Preserve source statements as captured.

## Add a capture

Use Python 3.10+ from the repository root. Keep raw inputs and unpublished attachments outside version control. In the following examples replace `YYYY-MM-DD` with the UTC snapshot date.

1. Keep the source file unchanged. Prepare a portable JSON under a new name.

   ```sh
   python3 scripts/prepare_snapshot.py /path/to/original.json data/YYYY-MM-DD.json
   ```

2. Inspect the result for private data and check its provenance. Review all fields beyond the automated path scan. Check IDs, dates, page counts, filenames and the source URLs. Compare against the preceding capture with [compare_snapshots.py](docs/comparison.md).
3. Create `data/mirror/YYYY-MM-DD.json` with a `checked_utc` date, an optional `checked_at` UTC timestamp, a `folder` URL and a `files` object. Index only confirmed public files using the basename from `download_path`. Each entry contains integer `bytes`, lowercase `sha256` and the Drive `url`. An empty object records zero verified mirror files. Check for changed bytes before updating an existing entry. For complete folders use `scripts/reconcile_mirror.py` ([instructions](docs/integrity.md#reconcile-future-inventories)); follow every page token rather than relying on a search result preview. Preserve existing Drive IDs and reject duplicates and unexpected entries.
4. Regenerate after reviewing the inputs.

   ```sh
   python3 scripts/validate_snapshot.py --write
   python3 scripts/export_csv.py data/YYYY-MM-DD.json > data/YYYY-MM-DD.csv
   python3 scripts/build_site.py
   ```

5. Review the diff. Update the dated coverage note, README table, examples, tests and preview where appropriate. New snapshots appear automatically in the selector, newest first. Historical snapshots stay at their existing paths. Include a concise change report and identify any missing material.

## Review monitoring results

Open the [monitoring guide](docs/monitoring.md) before accepting changes. Review the source and any new attachment inventory, then follow the snapshot procedure above. Keep older editions intact. The site build also creates `web/history.js` and `feed.xml`. Include both in the same commit as the approved snapshot. For a refreshed offline report, copy the verified aggregate JSON from the status branch to `data/monitor.json` and rebuild.

## Gallery previews

Keep preview files separate from the attachment inventory. For a new video, use the poster referenced by its DVIDS player and add its source URL and JPEG hash to [posters.json](img/video/posters.json). Name the JPEG after the DVIDS video ID. For a PDF, use its public first-page thumbnail or render the first page from a verified mirror copy. Name the WebP after the Drive file ID and record its hash in [pages.json](img/documents/pages.json). Document the sources and conversion in [image credits](img/CREDITS.md#media-gallery). Rebuild the site after changing either index.

## Index PDF text

See the [PDF extraction guide](docs/pdf-search.md) for the macOS toolchain, cache, coverage report and portable TXT archive. Refresh the PDF index after changes to the set of attachments. Review page quality before publishing. Commit the index and report together.

## Preserve a release

Run `python3 scripts/preserve.py catalogue` to validate the combined inventory, dated checksums, flat exports and OCR coverage. Follow the [recovery guide](docs/preservation.md) to create a versioned backup on a separate device. Keep backup storage outside the checkout.

## Check a release

```sh
python3 scripts/validate_snapshot.py
for manifest in data/mirror/*.sha256; do
  python3 scripts/validate_snapshot.py --require-complete --date "$(basename "$manifest" .sha256)"
done
python3 scripts/build_site.py --check
python3 scripts/pdf_index.py --check
python3 -m unittest discover -s tests
node --test tests/test_navigation.cjs tests/test_pdf_search.cjs tests/test_research.cjs
node --check web/archive.js
node --check web/media.js
node --check web/explore.js
node --check web/updates.js
node --check web/history.js
node --check tests/check_browser.cjs
```

On macOS with Swift, run the optional [WebKit checks](tests/check_ui.swift) from the root at desktop and phone sizes.

```sh
swift tests/check_ui.swift 1220
swift tests/check_ui.swift 390
```

Open `index.html` offline. Check a known keyword, one agency, one format and the resulting CSV. Verify the mirror status and reference links separately with a network connection.

## Review media and rights

Follow the [review procedure](docs/rights.md) for new sources, assets, source warnings or policy changes. Inspect the proposed inventory diff before accepting it. Validate offline with `python3 scripts/rights.py` and `node scripts/regions.cjs --check`.

## Publish

1. Update `VERSION`, `CHANGELOG.md` and `CITATION.cff` together. Use UTC for the release date.
2. A change to the supported JSON subset, CSV column names or command interface that breaks consumers requires a major version. Add compatible capabilities in a minor release and corrections in a patch.
3. Run the checks, review only the intended files and push the release commit. Tag that exact commit with an annotated `vMAJOR.MINOR.PATCH` tag after validation. Publish the corresponding GitHub Release with the matching changelog entry.
4. Check the deployed [catalogue](https://bormaxi8080.github.io/dow-ufo-archive/), its full data downloads and the public Drive link. Preserve previous release tags. A later mirror audit can update coverage without changing the original capture date.
