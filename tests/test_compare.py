import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from compare_snapshots import compare
from validate_snapshot import DATA, read


class CompareTests(unittest.TestCase):
    def setUp(self):
        self.a = read(DATA / "2026-06-05.json")
        self.b = copy.deepcopy(self.a)

    def test_order_and_run_time(self):
        self.b["documents"].reverse()
        self.b["documents"][1]["downloaded_at"] = None
        diff = compare(self.a, self.b)
        self.assertFalse(diff["changed_records"] or diff["added_ids"] or diff["removed_ids"])
        self.assertIsNone(diff["file_comparison"])

    def test_changed_row_and_key(self):
        row, second = self.b["documents"][:2]
        row["raw_record"]["Description Blurb"] = "Revised"
        row["download_url"] += "?updated"
        old_key = second["id"]
        second["id"] = "replacement"
        diff = compare(self.a, self.b)
        self.assertEqual(diff["removed_ids"], [old_key])
        self.assertEqual(diff["added_ids"], ["replacement"])
        self.assertEqual(diff["changed_records"], [{
            "id": row["id"], "fields": ["download_url", "raw_record.Description Blurb"]}])

    def test_hashes_and_missing_coverage(self):
        files = read(DATA / "mirror" / "2026-06-05.json")["files"]
        other = copy.deepcopy(files)
        first, second = list(other)[:2]
        del other[first]
        other[second]["sha256"] = "0" * 64
        diff = compare(self.a, self.b, files, other)["file_comparison"]
        self.assertEqual(diff["no_longer_indexed"], [first])
        self.assertEqual(diff["different_hashes"], [second])
