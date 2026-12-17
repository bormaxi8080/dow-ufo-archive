# Rights review and distribution

[Archive](../README.md) · [Project terms](../LICENSE.md) · [Record and media register](../data/rights.json) · [Image credits](../img/CREDITS.md) · [Priority records](review-queue.md)

## Before reusing a file

Look up the capture date and record ID together. Compare the file's SHA-256 against the dated inventory and open the cited source. Check the author, agency, requested use, captions, releases and any embedded photographs, articles or commercial graphics. Retain original credits, redactions and context. Where authorization is unclear, link to the source record instead of republishing a copy. Permission to use a report does not automatically cover its illustrations.

The hosting agency may differ from the creator. The US rule for federal works depends on authorship and official duties. It cannot be inferred from publication on a government site. See [17 USC §105](https://www.copyright.gov/title17/92chap1.html#105) and [National Archives guidance](https://www.archives.gov/research/motion-pictures/permissions). Check privacy, publicity and trademark issues separately.

## December 17, 2026 review

The register contains 824 dated entries from the June and December snapshots. It links each local preview to its source records or to an entry in [artwork.json](../data/artwork.json). A preview is a separate file, so its digest differs from the source digest. There is no blanket license for the collection.

The offline scan checked 14,745 indexed pages in 417 distinct PDF files. It identified 74 pages in 57 PDFs for inspection. The following priorities describe the December snapshot. Files shared with June are counted once here.

| Review code | December rows | Action |
| --- | ---: | --- |
| photo-redistribution-warning | 37 | Check the indicated page (2 or 3). The reports restrict further circulation of photographs. Do not redistribute the photographs without resolving permission. Prioritize a separate review of existing copies. |
| third-party-photo-credit | 1 | Check the Reuters photo credit on page 6 of State Department cable 005 (Mexico). Obtain permission where required. |
| possible-third-party | 19 | Verify the marked page against the original. A press reference may be a quotation or a mention. |
| local-authority-review | 8 | Check the originating local authority, applicable terms, identifiable people and third-party contributions. These four videos and four transcripts require separate review. |
| mixed-origin-review | 98 | Check each FBI or NARA item for acquired exhibits, news clippings, external authors and privacy constraints. |
| nasa-credit-review | 38 | Follow [NASA media guidance](https://www.nasa.gov/nasa-brand-center/images-and-media/). Verify the specific credit, other creators, likenesses and marks. Two additional NASA rows are in the possible third-party group. |
| issuer-review | 401 | Check the credited issuer and the actual creator. For audiovisual items also see [DVIDS usage guidance](https://www.dvidshub.net/about/copyright). |

Search hits are triage indicators. The document text may be incomplete or misread, and a photograph can carry restrictions even when there is no searchable notice. The scan does not inspect audio tracks or individual video frames. It cannot decide whether a use is lawful. Page numbers are one-based PDF positions. The same source can have more than one signal. The review field gives priority to specific warnings.

## Mirror verification

On December 17 the maintainer's audit compared Google Drive metadata against both checked-in inventories. See the [audit receipt](../data/drive-audit-2026-12-17.json) and [integrity notes](integrity.md).

- The June attachment folder contained 221 files. The December folder contained 381. The December inventory includes 220 files from June and 381 from December. The two captures preserve different versions of D042.
- All 602 distinct Drive IDs matched by name, parent, size and SHA-256. The two inventories represent 24,815,598,935 bytes after deduplication. Each attachment had a public reader permission. These are Drive-provided hashes. The audit did not download 24.8 GB again.
- The snapshot JSON, mirror JSON and SHA256SUMS in both dated folders matched their repository counterparts. The source CSV matched the recorded capture hash.
- The public archive also lists four supplementary ZIPs and a PDF text bundle. Their sizes and Drive hashes are recorded separately. The attachment totals exclude these ZIPs. Their internal contents and redistribution rights were not independently verified.
- File visibility, byte identity and redistribution permission are separate questions. Existing files and permissions were left unchanged. Before further distribution, address the priority records and any copies in bundles. A rights holder may contact the [maintainer](https://github.com/bormaxi8080) with record ID, date and evidence. Do not post sensitive material publicly.

## Maintenance

1. Inspect the original, its terms and the intended use. Record the evidence for original or external graphics in [artwork.json](../data/artwork.json) and [credits](../img/CREDITS.md). Never label a file as cleared solely because its hash is present.
2. Rebuild archive indexes following [the maintenance guide](../CONTRIBUTING.md). Run `node scripts/regions.cjs` if the map inputs change. The map intentionally uses the December 2026 edition.
3. Run `python3 scripts/rights.py --write` and inspect the register, offline alerts and priority queue diff. Explain new sources, flags or changed terms in the review. Commit reviewed outputs with the release.
4. Run `python3 scripts/rights.py` and `node scripts/regions.cjs --check`. CI checks these files offline. The audit digest covers only the dated inventories stated in the receipt. A later Drive review requires new evidence. CI cannot detect subsequent changes to remote permissions.
