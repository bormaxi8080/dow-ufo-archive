"""Build a deterministic inventory of media provenance. No network or permissions changes."""
import argparse
from collections import defaultdict
import hashlib
import json
from pathlib import Path
import re

from validate_snapshot import DATA, ROOT, read, require, sha256, snapshots

REGISTRY = DATA / "rights.json"
AUDIT = DATA / "drive-audit-2026-12-17.json"
SIGNALS = {
    # Includes the split and misread letters present in the OCR.
    "photo_limit": re.compile(r"photographs\s+in\s+this\s+publication\s+is\s+not\s+a[. ]?uthor[iIl1]zed", re.I),
    "photo_credit": re.compile(r"photo\s+credit\s*:\s*Reuters", re.I),
    "notice": re.compile(r"\bcopyright(?:ed)?\b|all rights reserved|©\s*\d{4}", re.I),
    "press": re.compile(r"\b(?:Associated Press|United Press International|Reuters|Getty Images|UPI|AP Photo)\b", re.I),
    "permission": re.compile(r"\b(?:used with permission|reproduced (?:by|with) permission|permission to (?:reproduce|publish))\b", re.I),
}
NARA = "https://www.archives.gov/research/motion-pictures/permissions"
NASA = "https://www.nasa.gov/nasa-brand-center/images-and-media/"
DVIDS = "https://www.dvidshub.net/about/copyright"


def page_flags(pages):
    """Flag search hits without republishing text or deciding legal status."""
    flags = {}
    for name, pattern in SIGNALS.items():
        hits = [i for i, page in enumerate(pages, 1) if pattern.search(page["text"])]
        if hits:
            flags[name] = hits
    return flags


def classify(agency, flags):
    if "photo_limit" in flags:
        return "photo-redistribution-warning"
    if "photo_credit" in flags:
        return "third-party-photo-credit"
    if agency == "Local Law Enforcement":
        return "local-authority-review"
    if flags:
        return "possible-third-party"
    if agency in ("FBI", "National Archives and Records Administration"):
        return "mixed-origin-review"
    if agency == "NASA":
        return "nasa-credit-review"
    return "issuer-review"


def check_audit(files, evidence):
    rows = [[key, *value] for key, value in files.items()]
    encoded = json.dumps(sorted(rows), ensure_ascii=False, separators=(",", ":")).encode()
    require(len(rows) == evidence["unique_files"], "Drive file count differs from audit")
    require(sum(row[2] for row in rows) == evidence["bytes"], "Drive volume differs from audit")
    require(hashlib.sha256(encoded).hexdigest() == evidence["inventory_sha256"],
            "Mirror metadata differs from the dated Drive audit")


