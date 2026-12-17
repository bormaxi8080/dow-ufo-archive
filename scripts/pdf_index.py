"""Build the lazy PDF search index and portable text bundle from verified attachments."""
import argparse
import json
import subprocess
import zipfile
from collections import Counter
from pathlib import Path

from validate_snapshot import DATA, ROOT, read, require, sha256, snapshots

INDEX = ROOT / "web/pdf-index.js"
REPORT = DATA / "pdf-text.json"
PREFIX = "window.PDF_PAGES = "


def sources():
    result = {}
    for path in snapshots():
        copies = read(DATA / "mirror" / path.name)["files"]
        for record in read(path)["documents"]:
            if record["document_kind"] == "pdf":
                name = Path(record["download_path"]).name
                digest = copies[name]["sha256"]
                result.setdefault(digest, {})[path.stem] = name
    return result


def prepare(pages):
    require(isinstance(pages, list) and pages, "Missing PDF pages")
    clean = []
    for p in pages:
        text = p["text"]
        method = p["method"]
        require(isinstance(text, str) and method in ("embedded", "tesseract", "empty"), "Invalid page")
        require(bool(text.strip()) == (method != "empty"), "Invalid extraction status")
        review = "\ufffd" in text or sum(c.isalpha() for c in text) < 60
        clean.append({"method": method, "text": text, "review": review})
    return clean


def load_index():
    body = INDEX.read_text(encoding="utf-8")
    require(body.startswith(PREFIX) and body.endswith(";\n"), "Invalid PDF index")
    return json.loads(body[len(PREFIX):-2])


def report(index, expected):
    require(index.keys() == expected.keys(), "PDF inventory does not match the search index")
    documents = {}
    for digest, pages in index.items():
        require(prepare(pages) == pages, "Invalid PDF extraction flags")
        counts = Counter(p["method"] for p in pages)
        documents[digest] = {"editions": expected[digest], "pages": len(pages),
                             "embedded": counts["embedded"], "ocr": counts["tesseract"],
                             "empty": counts["empty"], "review": sum(p["review"] for p in pages)}
    totals = {}
    for date in sorted({d for dates in expected.values() for d in dates}):
        rows = [doc for doc in documents.values() if date in doc["editions"]]
        totals[date] = {"documents": len(rows), **{k: sum(r[k] for r in rows)
                        for k in ("pages", "embedded", "ocr", "empty", "review")}}
    return {"index_sha256": sha256(INDEX), "coverage": totals, "documents": documents}


def build(expected, cache, folders, extractor):
    cache.mkdir(parents=True, exist_ok=True)
    previous = {}
    if INDEX.exists() and REPORT.exists():
        require(read(REPORT)["index_sha256"] == sha256(INDEX), "Modified PDF index")
        previous = load_index()
    index = {}
    for digest, editions in sorted(expected.items()):
        target = cache / (digest + ".json")
        if not target.exists() and digest in previous:
            index[digest] = previous[digest]
            continue
        if not target.exists():
            paths = (folder / name for folder in folders for name in editions.values())
            source = next((p for p in paths if p.is_file() and sha256(p) == digest), None)
            require(source, f"Missing verified PDF for {editions}")
            subprocess.run([extractor, source, target], check=True)
        index[digest] = prepare(read(target))
    body = json.dumps(index, ensure_ascii=False, separators=(",", ":"))
    INDEX.write_text(PREFIX + body + ";\n", encoding="utf-8")
    return index


def bundle(path, index):
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.write(REPORT, "pdf-text.json")
        for digest, pages in index.items():
            text = "\n\n".join(f"Page {i} [{p['method']}]\n{p['text']}"
                               for i, p in enumerate(pages, 1))
            archive.writestr(digest + ".txt", text)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--cache", type=Path, default=ROOT / ".local/pdf-cache")
    parser.add_argument("--extractor", type=Path, default=ROOT / ".local/pdf-text")
    parser.add_argument("--folder", type=Path, action="append", default=[])
    parser.add_argument("--zip", type=Path)
    args = parser.parse_args()
    expected = sources()
    if args.check:
        index = load_index()
        result = report(index, expected)
        require(read(REPORT) == result, "PDF coverage report mismatch")
    else:
        index = build(expected, args.cache, args.folder, args.extractor)
        result = report(index, expected)
        REPORT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if args.zip:
        bundle(args.zip, index)
    print(result["coverage"])
