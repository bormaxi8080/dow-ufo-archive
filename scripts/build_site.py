"""Build an offline, dependency-free index from the versioned data and guide."""
import argparse
import json
import re

from catalogue import search_metadata
from updates import outputs
from export_csv import FIELDS, project
from validate_snapshot import DATA, ROOT, inventory, read, require, sha256, snapshots, valid_url


def sources():
    items = []
    for line in (ROOT / "docs/sources.md").read_text(encoding="utf-8").splitlines():
        if line.startswith("## "):
            group = line[3:]
        if line.startswith("| ["):
            _, label, note, _ = line.split("|")
            line, note = label, note.strip()
        elif line.startswith("- ["):
            note = line.rsplit(")", 1)[1].strip()
            note = note[:1].upper() + note[1:]
        else:
            continue
        for name, url in re.findall(r"\[([^]]+)\]\((https://[^)]+)\)", line):
            require(valid_url(url), "Invalid research source")
            items.append({"group": group, "name": name, "url": url, "note": note})
    return items


def featured(entries, config=None, root=ROOT):
    """Validate curated previews against the versioned mirror and resolve catalogue metadata."""
    cfg = read(DATA / "featured.json") if config is None else config
    require(isinstance(cfg, dict), "Invalid featured configuration")
    interval, transition = cfg.get("interval_ms"), cfg.get("transition_ms")
    require(type(interval) is int and 5000 <= interval <= 30000, "Invalid featured interval")
    require(type(transition) is int and 0 <= transition <= 1000, "Invalid featured transition")
    slides = cfg.get("slides")
    require(isinstance(slides, list) and 5 <= len(slides) <= 10, "Expected 5–10 featured slides")
    extra = cfg.get("record_previews", [])
    require(isinstance(extra, list), "Invalid record previews")
    captures = {entry["info"]["date"]: entry for entry in entries}
    seen_records, seen_paths, enriched = set(), set(), []
    for slide in slides + extra:
        require(isinstance(slide, dict), "Invalid featured slide")
        date, record_id, preview = (slide.get(k) for k in ("snapshot", "record_id", "preview"))
        require(all(isinstance(v, str) and v for v in (date, record_id, preview)), "Missing featured fields")
        key = (date, record_id)
        require(key not in seen_records and preview not in seen_paths, "Duplicate featured slide or preview")
        seen_records.add(key)
        seen_paths.add(preview)
        require(date in captures, "Featured snapshot not found: " + date)
        capture = captures[date]
        row = next((r for r in capture["rows"] if r["id"] == record_id), None)
        require(row is not None and row["document_kind"] == "image", "Featured record is not an image: " + record_id)
        original = row["download_path"].split("/")[-1]
        copy = capture["files"].get(original)
        require(copy is not None and copy["sha256"] == slide.get("source_sha256"),
                "Featured source SHA-256 mismatch: " + record_id)
        require(re.fullmatch(r"img/featured/[a-z0-9-]+\.webp", preview) is not None,
                "Unsafe featured preview path")
        path = root / preview
        require(path.is_file() and path.resolve().is_relative_to(root.resolve()), "Missing featured preview: " + preview)
        with path.open("rb") as file:
            header = file.read(12)
        require(header[:4] == b"RIFF" and header[8:] == b"WEBP", "Invalid WebP preview: " + preview)
        require(sha256(path) == slide.get("preview_sha256"), "Featured preview SHA-256 mismatch: " + preview)
        require(all(type(slide.get(k)) is int and 0 < slide[k] <= 1200 for k in ("width", "height")),
                "Invalid featured preview dimensions")
        enriched.append({**slide, "title": row["title"], "agency": row["agency"],
                         "alt": row["title"] + " — archive image"})
    return {"interval_ms": interval, "transition_ms": transition,
            "slides": enriched[:len(slides)], "record_previews": enriched[len(slides):]}


def video_posters(entries, root=ROOT):
    """Keep DVIDS poster provenance separate from the attachment mirror."""
    folder = root / "img/video"
    posters = read(folder / "posters.json")
    ids = {row["dvids_video_id"] for entry in entries for row in entry["rows"]
           if row["document_kind"] == "video"}
    require(isinstance(posters, dict), "Invalid poster index")
    paths = {}
    for key, item in posters.items():
        require(re.fullmatch(r"[0-9]+", key) and key in ids, "Unknown DVIDS video: " + key)
        source = r"https://d1ldvf68ux039x\.cloudfront\.net/thumbs/frames/video/[0-9]+/" + key
        require(isinstance(item, dict) and re.fullmatch(
            source + r"/[A-Za-z0-9_.-]+/[0-9x_q]+\.jpg", item.get("source", "")),
            "Invalid poster source: " + key)
        path = folder / (key + ".jpg")
        require(path.is_file() and path.resolve().is_relative_to(folder.resolve()) and
                sha256(path) == item.get("sha256"), "Missing or changed video poster: " + key)
        paths[key] = path.relative_to(root).as_posix()
    return paths


def document_pages(entries, root=ROOT):
    """Only accept thumbnails belonging to indexed PDF attachments."""
    folder = root / "img/documents"
    pages = read(folder / "pages.json")
    ids = set()
    for entry in entries:
        for row in entry["rows"]:
            if row["document_kind"] != "pdf":
                continue
            copy = entry["files"].get(row["download_path"].split("/")[-1])
            if copy:
                match = re.match(r"https://drive\.google\.com/file/d/([\w-]+)/view", copy["url"])
                if match:
                    ids.add(match[1])
    require(isinstance(pages, dict), "Invalid document preview index")
    paths = {}
    for key, digest in pages.items():
        require(key in ids, "Unknown document preview: " + key)
        path = folder / (key + ".webp")
        require(path.is_file() and path.resolve().is_relative_to(folder.resolve()) and
                sha256(path) == digest, "Missing or changed document preview: " + key)
        paths[key] = path.relative_to(root).as_posix()
    return paths


def build():
    entries = []
    manifest = [inventory(path) for path in snapshots()]
    require(read(DATA / "snapshots.json") == manifest, "Validate the manifest before building")
    for info in manifest:
        records = read(DATA / info["json"])["documents"]
        entries.append({"info": info, "rows": [project(row) for row in records],
                        "files": read(DATA / info["mirror"])["files"],
                        **search_metadata(records, info["date"])})
    payload = {"snapshots": entries, "sources": sources(), "fields": FIELDS,
               "featured": featured(entries), "posters": video_posters(entries), "pages": document_pages(entries)}
    return "window.ARCHIVE = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    for name, content in {"web/data.js": build(), **outputs()}.items():
        path = ROOT / name
        if args.check:
            require(path.is_file() and path.read_text(encoding="utf-8") == content, "Regenerate " + name)
        else:
            path.parent.mkdir(exist_ok=True)
            path.write_text(content, encoding="utf-8")
