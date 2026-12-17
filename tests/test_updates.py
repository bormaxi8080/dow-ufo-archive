import copy
import csv
import io
import sys
import unittest
from pathlib import Path
from xml.etree import ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from compare_snapshots import change_csv, compare
from updates import atom, history, outputs
from validate_snapshot import DATA, ROOT, read

NS = "{http://www.w3.org/2005/Atom}"


class UpdatesTests(unittest.TestCase):
    def setUp(self):
        self.old = read(DATA / "2026-06-05.json")
        self.new = copy.deepcopy(self.old)
        self.new["metadata"].update(snapshot_date="2026-12-01",
                                    snapshot_completed_at="2026-12-01T10:00:00+00:00")
        self.captures = [(self.new, {}), (self.old, {})]

    def test_published_outputs(self):
        for name, text in outputs().items():
            self.assertEqual((ROOT / name).read_text(encoding="utf-8"), text)
        feed = ET.fromstring(atom([(self.old,{})], {"2026-06-05":{}}))
        ids = [e.findtext(NS+"id") for e in feed.findall(NS+"entry")]
        self.assertEqual(len(set(ids)),222)

    def test_feed_identity_and_timestamps(self):
        self.new["documents"][0]["raw_record"]["Description Blurb"] = "New & revised"
        changes = history(self.captures)
        self.assertEqual(changes["2026-12-01"]["2026-06-05"][0]["status"], "Modified")
        feed = ET.fromstring(atom(self.captures, changes))
        first, second, *rest = feed.findall(NS+"entry")
        self.assertEqual(len(rest),220)
        self.assertIn("2026-12-01",first.findtext(NS+"updated"))
        self.assertIn("2026-06-05",first.findtext(NS+"published"))
        self.assertIn("2026-06-05",second.findtext(NS+"updated"))
        self.assertIn("snapshot=2026-12-01",first.find(NS+"link").get("href"))

    def test_delta_and_csv(self):
        self.new["documents"][0]["id"] = "replacement"
        self.new["documents"][1]["agency"] = "Updated"
        report = compare(self.old,self.new)
        rows = list(csv.DictReader(io.StringIO(change_csv(report,self.old,self.new))))
        self.assertEqual([r["status"] for r in rows],["Added","Modified","Removed"])
        self.assertEqual(rows[1]["fields"],"agency")
        self.assertEqual(rows[2]["title"],self.old["documents"][0]["title"])
        self.assertEqual(rows[0]["to"],"2026-12-01")

    def test_hash_only_change(self):
        name = Path(self.old["documents"][0]["download_path"]).name
        changes = history([(self.new,{name:{"sha256":"a"*64}}),(self.old,{name:{"sha256":"b"*64}})])
        self.assertEqual(changes["2026-12-01"]["2026-06-05"][0]["fields"],["mirror.sha256"])
