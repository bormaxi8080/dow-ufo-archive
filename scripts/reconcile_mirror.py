"""Build a complete, checked mirror inventory from paginated Google Drive metadata.

The live mode is read-only, needs google-auth/requests and credentials with
access to the folder. Offline mode consumes a completed metadata export.
Neither mode transfers attachments or changes Google Drive.
"""
import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from validate_snapshot import ASSETS, read, require, sha256, validate

API = "https://www.googleapis.com/drive/v3/files"
SCOPE = "https://www.googleapis.com/auth/drive.metadata.readonly"
FIELDS = "nextPageToken,incompleteSearch,files(id,name,size,sha256Checksum,mimeType,parents,webViewLink,trashed)"
DRIVE_ID = re.compile(r"[A-Za-z0-9_-]+")


def file_id(url):
    parsed = urlsplit(url)
    match = re.fullmatch(r"/file/d/([A-Za-z0-9_-]+)(?:/view)?/?", parsed.path)
    require(parsed.scheme == "https" and parsed.netloc == "drive.google.com" and match,
            "Invalid Drive file URL")
    return match[1]


def list_all(session, folder_id):
    """Follow every nextPageToken, including on empty pages; fail on uncertainty."""
    require(DRIVE_ID.fullmatch(folder_id), "Invalid Drive folder ID")
    params = {"q": f"'{folder_id}' in parents and trashed = false",
              "fields": FIELDS, "pageSize": 100,
              "supportsAllDrives": "true", "includeItemsFromAllDrives": "true"}
    files, tokens = [], set()
    while True:
        response = session.get(API, params=params.copy(), timeout=60)
        response.raise_for_status()
        page = response.json()
        require(not page.get("incompleteSearch"), "Drive returned incompleteSearch")
        require(isinstance(page.get("files"), list), "Drive page has no files array")
        files.extend(page["files"])
        token = page.get("nextPageToken")
        if not token:
            break
        require(isinstance(token, str) and token not in tokens, "Invalid/repeated page token")
        tokens.add(token)
        params["pageToken"] = token
    return {"folder_id": folder_id, "checked_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "pagination_complete": True, "files": files}


def audit_time(evidence):
    require(DRIVE_ID.fullmatch(evidence["folder_id"]), "Invalid Drive folder ID")
    require(evidence.get("pagination_complete") is True, "Drive pagination not confirmed complete")
    checked = datetime.fromisoformat(evidence["checked_at"].replace("Z", "+00:00"))
    require(checked.utcoffset() is not None and checked.utcoffset().total_seconds() == 0,
            "Expected UTC audit timestamp")
    return checked


def reconcile(snapshot, evidence, previous=None, base=None):
    assets = validate(snapshot)
    folder = evidence["folder_id"]
    checked = audit_time(evidence)
    entries = [(folder, item) for item in evidence["files"]]
    if base is not None:
        require(previous and base["folder_id"] != folder,
                "A separate base folder requires a previous inventory")
        checked = max(checked, audit_time(base))
        # Only an ID already pinned in this capture may come from the earlier folder.
        # Historical files replaced or removed since then must stay out of the result.
        pinned = {file_id(item["url"]) for item in previous["files"].values()}
        entries.extend((base["folder_id"], item) for item in base["files"] if item["id"] in pinned)
    files, ids = {}, set()
    for parent, item in entries:
        name, ident = item["name"], item["id"]
        require(name in assets, f"Unexpected Drive file: {name}")
        require(name not in files, f"Duplicate Drive filename: {name}")
        require(DRIVE_ID.fullmatch(ident) and ident not in ids, f"Invalid or duplicate Drive ID: {ident}")
        require(item.get("trashed") is False and parent in item.get("parents", []),
                f"Wrong parent or trashed file: {name}")
        mime = item.get("mimeType") or ""
        require(mime and not mime.startswith("application/vnd.google-apps."),
                f"Expected binary attachment, not native document or shortcut: {name}")
        size_text = str(item.get("size"))
        require(re.fullmatch(r"\d+", size_text) and int(size_text) == assets[name]["bytes"],
                f"Unexpected Drive file size: {name}")
        digest = item.get("sha256Checksum")
        require(isinstance(digest, str) and re.fullmatch(r"[0-9a-f]{64}", digest),
                f"Missing or invalid Drive SHA-256: {name}")
        url = item.get("webViewLink")
        require(isinstance(url, str) and file_id(url) == ident, f"Invalid Drive URL: {name}")
        files[name] = {"bytes": int(size_text), "sha256": digest, "url": url}
        ids.add(ident)
    missing = sorted(assets.keys() - files.keys())
    require(not missing, f"Missing {len(missing)} files: {', '.join(missing)}")
    if previous:
        require(previous["folder"] == f"https://drive.google.com/drive/folders/{folder}",
                "Previous inventory points at another folder")
        for name, old in previous["files"].items():
            new = files.get(name)
            require(new and old["bytes"] == new["bytes"] and old["sha256"] == new["sha256"]
                    and file_id(old["url"]) == file_id(new["url"]),
                    f"Previously indexed file changed: {name}")
    return {"checked_utc": checked.date().isoformat(),
            "folder": f"https://drive.google.com/drive/folders/{folder}",
            "files": dict(sorted(files.items())),
            "checked_at": checked.strftime("%Y-%m-%dT%H:%M:%SZ")}


def drive_checksums(snapshot_path, mirror_path):
    """sha256sum-compatible index for the downloaded Drive parent layout."""
    mirror = read(mirror_path)
    rows = [(sha256(snapshot_path), "war_gov_ufo_snapshot.json"),
            (sha256(mirror_path), "war_gov_ufo_mirror.json")]
    rows.extend((item["sha256"], f"{ASSETS}/{name}") for name, item in sorted(mirror["files"].items()))
    return "".join(f"{digest}  {name}\n" for digest, name in rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--metadata-json", type=Path, help="Completed metadata export")
    source.add_argument("--folder-id", help="Read-only live Drive API audit using ADC")
    parser.add_argument("--base-folder-id", help="Also audit reused files in an earlier Drive folder")
    parser.add_argument("--base-metadata-json", type=Path, help="Earlier folder metadata for offline audits")
    parser.add_argument("--previous", type=Path, help="Reject changed previously indexed bytes or IDs")
    parser.add_argument("--output", type=Path, help="Write checked inventory; otherwise print to stdout")
    parser.add_argument("--checksums-output", type=Path, help="Also write SHA256SUMS for the Drive parent layout (requires --output)")
    args = parser.parse_args()
    if args.checksums_output and not args.output:
        parser.error("--checksums-output requires --output")
    if (args.base_folder_id or args.base_metadata_json) and not args.previous:
        parser.error("Base folder audits require --previous")
    if (args.metadata_json and args.base_folder_id) or (args.folder_id and args.base_metadata_json):
        parser.error("Use the same data source for both folders")
    base = None
    if args.metadata_json:
        evidence = read(args.metadata_json)
        if args.base_metadata_json:
            base = read(args.base_metadata_json)
    else:
        try:
            import google.auth
            from google.auth.transport.requests import AuthorizedSession
        except ImportError:
            parser.error("Live mode requires: pip install google-auth requests")
        credentials, _ = google.auth.default(scopes=[SCOPE])
        with AuthorizedSession(credentials) as session:
            evidence = list_all(session, args.folder_id)
        if args.base_folder_id:
            base = list_all(session, args.base_folder_id)
    mirror = reconcile(read(args.snapshot), evidence, read(args.previous) if args.previous else None, base)
    output = json.dumps(mirror, indent=2, ensure_ascii=False) + "\n"
    if args.output:
        # Validation is complete before writing; use a same-directory atomic replacement.
        temp = args.output.with_name(args.output.name + ".tmp")
        with temp.open("x", encoding="utf-8") as stream:
            stream.write(output)
        temp.replace(args.output)
        if args.checksums_output:
            args.checksums_output.write_text(drive_checksums(args.snapshot, args.output), encoding="utf-8")
        print(f"Indexed {len(mirror['files'])} files; {sum(x['bytes'] for x in mirror['files'].values()):,} bytes", file=sys.stderr)
    else:
        print(output, end="")


if __name__ == "__main__":
    main()
