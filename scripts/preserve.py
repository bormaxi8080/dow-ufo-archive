"""Create, audit or restore a release without modifying its sources."""
import argparse
import json
import re
import shutil
import subprocess
import tarfile
import tempfile
from pathlib import Path

from export_csv import export, select
from pdf_index import load_index, report, sources
from reconcile_mirror import drive_checksums
from validate_snapshot import (ASSETS, DATA, ROOT, inventory, read, require, sha256,
                               snapshots, verify_source_csv)

# These are the original published bytes, including ZIP metadata.
EXTRAS = {
    "uap-data.csv": "d003b03368b9c44d25fbe7c7c3014611b8156d06314656a77dd72e41dced3a52",
    "ufo-archive-pdf-text-v1.7.0.zip": "f032a9c4b529cd766a4fd29bb8caf7a52f29e657a9e3458387f6de3637fc00a4",
}


def catalogue():
    manifest = [inventory(path) for path in snapshots()]
    require(manifest and manifest == read(DATA / "snapshots.json"), "Stale snapshot manifest")
    editions = {}
    for info in manifest:
        date = info["date"]
        mirror = DATA / info["mirror"]
        require(info["files"] == info["mirror_files"] and not info["unknown_sizes"],
                f"Incomplete mirror for {date}")
        require(mirror.with_suffix(".sha256").read_text(encoding="utf-8") ==
                drive_checksums(DATA / info["json"], mirror), f"Checksum list mismatch for {date}")
        csv = DATA / (date + ".csv")
        require(csv.read_text(encoding="utf-8") == export(select(read(DATA / info["json"]))),
                f"CSV mismatch for {date}")
        editions[date] = read(mirror)["files"]
    require(report(load_index(), sources()) == read(DATA / "pdf-text.json"), "OCR report mismatch")
    return editions


def objects(editions):
    unique = {}
    for files in editions.values():
        for name, item in files.items():
            digest = item["sha256"]
            require(re.fullmatch("[a-f0-9]{64}", digest), "Invalid object ID")
            size, names = unique.setdefault(digest, (item["bytes"], set()))
            require(size == item["bytes"], f"Inconsistent length for {name}")
            names.add(name)
    return unique


def check(path, digest, size=None):
    require(not path.is_symlink() and path.is_file(), f"Not a regular file: {path}")
    if size is not None:
        require(path.stat().st_size == size, f"Wrong size: {path}")
    require(sha256(path) == digest, f"SHA-256 mismatch: {path}")


def copy_checked(src, dst, digest, size=None):
    require(not src.is_symlink() and src.is_file(), f"Unavailable input: {src}")
    dst.parent.mkdir(parents=True, exist_ok=True)
    with src.open("rb") as source, dst.open("xb") as target:
        shutil.copyfileobj(source, target, 4 * 1024 * 1024)
    check(dst, digest, size)


def populate(folder, unique, inputs):
    require(not folder.is_symlink(), "Unsafe object directory")
    folder.mkdir(exist_ok=True)
    for digest, (size, names) in unique.items():
        target = folder / digest
        if target.exists() or target.is_symlink():
            check(target, digest, size)
            continue
        paths = (base / name for base in inputs for name in sorted(names))
        src = next((p for p in paths if p.is_file() and not p.is_symlink()
                    and p.stat().st_size == size and sha256(p) == digest), None)
        require(src, f"No matching input for {sorted(names)}")
        with tempfile.TemporaryDirectory(dir=folder) as temp:
            staged = Path(temp) / digest
            copy_checked(src, staged, digest, size)
            staged.rename(target)


def relative(name):
    path = Path(name)
    require(len(path.parts) > 1 and not path.is_absolute() and ".." not in path.parts and
            "\\" not in name and path.as_posix() == name and
            path.parts[0] in ("project", "extras"), f"Unsafe backup path: {name}")
    return path


def export_project(folder):
    """Only include regular files from the committed tree, never local working files."""
    def git(*args):
        return subprocess.check_output(["git", *args], cwd=ROOT, text=True).strip()

    commit = git("rev-parse", "HEAD")
    require(not git("status", "--porcelain", "--untracked-files=no"), "Commit tracked edits first")
    hashes = {}
    with tempfile.TemporaryFile() as stream:
        subprocess.run(["git", "archive", "--format=tar", commit], cwd=ROOT, stdout=stream, check=True)
        stream.seek(0)
        with tarfile.open(fileobj=stream) as archive:
            for item in archive:
                if item.isdir():
                    continue
                require(item.isfile(), f"Unsupported Git entry: {item.name}")
                name = "project/" + item.name
                dest = folder / relative(name)
                dest.parent.mkdir(parents=True, exist_ok=True)
                with archive.extractfile(item) as source, dest.open("xb") as target:
                    shutil.copyfileobj(source, target)
                hashes[name] = sha256(dest)
                check(ROOT / item.name, hashes[name])
    return commit, hashes


