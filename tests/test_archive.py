import copy
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from prepare_snapshot import prepare
from validate_snapshot import DATA, read, sha256, validate, verify_downloads


class CatalogueTests(unittest.TestCase):
    def setUp(self):
        self.data = read(DATA / "2026-06-05.json")

    def test_counts_and_shared_video(self):
        files = validate(self.data)
        self.assertEqual(len(files), 221)
        self.assertEqual(len(files["DOD_111719752.mp4"]["ids"]), 2)
        self.assertEqual(sum(f["bytes"] for f in files.values()), 8326445344)

    def test_portability(self):
        data = copy.deepcopy(self.data)
        row = data["documents"][0]
        row["download_path"] = "/temporary/work/" + row["download_path"]
        self.assertEqual(prepare(data), self.data)
        row["download_path"] = "../outside"
        with self.assertRaises(ValueError):
            validate(data)
        row["raw_record"]["extra"] = "file://" + "/private/location"
        with self.assertRaises(ValueError):
            prepare(data)

    def test_duplicate_id(self):
        self.data["documents"][1]["id"] = self.data["documents"][0]["id"]
        with self.assertRaises(ValueError):
            validate(self.data)

    def test_corrupt_download(self):
        with tempfile.TemporaryDirectory() as name:
            path = Path(name) / "sample"
            path.write_bytes(b"original")
            files = {path.name: {"bytes": 8, "sha256": sha256(path)}}
            verify_downloads(path.parent, files)
            path.write_bytes(b"modified")
            with self.assertRaises(ValueError):
                verify_downloads(path.parent, files)
