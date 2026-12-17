"""Check the publisher and reviewed links. Write reports only, never a snapshot."""
import argparse
import csv
import hashlib
import html
import io
import json
import os
import re
import subprocess
import tempfile
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from export_csv import cell
from validate_snapshot import DATA, read, snapshots, validate

CATALOGUE = "https://www.war.gov/Portals/1/Interactive/2026/UFO/uap-data.csv"
ORIGINS = {"www.war.gov", "d34w7g4gy10iej.cloudfront.net"}
REQUIRED = {"Title", "Type", "Agency", "Release Date", "Incident Date", "Incident Location",
            "Description Blurb", "DVIDS Video ID", "PDF | Image Link"}


def clean(text):
    return " ".join(text.split())


def publisher_diff(documents, body):
    """The publisher CSV has no archive ID. Treat title matches as candidates only."""
    try:
        text = body.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = body.decode("cp1252")
    reader = csv.reader(io.StringIO(text, newline=""), strict=True)
    header = [clean(v) for v in next(reader, [])]
    named = [v for v in header if v]
    if not REQUIRED.issubset(header) or len(set(named)) != len(named):
        raise ValueError("Unexpected CSV columns")
    old = {clean(r["title"]): r for r in documents}
    if len(old) != len(documents):
        raise ValueError("Ambiguous snapshot titles")
    new = {}
    for values in reader:
        if not any(v.strip() for v in values):
            continue
        if len(values) != len(header):
            raise ValueError("Incomplete CSV row")
        row = {k: clean(v) for k, v in zip(header, values) if k}
        title = row["Title"]
        if not title or title in new or not row["Type"] or not row["Agency"]:
            raise ValueError("Missing or ambiguous source record")
        new[title] = row
    if not new or len(new) < len(old) * .8 or len(new.keys() & old.keys()) < len(old) * .7:
        raise ValueError("Possible truncated or incompatible catalogue")
    changes = []
    for title in sorted(old.keys() | new.keys()):
        if title not in new:
            status, fields = "Removed", []
        elif title not in old:
            status, fields = "Added", []
        else:
            raw = old[title]["raw_record"]
            fields = sorted(k for k in set(raw) | set(new[title])
                            if k and clean(raw.get(k) or "") != new[title].get(k, ""))
            if not fields:
                continue
            status = "Modified"
        changes.append({"status": status, "id": old.get(title, {}).get("id", ""),
                        "title": title, "fields": fields})
    return len(new), changes


def request(url, partial=False):
    """Use the host trust store and bound response size, duration and redirects."""
    with tempfile.TemporaryDirectory() as folder:
        target = Path(folder) / "response"
        command = ["curl", "-q", "-sL", "--proto", "=https", "--max-redirs", "4",
                   "--connect-timeout", "6", "--max-time", "15",
                   "--max-filesize", "65536" if partial else "12582912",
                   "-o", str(target), "-w", "%{http_code}\n%{url_effective}"]
        if partial:
            command.extend(["--range", "0-511"])
        response = subprocess.run(command + ["--", url], capture_output=True, text=True)
        if response.returncode:
            return 0, "", b""
        code, final = response.stdout.split("\n", 1)
        return int(code), final, target.read_bytes() if target.exists() else b""


def source_check(documents, url=CATALOGUE):
    code, _, body = request(url)
    result = {"http": code, "state": "unavailable"}
    if code != 200:
        return result, None
    try:
        count, changes = publisher_diff(documents, body)
    except (ValueError, csv.Error) as exc:
        result.update(state="invalid", reason=str(exc))
        return result, None
    totals = Counter(item["status"] for item in changes)
    result.update(state="checked", records=count,
                  **{k.lower(): totals[k] for k in ["Added", "Modified", "Removed"]})
    if url != CATALOGUE:
        result.update(provider="PURSUE UFO Tracker", sha256=hashlib.sha256(body).hexdigest())
    return result, changes