def build():
    pages = json.loads((ROOT / "web/pdf-index.js").read_text(encoding="utf-8")
                       .removeprefix("window.PDF_PAGES = ").strip().removesuffix(";"))
    flags = {digest: page_flags(group) for digest, group in pages.items()}
    audit = read(AUDIT)
    media, records, physical = {}, [], {}
    refs = defaultdict(list)
    featured = read(DATA / "featured.json")
    photos = {(s["snapshot"], s["record_id"]): s["preview"]
              for s in featured["slides"] + featured["record_previews"]}
    posters = read(ROOT / "img/video/posters.json")
    thumbnails = read(ROOT / "img/documents/pages.json")
    for source in sorted(snapshots()):
        day = source.stem
        inventory = read(DATA / "mirror" / source.name)["files"]
        for row in read(source)["documents"]:
            filename = Path(row["download_path"]).name
            copy = inventory[filename]
            drive_id = copy["url"].split("/d/")[1].split("/")[0]
            digest, kind = copy["sha256"], row["document_kind"]
            if day in audit["snapshots"]:
                entry = [filename, copy["bytes"], digest, day]
                require(physical.setdefault(drive_id, entry)[:3] == entry[:3],
                        "Conflicting versions for a single Drive ID")
            markers = flags[digest] if kind == "pdf" else {}
            agency = row["agency"]
            item = {"snapshot": day, "id": row["id"], "agency": agency, "kind": kind,
                    "source": row["detail_url"], "file": filename, "sha256": digest,
                    "review": classify(agency, markers)}
            if kind == "pdf":
                item["page_signals"] = markers
            if agency == "NASA":
                item["guidance"] = NASA
            elif kind in ("video", "audio"):
                item["guidance"] = DVIDS
            else:
                item["guidance"] = NARA
            records.append(item)
            key = day + "/" + row["id"]
            if kind == "pdf" and drive_id in thumbnails:
                refs["img/documents/" + drive_id + ".webp"].append(key)
            video = row.get("dvids_video_id")
            if kind == "video" and video in posters:
                refs["img/video/" + video + ".jpg"].append(key)
            if (day, row["id"]) in photos:
                refs[photos[day, row["id"]]].append(key)
            if filename == "nasa-uap-vm5-apollo-12-1969.jpg":
                refs["img/" + filename].append(key)
    check_audit(physical, audit)
    for name, ids in refs.items():
        media[name] = {"basis": "review-source-record", "records": sorted(ids)}
        if name.startswith("img/video/"):
            media[name]["source"] = posters[Path(name).stem]["source"]
    for path, info in read(DATA / "artwork.json").items():
        require(path not in media, "Ambiguous media attribution: " + path)
        media[path] = info
    extensions = {".jpg", ".jpeg", ".webp", ".png", ".gif", ".svg", ".avif", ".mp4",
                  ".pdf", ".webm", ".woff", ".woff2", ".ttf", ".otf", ".zip", ".ico"}
    actual = {p.relative_to(ROOT).as_posix() for p in ROOT.rglob("*")
              if not {".git", "node_modules", ".local", ".venv", "war_gov_ufo_asset_archive"}
              .intersection(p.relative_to(ROOT).parts) and p.suffix.lower() in extensions and p.is_file()}
    require(actual == set(media), "Missing or unreviewed assets: " + str(sorted(actual ^ set(media))[:10]))
    for name, entry in media.items():
        path = ROOT / name
        require(not path.is_symlink() and path.resolve().is_relative_to(ROOT), "Invalid media path")
        entry["sha256"] = sha256(path)
    return {"schema": 1, "terms": "LICENSE.md", "guide": "docs/rights.md",
            "records": records, "media": media,
            "notices": {k: sha256(ROOT / k) for k in ("LICENSE.md", "img/CREDITS.md", "docs/rights.md", "data/artwork.json", AUDIT.relative_to(ROOT).as_posix())}}


def queue(records):
    from urllib.parse import quote
    lines = ["# Priority review by record", "",
             "[Review guide](rights.md) · [All records](../data/rights.json)", "",
             "Open the record, then check the source document. For each PDF, numbers refer to PDF pages. "
             "Local authority records require an issuer check even without text hits. Shared files appear under both dates.", "",
             "| Snapshot | Record | Review | Page signals |", "| --- | --- | --- | --- |"]
    for row in records:
        signals = row.get("page_signals", {})
        if not signals and row["review"] != "local-authority-review":
            continue
        url = ("https://bormaxi8080.github.io/dow-ufo-archive/?snapshot=" + row["snapshot"]
               + "&record=" + quote(row["id"], safe=""))
        pages = ", ".join(key + " " + ", ".join(map(str, hits)) for key, hits in signals.items())
        lines.append("| {} | [{}]({}) | {} | {} |".format(
            row["snapshot"], row["id"].replace("|", "&#124;"), url,
            row["review"], pages or "Check issuer"))
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="Update after reviewing source evidence")
    result = build()
    # Only flagged rows and local authorities need extra display copy in the offline viewer.
    alerts = {r["snapshot"] + "/" + r["id"]: [r["review"], r.get("page_signals", {})]
              for r in result["records"] if r.get("page_signals") or r["review"] == "local-authority-review"}
    js = ROOT / "web/rights.js"
    payload = "window.ARCHIVE_RIGHTS = " + json.dumps(alerts, sort_keys=True) + ";\n"
    report = ROOT / "docs/review-queue.md"
    if parser.parse_args().write:
        report.write_text(queue(result["records"]), encoding="utf-8")
        js.write_text(payload, encoding="utf-8")
        REGISTRY.write_text(json.dumps(result, ensure_ascii=False, sort_keys=True, indent=2) + "\n", encoding="utf-8")
    else:
        require(report.read_text(encoding="utf-8") == queue(result["records"]), "Review queue is stale")
        require(js.read_text(encoding="utf-8") == payload, "Offline rights alerts are stale")
        require(result == read(REGISTRY), "Rights inventory changed. Review docs/rights.md before updating.")
    print(len(result["records"]), "snapshot rows /", len(result["media"]), "media files verified")
