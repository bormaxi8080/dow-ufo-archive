"""Generate history and Atom using only reviewed, validated snapshots."""
import json
from datetime import datetime, timezone
from urllib.parse import urlencode
from xml.etree import ElementTree as ET

from compare_snapshots import change_rows, compare
from validate_snapshot import DATA, read, snapshots

SITE = "https://bormaxi8080.github.io/dow-ufo-archive/"


def history(captures):
    """Use the same record and hash comparisons as the command line."""
    result = {}
    for index, (new, new_files) in enumerate(captures):
        comparisons = {}
        for old, old_files in captures[index + 1:]:
            report = compare(old, new, old_files, new_files)
            comparisons[report["from"]] = list(change_rows(report, old, new))
        result[new["metadata"]["snapshot_date"]] = comparisons
    return result


def timestamp(meta):
    stamp = meta.get("snapshot_completed_at") or meta.get("snapshot_created_at")
    if not stamp:
        return meta["snapshot_date"] + "T00:00:00Z"
    value = datetime.fromisoformat(stamp.replace("Z", "+00:00"))
    if value.tzinfo is None:
        raise ValueError("Expected a timezone in snapshot metadata")
    return value.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def atom(captures, changes):
    """Stable per-ID entries point to the last edition with a reviewed change."""
    feed = ET.Element("feed", xmlns="http://www.w3.org/2005/Atom")
    ET.SubElement(feed, "title").text = "UFO / UAP Archive · Reviewed records"
    ET.SubElement(feed, "id").text = SITE + "feed.xml"
    ET.SubElement(feed, "link", href=SITE + "feed.xml", rel="self")
    ET.SubElement(feed, "link", href=SITE + "#updates", rel="alternate")
    ET.SubElement(feed, "updated").text = timestamp(captures[0][0]["metadata"])
    ET.SubElement(ET.SubElement(feed, "author"), "name").text = "OSINTech"
    entries = {}
    previous = None
    for snapshot, _ in reversed(captures):
        meta = snapshot["metadata"]
        date, stamp = meta["snapshot_date"], timestamp(meta)
        changed = {r["id"] for r in changes[date].get(previous, [])}
        for row in snapshot["documents"]:
            key = row["id"]
            if key in entries and key not in changed:
                continue
            first = entries[key][0] if key in entries else stamp
            entries[key] = (first, stamp, date, row)
        previous = date
    for key, (first, stamp, date, row) in sorted(entries.items(), key=lambda x: x[1][1], reverse=True):
        item = ET.SubElement(feed, "entry")
        ET.SubElement(item, "id").text = SITE + "?" + urlencode({"record": key})
        ET.SubElement(item, "title").text = row["title"]
        ET.SubElement(item, "link", href=SITE + "?" + urlencode({"snapshot": date, "record": key}))
        ET.SubElement(item, "published").text = first
        ET.SubElement(item, "updated").text = stamp
        ET.SubElement(item, "summary").text = (
            f'{row["agency"]} · {row["document_kind"].upper()} · Released {row["release_date"]} · Snapshot {date}')
    ET.indent(feed)
    return ET.tostring(feed, encoding="unicode", xml_declaration=True) + "\n"


def outputs():
    captures = [(read(p), read(DATA / "mirror" / p.name)["files"]) for p in snapshots()]
    changes = history(captures)
    script = "window.ARCHIVE_HISTORY = " + json.dumps(changes, ensure_ascii=False) + ";\n"
    script += "window.ARCHIVE_CHECK = " + json.dumps(read(DATA / "monitor.json")) + ";\n"
    return {"web/history.js": script, "feed.xml": atom(captures, changes)}
