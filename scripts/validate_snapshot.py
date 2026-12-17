"""Validate catalogue relationships, portable paths and optional attachment hashes."""
import argparse
import csv
import hashlib
import json
import re
from collections import Counter
from datetime import date, datetime
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from prepare_snapshot import ASSETS, check_private_paths

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def sha256(path):
    with path.open("rb") as source:
        digest = hashlib.sha256()
        for block in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def require(ok, message):
    if not ok:
        raise ValueError(message)


def valid_url(url):
    parsed = urlsplit(url)
    return parsed.scheme == "https" and parsed.hostname and not parsed.username


def validate_pages(pages, docs):
    """Compare page membership without relying on the order of the documents array."""
    numbered = any("catalog_page_number" in row for row in docs)
    expected = Counter()
    for row in docs:
        number = row.get("catalog_page_number")
        if numbered:
            require(type(number) is int and 1 <= number <= len(pages), "Invalid record page number")
        expected[number, row["title"]] += 1

    found = Counter()
    numbers = set()
    urls = {row["detail_url"]: row for row in docs}
    for position, page in enumerate(pages, 1):
        number = page.get("page_number", position)
        require(type(number) is int and 1 <= number <= len(pages) and number not in numbers,
                "Invalid or duplicate catalogue page number")
        numbers.add(number)
        links = page["record_links"]
        require(isinstance(links, list) and type(page["record_count"]) is int
                and page["record_count"] == len(links), "Inconsistent page length")
        for link in links:
            require(isinstance(link, dict), "Invalid catalogue page link")
            # Oriol captures buttons with null href. Split from the right because
            # the title itself may include bracketed callsigns.
            text = link.get("text", "")
            require(isinstance(text, str), "Invalid catalogue link text")
            parts = text.rsplit(" [", 5)
            title = (parts[0] if len(parts) == 6 else text).strip()
            href = link.get("href")
            if href is not None and href != "":
                require(isinstance(href, str), "Invalid catalogue link URL")
                row = urls.get(urljoin(page.get("source_page_url", ""), href))
                require(row and (not text or title == row["title"]), "Catalogue link target mismatch")
                title = row["title"]
            found[number if numbered else None, title] += 1
    require(found == expected, "Catalogue page links disagree with records")


def validate(data):
    check_private_paths(data)
    require(data["schema_version"] == 2, "Unexpected schema")
    meta, docs = data["metadata"], data["documents"]
    date.fromisoformat(meta["snapshot_date"])
    pages = data["catalog_pages"]
    require(type(meta["catalog_pages_count"]) is int and len(pages) == meta["catalog_pages_count"],
            "Page count mismatch")
    require(type(meta["records_count"]) is int and len(data["archive_page_links"]) == len(docs)
            == meta["records_count"], "Record count mismatch")
    require(len({d["id"] for d in docs}) == len(docs), "Duplicate record ID")
    require(meta.get("archive_download_directory") in (None, ASSETS)
            and meta.get("download_directory") in (None, ASSETS), "Invalid directory")
    require(Counter(data["archive_page_links"]) == Counter(r["detail_url"] for r in docs),
            "Catalogue links disagree with records")
    assets = {}
    for row in docs:
        for key in ("id", "title", "agency", "release_date"):
            require(isinstance(row[key], str) and row[key].strip(), f"Empty {key}")
        require(re.fullmatch(r"[0-9]{1,2}/[0-9]{1,2}/(?:[0-9]{2}|[0-9]{4})", row["release_date"]),
                "Unexpected release date")
        month, day, year = row["release_date"].split("/")
        try:
            date(int(year) + (2000 if len(year) == 2 else 0), int(month), int(day))
        except ValueError as exc:
            raise ValueError(f"Invalid release date for {row['id']}: {row['release_date']}") from exc
        require(row["document_kind"] in {"pdf", "video", "image", "audio"}, "Unknown type")
        require(isinstance(row["raw_record"], dict), "Expected original row")
        require(all(isinstance(row[k], str) for k in ("incident_date", "incident_location")),
                "Invalid incident fields")
        require(valid_url(row["detail_url"]) and valid_url(row["download_url"]), "Invalid URL")
        path = row["download_path"]
        name = Path(path).name
        require(name not in ("", ".", "..") and "\\" not in name and path == f"{ASSETS}/{name}"
                and row.get("download_directory") in (None, ASSETS), "Unsafe asset path")
        info = assets.setdefault(name, {"url": row["download_url"], "bytes": None, "ids": []})
        require(info["url"] == row["download_url"], f"Conflicting source URLs for {name}")
        info["ids"].append(row["id"])
        size = row.get("download_bytes")
        if size is not None:
            require(type(size) is int and size >= 0 and info["bytes"] in (None, size),
                    f"Conflicting file sizes for {name}")
            info["bytes"] = size
    validate_pages(pages, docs)
    return assets


