"""Derived data for one capture. All identifiers stay scoped to that capture."""
from collections import defaultdict
from datetime import date
import re


def virin(record):
    return (record.get("virin") or record["raw_record"].get("Image VIRIN") or "").strip()


def calendar_day(value, end_year):
    """Expand two-digit years into the century ending in end_year."""
    month, day, year = value.split("/")
    full = int(year)
    if len(year) == 2:
        full = end_year - (end_year - full) % 100
    return date(full, int(month), int(day)).isoformat()


def incident_span(value, snapshot):
    """Inclusive bounds at the source precision. Never assign a day to an undated row."""
    value = value.strip()
    match = re.fullmatch(r"(?:(?:Early|Mid|Late)\s+)?((?:19|20)\d\d)(s|[-–]\d{4})?", value, re.I)
    if match:
        year, suffix = match.groups()
        end = year if not suffix else str(int(year) + 9) if suffix.lower() == "s" else suffix[1:]
        return [year + "-01-01", end + "-12-31"] if year <= end else None
    if not re.fullmatch(r"\d{1,2}/\d{1,2}/(?:\d{2}|\d{4})(?:[-–]\d{1,2}/\d{1,2}/(?:\d{2}|\d{4}))?", value):
        return None
    try:
        days = [calendar_day(day, int(snapshot[:4])) for day in re.split("[-–]", value)]
    except ValueError:
        return None
    return [days[0], days[-1]] if days[0] <= days[-1] else None


def related_records(records):
    """Resolve explicit references only within this capture, in both directions."""
    aliases = defaultdict(set)
    downloads = defaultdict(set)
    files = defaultdict(list)
    edges = defaultdict(dict)
    for row in records:
        key = row["id"]
        title = row["title"].casefold()
        aliases[title].add(key)
        aliases[key.casefold()].add(key)
        code = title.partition(",")[0]
        if re.fullmatch(r"[\w-]+-uap-(?:pr|d)\d+[a-z]?", code):
            aliases[code].add(key)
        downloads[row["download_url"]].add(key)
        files[row["download_path"]].append(key)

    def connect(a, b, reason):
        if a != b:
            edges[a][b] = reason
            edges[b][a] = reason

    for row in records:
        for field in ("PDF Pairing", "Video Pairing"):
            for token in (row["raw_record"].get(field) or "").split("|"):
                name = token.strip().casefold()
                if not name:
                    continue
                if re.fullmatch(r"pr-\d+[a-z]?", name) and row["id"].upper().startswith("DOW-UAP-"):
                    name = "dow-uap-pr" + name[3:]
                matches = aliases.get(name, set())
                if len(matches) == 1:
                    connect(row["id"], next(iter(matches)), "Source pairing")
    for row in records:
        matches = downloads.get(row.get("related_document_url"), set())
        if len(matches) == 1:
            connect(row["id"], next(iter(matches)), "Linked document")
    for keys in files.values():
        for i, key in enumerate(keys):
            for other in keys[i+1:]:
                connect(key, other, "Same file")
    return dict(edges)


def search_metadata(records, snapshot):
    return {
        "virins": {r["id"]: virin(r) for r in records if virin(r)},
        "incidents": {r["id"]: span for r in records
                      if (span := incident_span(r["incident_date"], snapshot))},
        "related": related_records(records),
    }
