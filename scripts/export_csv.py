"""Search and export one row per source ID. See --help for available filters."""
import argparse
import csv
import io
import re
from datetime import date
from pathlib import Path
import sys

from catalogue import calendar_day, search_metadata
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


SEARCH_FIELDS = ("all", "title", "summary", "id", "virin", "dvids")


def search_terms(query):
    parts = re.findall(r'"([^"]+)"|([^\s"]+)', query.lower().replace("“", '"').replace("”", '"'))
    return [" ".join((phrase or word).split()) for phrase, word in parts if (phrase or word).strip()]


def select(data, agency=None, kind=None, query="", *, field="all", location=None,
           date_field="incident", start=None, end=None, related=False):
    validate(data)
    terms = search_terms(query)
    records = data["documents"]
    meta = search_metadata(records, data["metadata"]["snapshot_date"])
    for record in records:
        row = project(record)
        if agency and row["agency"] != agency:
            continue
        if kind and row["document_kind"] != kind:
            continue
        if related and row["id"] not in meta["related"]:
            continue
        place = row["incident_location"]
        if not place or place == "N/A":
            place = "Unknown"
        if location and location.lower() != place.lower():
            continue
        if start or end:
            if date_field == "release":
                day = calendar_day(row["release_date"], 2099)
                span = [day, day]
            else:
                span = meta["incidents"].get(row["id"])
            if not span or (start and span[1] < start) or (end and span[0] > end):
                continue
        virin = meta["virins"].get(row["id"])
        if field == "all":
            values = [*row.values(), virin]
        elif field == "virin":
            values = [virin]
        else:
            values = [row["dvids_video_id" if field == "dvids" else field]]
        # A quoted phrase must occur inside a single field.
        text = "\n".join(" ".join(str(v).lower().split()) for v in values if v is not None)
        if all(term in text for term in terms):
            yield row


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path, nargs="?", default=snapshots()[0])
    parser.add_argument("--agency")
    parser.add_argument("--kind", choices=("image", "video", "audio", "pdf"))
    parser.add_argument("--query", default="", help='Match all words. Use double quotes for a phrase.')
    parser.add_argument("--field", choices=SEARCH_FIELDS, default="all")
    parser.add_argument("--location", help="Exact incident location or Unknown")
    parser.add_argument("--date-field", choices=("incident", "release"), default="incident")
    parser.add_argument("--from-date", type=date.fromisoformat, metavar="YYYY-MM-DD")
    parser.add_argument("--to-date", type=date.fromisoformat, metavar="YYYY-MM-DD")
    parser.add_argument("--related", action="store_true", help="Only records with catalogue links")
    args = parser.parse_args()
    if args.from_date and args.to_date and args.from_date > args.to_date:
        parser.error("--from-date must not be later than --to-date")
    rows = select(read(args.snapshot), args.agency, args.kind, args.query,
                  field=args.field, location=args.location, date_field=args.date_field,
                  start=args.from_date and args.from_date.isoformat(),
                  end=args.to_date and args.to_date.isoformat(), related=args.related)
    sys.stdout.buffer.write(export(rows).encode("utf-8"))
