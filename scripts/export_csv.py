"""Export one row per source ID. Supports agency, kind and full-text filters."""
import argparse
import csv
import io
from pathlib import Path
import sys

from validate_snapshot import read, snapshots, validate

FIELDS = ("id", "agency", "document_kind", "release_date", "incident_date",
          "incident_location", "title", "summary", "detail_url", "download_url",
          "download_path", "download_bytes", "dvids_video_id")


def project(record):
    row = {field: record.get(field) for field in FIELDS}
    row["summary"] = (record.get("description") or "").strip() or (
        record["raw_record"].get("Description Blurb") or "")
    return row


def cell(value):
    if not isinstance(value, str):
        return value
    text = " ".join(value.split())
    return "'" + text if text.startswith(("=", "+", "-", "@")) else text


def export(rows):
    buf = io.StringIO(newline="")
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(FIELDS)
    for row in rows:
        writer.writerow(cell(row[k]) for k in FIELDS)
    return buf.getvalue()


def select(data, agency=None, kind=None, query=""):
    validate(data)
    terms = query.lower().split()
    for record in data["documents"]:
        row = project(record)
        if agency and row["agency"] != agency:
            continue
        if kind and row["document_kind"] != kind:
            continue
        text = " ".join(str(v) for v in row.values() if v is not None).lower()
        if all(term in text for term in terms):
            yield row


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path, nargs="?", default=snapshots()[0])
    parser.add_argument("--agency")
    parser.add_argument("--kind", choices=("image", "video", "audio", "pdf"))
    parser.add_argument("--query", default="")
    args = parser.parse_args()
    rows = select(read(args.snapshot), args.agency, args.kind, args.query)
    sys.stdout.buffer.write(export(rows).encode("utf-8"))