def inventory(path):
    data = read(path)
    assets = validate(data)
    stamp = data["metadata"]["snapshot_date"]
    require(stamp == path.stem, "Filename does not match capture date")
    mirror_path = DATA / "mirror" / path.name
    mirror = read(mirror_path)
    check_private_paths(mirror)
    date.fromisoformat(mirror["checked_utc"])
    if mirror.get("checked_at"):
        when = datetime.fromisoformat(mirror["checked_at"].replace("Z", "+00:00"))
        require(when.date().isoformat() == mirror["checked_utc"] and when.utcoffset() is not None
                and when.utcoffset().total_seconds() == 0, "Expected UTC mirror timestamp")
    drive_ids = set()
    for name, item in mirror["files"].items():
        require(name in assets and type(item["bytes"]) is int and item["bytes"] == assets[name]["bytes"],
                f"Unexpected mirror file or size for {name}")
        require(re.fullmatch("[0-9a-f]{64}", item["sha256"]), f"Invalid SHA-256 for {name}")
        require(valid_url(item["url"]) and urlsplit(item["url"]).hostname == "drive.google.com",
                "Invalid Drive URL")
        match = re.fullmatch(r"/file/d/([A-Za-z0-9_-]+)(?:/view)?/?", urlsplit(item["url"]).path)
        require(match and match[1] not in drive_ids, f"Invalid or duplicate Drive file ID for {name}")
        drive_ids.add(match[1])
    docs = data["documents"]
    return {
        "date": stamp, "schema": data["schema_version"], "json": path.name,
        "sha256": sha256(path), "records": len(docs), "files": len(assets),
        "known_bytes": sum(f["bytes"] or 0 for f in assets.values()),
        "unknown_sizes": sum(f["bytes"] is None for f in assets.values()),
        "by_kind": dict(Counter(r["document_kind"] for r in docs).most_common()),
        "by_agency": dict(Counter(r["agency"] for r in docs).most_common()),
        "mirror": f"mirror/{path.name}", "mirror_sha256": sha256(mirror_path),
        "mirror_files": len(mirror["files"]), "mirror_checked": mirror["checked_utc"],
        "mirror_timestamp": mirror.get("checked_at"),
        "mirror_bytes": sum(f["bytes"] for f in mirror["files"].values()),
    }


def verify_source_csv(snapshot, path):
    """Check the immutable input bytes and the source fields in their original order."""
    meta = snapshot["metadata"]
    require(meta.get("pagination_source") == "single_csv", "Expected a CSV capture")
    require(sha256(path) == meta.get("capture_sha256"), "Source CSV digest mismatch")
    with path.open(encoding="utf-8-sig") as stream:
        rows = list(csv.DictReader(stream, strict=True))
    docs = snapshot["documents"]
    require(len(rows) == len(docs), "Source CSV length mismatch")
    for number, (row, doc) in enumerate(zip(rows, docs), 1):
        require(None not in row and None not in row.values(), f"Malformed source row {number}")
        # Empty spreadsheet placeholder columns carry no source data.
        fields = {k: value for k, value in row.items()
                  if value or not (k == "Featured" or re.fullmatch(r"Column[0-9]+", k))}
        require(fields == doc["raw_record"] and row.get("Title", "").strip() == doc["title"],
                f"Source CSV mismatch at record {number}")


def verify_downloads(folder, files):
    for name, item in files.items():
        path = folder / name
        require(path.is_file() and path.stat().st_size == item["bytes"]
                and sha256(path) == item["sha256"], f"Missing or changed file: {name}")


def snapshots():
    return sorted(DATA.glob("????-??-??.json"), reverse=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Refresh the manifest after review")
    parser.add_argument("--verify-dir", type=Path, help="Check files in a downloaded mirror directory")
    parser.add_argument("--source-csv", type=Path, help="Verify the original input for a CSV capture")
    parser.add_argument("--date", help="Snapshot for optional checks, defaults to the newest")
    parser.add_argument("--require-complete", action="store_true", help="Fail unless every unique asset of the selected snapshot is indexed")
    args = parser.parse_args()
    manifest = [inventory(path) for path in snapshots()]
    require(manifest, "No snapshots")
    stamp = args.date or manifest[0]["date"]
    require(stamp in {i["date"] for i in manifest}, "Unknown snapshot")
    if args.require_complete:
        selected = next(i for i in manifest if i["date"] == stamp)
        require(selected["mirror_files"] == selected["files"] and selected["unknown_sizes"] == 0
                and selected["mirror_bytes"] == selected["known_bytes"], f"Incomplete mirror for {stamp}")
    index = DATA / "snapshots.json"
    if args.write:
        index.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    else:
        require(read(index) == manifest, "Manifest mismatch. Inspect changes before using --write.")
    for info in manifest:
        print(f"{info['date']} | {info['records']} records | {info['files']} files | "
              f"{info['mirror_files']} indexed on Drive")
    if args.source_csv:
        verify_source_csv(read(DATA / f"{stamp}.json"), args.source_csv)
        print("Verified source CSV digest and raw catalogue fields.")
    if args.verify_dir:
        files = read(DATA / "mirror" / f"{stamp}.json")["files"]
        verify_downloads(args.verify_dir, files)
        print(f"Verified {len(files)} downloaded files by SHA-256.")


if __name__ == "__main__":
    main()