def create(vault, release, editions, inputs, extras):
    require(not release.exists() and not release.is_symlink(), "Release already exists")
    require(not vault.is_relative_to(ROOT), "Choose storage outside the project")
    for name, digest in EXTRAS.items():
        check(extras / name, digest)
    populate(vault / "objects", objects(editions), inputs)
    with tempfile.TemporaryDirectory(dir=vault) as temp:
        folder = Path(temp) / "pending"
        folder.mkdir()
        commit, hashes = export_project(folder)
        for name, digest in EXTRAS.items():
            dest = folder / "extras" / name
            copy_checked(extras / name, dest, digest)
            hashes["extras/" + name] = digest
        verify_source_csv(read(DATA / "2026-12-17.json"), folder / "extras/uap-data.csv")
        manifest = {"commit": commit, "files": hashes, "objects": sorted(objects(editions))}
        (folder / "manifest.json").write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n",
                                               encoding="utf-8")
        (folder / "manifest.sha256").write_text(sha256(folder / "manifest.json") + "  manifest.json\n",
                                                 encoding="ascii")
        folder.rename(release)


def audit(release, unique, expected=None):
    path = release / "manifest.json"
    require(not release.is_symlink() and not path.is_symlink(), "Unsafe release directory")
    digest = sha256(path)
    receipt = release / "manifest.sha256"
    require(not receipt.is_symlink() and receipt.read_text(encoding="ascii") ==
            digest + "  manifest.json\n", "Corrupt manifest or receipt")
    if expected is not None:
        require(digest == expected, "Backup manifest digest mismatch")
    manifest = read(path)
    require(manifest["objects"] == sorted(unique), "Wrong attachment inventory")
    files = manifest["files"]
    require(re.fullmatch("[0-9a-f]{40,64}", manifest["commit"]), "Invalid revision")
    for name, value in EXTRAS.items():
        require(files.get("extras/" + name) == value, f"Missing extra: {name}")
    for name in ("VERSION", "data/snapshots.json", "data/pdf-text.json", "web/pdf-index.js"):
        require(files.get("project/" + name) == sha256(ROOT / name), f"Wrong release: {name}")
    for path in snapshots():
        for source in (path, path.with_suffix(".csv"), DATA / "mirror" / path.name,
                       DATA / "mirror" / path.with_suffix(".sha256").name):
            require(files.get("project/data/" + source.relative_to(DATA).as_posix()) == sha256(source),
                    f"Incorrect edition: {source.name}")
    for name, value in files.items():
        src = release / relative(name)
        require(src.resolve() == src, f"Unexpected link: {name}")
        check(src, value)
    print(f"Commit {manifest['commit']} | manifest SHA-256 {digest}", flush=True)
    return files


def restore(vault, release, files, editions, output):
    require(not output.exists() and not output.is_symlink(), "Restore destination already exists")
    require(output.parent.is_dir(), "Create the parent directory first")
    with tempfile.TemporaryDirectory(dir=output.parent) as temp:
        stage = Path(temp) / "pending"
        for name, digest in files.items():
            path = relative(name)
            copy_checked(release / path, stage / path, digest)
        for date, items in editions.items():
            dest = stage / date
            for source, target in [(f"{date}.json", "war_gov_ufo_snapshot.json"),
                                   (f"mirror/{date}.json", "war_gov_ufo_mirror.json"),
                                   (f"mirror/{date}.sha256", "SHA256SUMS")]:
                key = "project/data/" + source
                copy_checked(release / key, dest / target, files[key])
            for name, item in items.items():
                require(Path(name).name == name and name not in (".", ".."), "Unsafe filename")
                digest = item["sha256"]
                copy_checked(vault / "objects" / digest, dest / ASSETS / name, digest, item["bytes"])
        stage.rename(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    tasks = parser.add_subparsers(dest="action", required=True)
    tasks.add_parser("catalogue")
    for command in ("create", "verify", "restore"):
        sub = tasks.add_parser(command)
        sub.add_argument("vault", type=Path)
        if command == "create":
            sub.add_argument("--folder", action="append", type=Path, default=[])
            sub.add_argument("--extras", required=True, type=Path)
        else:
            sub.add_argument("--manifest-sha256")
        if command == "restore":
            sub.add_argument("--output", required=True, type=Path)
            sub.add_argument("--date")
    args = parser.parse_args()
    editions = catalogue()
    unique = objects(editions)
    print(f"{len(editions)} snapshots | {len(unique)} distinct files | "
          f"{sum(v[0] for v in unique.values())} bytes", flush=True)
    if args.action == "catalogue":
        return
    vault = args.vault.resolve(strict=True)
    version = (ROOT / "VERSION").read_text().strip()
    require(re.fullmatch(r"\d+\.\d+\.\d+", version), "Invalid release version")
    release = vault / ("v" + version)
    require(not (vault / "objects").is_symlink(), "Unsafe object directory")
    if args.action == "create":
        create(vault, release, editions, args.folder, args.extras)
    files = audit(release, unique, getattr(args, "manifest_sha256", None))
    if args.action == "verify":
        for digest, (size, names) in unique.items():
            check(vault / "objects" / digest, digest, size)
    elif args.action == "restore":
        if args.date:
            require(args.date in editions, "Unknown snapshot")
            editions = {args.date: editions[args.date]}
        require(not args.output.resolve().is_relative_to(vault), "Restore outside the backup directory")
        restore(vault, release, files, editions, args.output)
    print(f"{args.action} completed successfully")


if __name__ == "__main__":
    main()
