"""Regression checks for the first cross-snapshot publication."""
import csv
import sys
import unittest
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from updates import history
from validate_snapshot import DATA, read, sha256, validate


class DecemberTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.snapshot = read(DATA / "2026-12-17.json")
        cls.files = read(DATA / "mirror/2026-12-17.json")["files"]

    def test_releases_and_exports(self):
        meta = self.snapshot["metadata"]
        self.assertEqual(meta["pagination_source"], "single_csv")
        self.assertEqual(meta["capture_sha256"],
                         "d003b03368b9c44d25fbe7c7c3014611b8156d06314656a77dd72e41dced3a52")
        rows = self.snapshot["documents"]
        self.assertEqual(Counter(r["release_date"] for r in rows), {
            "5/8/26": 158, "5/22/26": 64, "6/12/26": 72, "7/10/26": 40, "8/7/26": 41,
            "9/18/26": 75, "10/23/26": 28, "11/20/26": 43, "12/11/26": 81})
        with (DATA / "2026-12-17.csv").open(encoding="utf-8-sig", newline="") as source:
            exported = list(csv.DictReader(source))
        self.assertEqual(len(exported), 602)
        self.assertEqual({r["id"] for r in rows}, {r["id"] for r in exported})

    def test_retained_ids_and_replaced_document(self):
        self.assertEqual(sha256(DATA / "2026-06-05.json"),
                         "cf512bd36844a20b3e11825145702b70250c77ad07ba3a9324674daeb26ef9f8")
        june = read(DATA / "2026-06-05.json")
        original = read(DATA / "mirror/2026-06-05.json")["files"]
        delta = history([(self.snapshot, self.files), (june, original)])["2026-12-17"]["2026-06-05"]
        self.assertEqual(Counter(change["status"] for change in delta), {"Added": 380, "Modified": 51})
        replacement = next(change for change in delta if change["id"].startswith("DOW-UAP-D042-"))
        self.assertEqual(replacement["status"], "Modified")
        self.assertIn("download_path", replacement["fields"])
        self.assertEqual(sum(self.files.get(name) == item for name, item in original.items()), 220)

    def test_complete_index(self):
        self.assertEqual(set(validate(self.snapshot)), set(self.files))
        self.assertEqual(len(self.files), 601)
        self.assertEqual(sum(item["bytes"] for item in self.files.values()), 24815303314)
