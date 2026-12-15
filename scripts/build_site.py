"""Build an offline, dependency-free index from the versioned data and guide."""
import argparse
import json
import re

from export_csv import FIELDS, project
from validate_snapshot import DATA, ROOT, inventory, read, require, snapshots, valid_url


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


def build():
    entries = []
    manifest = [inventory(path) for path in snapshots()]
    require(read(DATA / "snapshots.json") == manifest, "Validate the manifest before building")
    for info in manifest:
        rows = [project(row) for row in read(DATA / info["json"])["documents"]]
        entries.append({"info": info, "rows": rows, "files": read(DATA / info["mirror"])["files"]})
    payload = {"snapshots": entries, "sources": sources(), "fields": FIELDS}
    return "window.ARCHIVE = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    path = ROOT / "web/data.js"
    output = build()
    if args.check:
        require(path.read_text(encoding="utf-8") == output, "Regenerate web/data.js")
    else:
        path.parent.mkdir(exist_ok=True)
        path.write_text(output, encoding="utf-8")
