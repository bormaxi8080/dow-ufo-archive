"""Create a portable, English-documented copy of an Oriol v2 export."""
import argparse
import json
from pathlib import Path, PurePosixPath
import re

ASSETS = "war_gov_ufo_asset_archive"


def check_private_paths(data):
    # Check all strings, including nested raw fields, before writing anything.
    if isinstance(data, dict):
        for key, value in data.items():
            check_private_paths(key)
            check_private_paths(value)
    elif isinstance(data, list):
        for value in data:
            check_private_paths(value)
    elif isinstance(data, str) and re.search(
        r"(?i)(?:/(?:users|home|private/var|volumes)/|file://|[a-z]:[\\/]users[\\/])", data
    ):
        raise ValueError("Local path detected. Review the source before publishing.")


def prepare(data):
    if data["schema_version"] != 2:
        raise ValueError("Expected an Oriol v2 export")
    meta = data["metadata"]
    for key in ("archive_download_directory", "download_directory"):
        if meta.get(key):
            meta[key] = ASSETS
    for record in data["documents"]:
        if record.get("download_directory"):
            record["download_directory"] = ASSETS
        if record.get("download_path"):
            # Seven filenames in the first export differ from download_file_name.
            source = PurePosixPath(record["download_path"].replace("\\", "/"))
            if source.parent.name != ASSETS or source.name in {"", ".", ".."}:
                raise ValueError("Unexpected attachment path")
            record["download_path"] = f"{ASSETS}/{source.name}"
    check_private_paths(data)
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    data = prepare(json.loads(args.source.read_text(encoding="utf-8")))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("x", encoding="utf-8") as out:
        json.dump(data, out, ensure_ascii=False, indent=2)
        out.write("\n")
