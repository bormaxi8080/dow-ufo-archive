import csv
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from export_csv import cell, export, select
from validate_snapshot import DATA, read


class ExportTests(unittest.TestCase):
    def test_checked_in_csv(self):
        for path in DATA.glob("????-??-??.json"):
            rows = list(select(read(path)))
            text = export(rows)
            self.assertEqual(path.with_suffix(".csv").read_bytes(), text.encode("utf-8"))
            self.assertEqual(len(list(csv.DictReader(text.splitlines()))), len(rows))

    def test_all_terms_can_match_different_columns(self):
        data = read(DATA / "2026-06-05.json")
        hits = list(select(data, query=" NASA   Apollo "))
        self.assertEqual(len(hits), 13)
        self.assertEqual(hits, list(select(data, query="apollo NASA")))
        self.assertEqual(len(list(select(data, query="Apollo 17"))), 6)
        self.assertEqual(len(list(select(data, query="  "))), len(data["documents"]))
        self.assertFalse(list(select(data, query="NASA nonexistentword")))

    def test_summary_search(self):
        data = read(DATA / "2026-06-05.json")
        self.assertEqual(len(list(select(data, "NASA", "image"))), 6)
        self.assertTrue(all(row["summary"] for row in select(data)))
        self.assertEqual(len(list(select(data, query="KaZakHStan"))), 2)
        self.assertEqual(cell("  =A1"), "'=A1")
        self.assertEqual(cell("two\nlines"), "two lines")
