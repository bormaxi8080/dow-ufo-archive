import csv
import io
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import monitor


class MonitorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.docs = monitor.read(monitor.DATA / "2026-06-05.json")["documents"]

    def csv(self, rows):
        text = io.StringIO()
        writer = csv.DictWriter(text, self.docs[0]["raw_record"].keys())
        writer.writeheader()
        writer.writerows(rows)
        return text.getvalue().encode("utf-8-sig")

    def test_independent_csv_digest_and_source(self):
        body = self.csv([d["raw_record"] for d in self.docs])
        with patch("monitor.request", return_value=(200, "", body)):
            result, changes = monitor.source_check(self.docs, "https://pursueufotracker.com/data/uap-data.csv")
        self.assertEqual(result["provider"], "PURSUE UFO Tracker")
        self.assertEqual(len(result["sha256"]), 64)
        self.assertEqual(changes, [])

    def test_candidates(self):
        rows = [dict(r["raw_record"]) for r in self.docs]
        self.assertEqual(monitor.publisher_diff(self.docs, self.csv(reversed(rows))), (222, []))
        rows[0]["Description Blurb"] += " revision"
        rows[1]["Title"] = "New release"
        count, changes = monitor.publisher_diff(self.docs, self.csv(rows))
        self.assertEqual(count, 222)
        self.assertCountEqual([r["status"] for r in changes], ["Added", "Modified", "Removed"])
        self.assertIn(["Description Blurb"], [r["fields"] for r in changes])

    def test_unreliable_inputs(self):
        rows = [dict(r["raw_record"]) for r in self.docs]
        for body in (b"<html>Access denied</html>", self.csv(rows[:3]), self.csv(rows + rows[:1])):
            with patch("monitor.request", return_value=(200, "", body)):
                source, changes = monitor.source_check(self.docs)
                self.assertEqual(source["state"], "invalid")
                self.assertIsNone(changes)
        with patch("monitor.request", return_value=(403, "", b"")):
            source, changes = monitor.source_check(self.docs)
            self.assertNotIn("removed", source)
            self.assertIsNone(changes)

    def test_secondary_is_pinned_and_never_uses_older_data(self):
        rows = [dict(r["raw_record"]) for r in self.docs]
        listing = ('{"sha":"' + 'a'*40 + '","tree":['
                   '{"type":"blob","path":"snapshots/2026-09-18/uap-data.csv"}]}').encode()
        with patch("monitor.request", side_effect=[(200,"",listing),(200,"",self.csv(rows))]) as req:
            result, changes = monitor.secondary_check(self.docs,"2026-06-05")
            self.assertEqual(result["state"], "checked")
            self.assertIn("a"*40, req.call_args.args[0])
            self.assertEqual(changes, [])
        with patch("monitor.request", return_value=(200,"",listing)):
            self.assertEqual(monitor.secondary_check(self.docs,"2026-10-01")[0]["state"],"stale")

    def test_link_states(self):
        for code, body, status in [(403,b"","restricted"), (410,b"","missing"),
                                   (200,b"<html>","unverified"), (206,b"%PDF-1.7","reachable")]:
            with patch("monitor.request", return_value=(code, "", body)):
                self.assertEqual(monitor.probe("https://www.war.gov/file.pdf",False,"file.pdf")[0], status)
        url = "https://drive.google.com/file/d/abc/view"
        with patch("monitor.request", return_value=(200, url, b"<title>a.pdf - Google Drive</title>")):
            self.assertEqual(monitor.probe(url,True,"a.pdf")[0], "reachable")
            self.assertEqual(monitor.probe(url,True,"b.pdf")[0], "unverified")
        with patch("monitor.request") as request:
            self.assertEqual(monitor.probe("https://other.example/test",False,"x")[0],"unverified")
            request.assert_not_called()

    def test_unique_coverage(self):
        with patch("monitor.request", return_value=(403, "", b"")) as req:
            counts, links = monitor.link_report(self.docs,{})
            self.assertEqual(req.call_count,221)
            self.assertEqual(counts,{"drive":{"unindexed":221},"original":{"restricted":221}})
            self.assertEqual(len(links),442)
