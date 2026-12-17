# Searching the PDF archive

[Search the PDFs](https://bormaxi8080.github.io/dow-ufo-archive/?snapshot=2026-12-17&field=text&q=%22Project%20Blue%20Book%22#catalogue) · [Download the TXT archive](https://drive.google.com/file/d/1C4Az83LHgOzxzmDAtJHMMf5jvOZwan51/view?usp=drivesdk) · [Coverage by source SHA-256](../data/pdf-text.json)

Select **Search inside PDFs** or choose **Document text** in the search menu. Enter several words to find documents containing all of them, even on different pages. Double quotes keep a phrase together on one page. Matching ignores case and collapses whitespace. Punctuation and hyphenation can affect results.

**All fields** includes both catalogue fields and PDF text. **Exact phrase** treats the entire query as one phrase across these sources. **Catalogue** searches only the original metadata. The Python CSV export command continues to search metadata.

Each matching PDF shows a page number and passage. Open the result to read the text. Use **Previous match**, **Next match** or the page selector to navigate. **View text** opens the same reader from a PDF record without a search. **Open PDF page** uses the original URL with a page fragment. The host may restrict access and some viewers ignore page fragments. In that case open the Drive copy and enter the displayed page number. Page numbers count from the first PDF page, including covers.

## Coverage

| Snapshot | PDFs | Pages | Text layer | OCR | No text | Review flag |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 2026-12-17 | 416 | 14,744 | 11,370 | 3,308 | 66 | 1,761 |
| 2026-06-05 | 122 | 4,277 | 3,162 | 1,081 | 34 | 918 |

Four image documents have no detected text on any page. Their catalogue metadata remains searchable.

There are 417 distinct PDF versions. The two snapshots share 121 PDFs. The two versions of D042 have distinct hashes. The review column overlaps the extraction counts. It includes pages with fewer than 60 letters or a Unicode replacement character, including pages with no detected text. This heuristic cannot establish transcription accuracy.

The original files remain unchanged. PDFKit reads the embedded layer. For sparse or damaged text the extractor renders the page at a target size of 1,650 pixels on its longer edge and runs Tesseract in English. It keeps the original layer if recognition returns nothing or yields fewer letters than an intact layer. Embedded text may itself be machine-generated. Handwriting, poor scans, tables, graphics and redactions can cause errors or omissions. Always check the visible source before quoting.

## Offline use and updates

The ZIP contains UTF-8 TXT files named by source SHA-256 and a manifest mapping hashes to edition filenames. Each page starts with its number and extraction method. The website loads the separate search index on the first text query or reader request. For offline use keep the website files together, including `web/pdf-index.js`, and open `index.html`.

Building new text requires macOS, Swift, Tesseract with English data and Python 3.10+. From the repository root, supply directories containing the verified attachments.

```sh
mkdir -p .local
swiftc -O scripts/pdf_text.swift -o .local/pdf-text
python3 scripts/pdf_index.py --folder /path/to/december --folder /path/to/june --zip .local/pdf-text.zip
python3 scripts/pdf_index.py --check
```

The builder reuses existing text by PDF SHA-256 and checks new input bytes against the mirror inventory. Use a trusted local cache. On a new checkout, unchanged PDFs use the committed index. To regenerate a specific transcription, verify the source PDF and run the extractor with its matching cache path as the output, then rebuild. Review differences before committing. The check mode verifies the index digest, document membership, coverage and quality flags without requiring macOS or the original files.
