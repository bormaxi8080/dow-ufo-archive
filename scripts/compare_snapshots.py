"""Compare two public captures by record ID, with optional mirror evidence."""
import argparse
import csv
import io
import json
from collections import defaultdict
from pathlib import Path

from export_csv import cell
from validate_snapshot import read, validate

# Ignore crawl timing, pagination and run-state differences.
FIELDS = ("title", "agency", "document_kind", "release_date", "incident_date",
          "incident_location", "description", "raw_record", "detail_url",
          "download_url", "download_path", "media_page_url", "dvids_video_id",
          "related_document_url", "download_bytes")


def rename_candidates(left, right, old_files, new_files):
    """Flag possible ID changes. Never merge records that share an attachment."""
    def index(records, files):
        matches = defaultdict(list)
        hashes = {}
        for key, row in records.items():
            name = Path(row["download_path"]).name
            digest = (files or {}).get(name, {}).get("sha256")
            if digest:
                hashes[key] = digest
                matches["sha256", digest].append(key)
            matches["download_url", row["download_url"]].append(key)
        return matches, hashes

    old, old_hashes = index(left, old_files)
    new, new_hashes = index(right, new_files)
    candidates = []
    for identity, old_ids in old.items():
        new_ids = new.get(identity, [])
        if len(old_ids) != 1 or len(new_ids) != 1:
            continue
        a, b = old_ids[0], new_ids[0]
        if a in right or b in left or left[a]["document_kind"] != right[b]["document_kind"]:
            continue
        # A URL cannot override conflicting hashes or claim a record already
        # accounted for by its hash elsewhere in a partially indexed mirror.
        if identity[0] == "download_url":
            if (a in old_hashes and b in new_hashes
                    or ("sha256", old_hashes.get(a)) in new
                    or ("sha256", new_hashes.get(b)) in old):
                continue
        sizes = {r["download_bytes"] for r in (left[a], right[b]) if r.get("download_bytes") is not None}
        if len(sizes) <= 1:
            candidates.append({"old_id": a, "new_id": b, "matched_by": identity[0]})
    return sorted(candidates, key=lambda item: item["old_id"])


def compare(before, after, old_files=None, new_files=None):
    left_assets, right_assets = validate(before), validate(after)
    left, right = ({r["id"]: r for r in snap["documents"]} for snap in (before, after))
    changes = []
    for key in sorted(left.keys() & right.keys()):
        a, b = left[key], right[key]
        fields = [k for k in FIELDS if a.get(k) != b.get(k)]
        if "raw_record" in fields:
            fields.remove("raw_record")
            x, y = a["raw_record"], b["raw_record"]
            fields.extend(f"raw_record.{k}" for k in sorted(x.keys() | y.keys())
                          if k not in x or k not in y or x[k] != y[k])
        if fields:
            changes.append({"id": key, "fields": fields})

    report = {
        "from": before["metadata"]["snapshot_date"],
        "to": after["metadata"]["snapshot_date"],
        "added_ids": sorted(right.keys() - left.keys()),
        "removed_ids": sorted(left.keys() - right.keys()),
        "changed_records": changes,
        "rename_candidates": rename_candidates(left, right, old_files, new_files),
        "added_paths": sorted(right_assets.keys() - left_assets.keys()),
        "removed_paths": sorted(left_assets.keys() - right_assets.keys()),
        "file_comparison": None,
    }
    if old_files is not None and new_files is not None:
        for files, assets in ((old_files, left_assets), (new_files, right_assets)):
            if not files.keys() <= assets.keys():
                raise ValueError("Mirror file absent from the supplied catalogue")
        common = sorted(old_files.keys() & new_files.keys())
        report["file_comparison"] = {
            "matched_paths": len(common),
            "different_hashes": [k for k in common
                                 if old_files[k]["sha256"] != new_files[k]["sha256"]],
            "newly_indexed": sorted(new_files.keys() - old_files.keys()),
            "no_longer_indexed": sorted(old_files.keys() - new_files.keys()),
        }
    return report


def change_rows(report, before, after):
    """One row per affected ID, including confirmed attachment changes."""
    left, right = ({r["id"]: r for r in s["documents"]} for s in (before, after))
    changed = {row["id"]: list(row["fields"]) for row in report["changed_records"]}
    hashes = set((report["file_comparison"] or {}).get("different_hashes", []))
    for key in sorted(left.keys() & right.keys()):
        name = Path(right[key]["download_path"]).name
        if name in hashes and name == Path(left[key]["download_path"]).name:
            changed.setdefault(key, []).append("mirror.sha256")
    for status, keys in [("Added", report["added_ids"]), ("Modified", sorted(changed)),
                         ("Removed", report["removed_ids"])]:
        for key in keys:
            record = (left if status == "Removed" else right)[key]
            yield {"status": status, "id": key, "title": record["title"],
                   "fields": changed.get(key, [])}


def change_csv(report, before, after):
    output = io.StringIO(newline="")
    writer = csv.writer(output, lineterminator="\n")
    writer.writerow(["from", "to", "status", "id", "title", "fields"])
    for row in change_rows(report, before, after):
        writer.writerow(cell(v) for v in (report["from"], report["to"], row["status"],
                                         row["id"], row["title"], ", ".join(row["fields"])))
    return output.getvalue()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("after", type=Path)
    parser.add_argument("--mirrors", type=Path, nargs=2, metavar=("OLD", "NEW"))
    parser.add_argument("--format", choices=["json", "csv"], default="json")
    args = parser.parse_args()
    mirrors = [read(p)["files"] for p in args.mirrors] if args.mirrors else []
    before, after = read(args.before), read(args.after)
    report = compare(before, after, *mirrors)
    if args.format == "csv":
        print(change_csv(report, before, after), end="")
    else:
        print(json.dumps(report, ensure_ascii=False, indent=2))