def secondary_check(documents, baseline):
    """Use only a dated, public CSV copy for leads if the publisher is unavailable."""
    repo = "SeeingBlue/uap-corpus-viewer"
    code, _, body = request(f"https://api.github.com/repos/{repo}/git/trees/main?recursive=1")
    if code != 200:
        return {"state": "unavailable", "http": code}, None
    try:
        tree = json.loads(body)
        revision = tree["sha"]
        if tree.get("truncated") or not re.fullmatch("[a-f0-9]{40}", revision):
            raise ValueError("Incomplete listing")
        dates = [m[1] for item in tree["tree"] if item.get("type") == "blob"
                 and (m := re.fullmatch(r"snapshots/(\d{4}-\d\d-\d\d)/uap-data\.csv", item["path"]))]
        date = max(dates)
        if date <= baseline:
            return {"state": "stale", "date": date}, None
        path = f"{repo}/{revision}/snapshots/{date}/uap-data.csv"
        code, _, data = request("https://raw.githubusercontent.com/" + path)
        if code != 200:
            return {"state": "unavailable", "http": code}, None
        count, changes = publisher_diff(documents, data)
    except (ValueError, KeyError, TypeError, csv.Error):
        return {"state": "invalid"}, None
    totals = Counter(item["status"] for item in changes)
    return {"state": "checked", "date": date, "revision": revision, "records": count,
            "sha256": hashlib.sha256(data).hexdigest(),
            **{k.lower(): totals[k] for k in ["Added", "Modified", "Removed"]}}, changes


def probe(url, drive, name):
    if not url:
        return "unindexed", None
    parsed = urlsplit(url)
    hosts = {"drive.google.com"} if drive else ORIGINS
    if parsed.scheme != "https" or parsed.netloc not in hosts:
        return "unverified", None
    code, final, body = request(url, partial=not drive)
    if code in (404, 410):
        return "missing", code
    if code in (401, 403, 429) or urlsplit(final).hostname == "accounts.google.com":
        return "restricted", code
    if code not in (200, 206) or not body:
        return "unverified", code
    if drive:
        # A sign-in page or a generic HTML error is not a public file viewer.
        title = re.search(r"<title>(.*?)</title>", body.decode("utf-8", errors="replace"), re.I)
        if (urlsplit(final).hostname != "drive.google.com" or not title or
                not html.unescape(title[1]).startswith(name + " - Google") or b"Request access" in body):
            return "unverified", code
    elif not (body.startswith((b"%PDF-", b"\xff\xd8\xff", b"\x89PNG")) or body[4:8] == b"ftyp"):
        return "unverified", code
    return "reachable", code


def link_report(documents, files):
    names = {Path(r["download_path"]).name: r["download_url"] for r in documents}
    tasks = [(name, origin, url) for name, original in sorted(names.items())
             for origin, url in [("original", original), ("drive", files.get(name, {}).get("url"))]]

    def check(task):
        name, origin, url = task
        status, code = probe(url, origin == "drive", name)
        return {"file": name, "origin": origin, "status": status, "http": code}

    with ThreadPoolExecutor(max_workers=4) as pool:
        details = list(pool.map(check, tasks))
    totals = {origin: dict(Counter(r["status"] for r in details if r["origin"] == origin))
              for origin in ["original", "drive"]}
    return totals, details


def save(folder, name, data):
    (folder / name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path(".local/monitor"))
    args = parser.parse_args()
    path = snapshots()[0]
    snapshot = read(path)
    validate(snapshot)
    documents = snapshot["documents"]
    files = read(DATA / "mirror" / path.name)["files"]
    source, changes = source_check(documents)
    if changes is None:
        secondary, changes = secondary_check(documents, path.stem)
        if changes is None:
            secondary, changes = source_check(documents, "https://pursueufotracker.com/data/uap-data.csv")
        source["secondary"] = secondary
    summary, links = link_report(documents, files)
    report = {"snapshot": path.stem, "checked": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
              "run": os.getenv("GITHUB_RUN_ID"), "source": source, "links": summary,
              "indexed": len(files), "files": len(links)//2}
    out = args.output
    out.mkdir(parents=True, exist_ok=True)
    save(out, "latest.json", report)
    save(out, "review.json", {"summary": report, "candidates": changes, "links": links})
    with (out / "candidates.csv").open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["origin", "status", "id", "title", "fields"])
        origin = "Independent copy" if "secondary" in source else "Official CSV"
        for item in changes or []:
            writer.writerow([origin] + [cell(item[k]) for k in ("status", "id", "title")]
                            + [cell(", ".join(item["fields"]))])
    print(json.dumps(report, indent=2))
    if "GITHUB_STEP_SUMMARY" in os.environ:
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as handle:
            handle.write("## Archive check\n\nReview candidates before publishing a snapshot. "
                         "Secondary results come from an independent CSV copy. "
                         "They do not confirm changes at the publisher.\n\n"
                         "~~~json\n" + json.dumps(report, indent=2) + "\n~~~\n")


if __name__ == "__main__":
    main()
