import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from rights import AUDIT, REGISTRY, check_audit, classify, page_flags, read


class RightsTests(unittest.TestCase):
    def test_notice_priority(self):
        signals = page_flags([{"text": "Reuters"}, {"text": "Photographs in this publication Is not a.uthorlzed"}])
        self.assertEqual(signals["photo_limit"], [2])
        self.assertEqual(classify("NASA", signals), "photo-redistribution-warning")
        self.assertEqual(classify("Local Law Enforcement", {}), "local-authority-review")
        self.assertEqual(classify("FBI", {"press": [1]}), "possible-third-party")
        self.assertEqual(classify("NASA", {}), "nasa-credit-review")

    def test_review_snapshot(self):
        data = read(REGISTRY)
        rows = [r for r in data["records"] if r["snapshot"] == "2026-12-17"]
        self.assertEqual(len(rows), 602)
        self.assertEqual(sum(r["review"] == "photo-redistribution-warning" for r in rows), 37)
        self.assertEqual(sum(r["review"] == "local-authority-review" for r in rows), 8)
        self.assertEqual([r["page_signals"]["photo_credit"] for r in rows
                          if r["review"] == "third-party-photo-credit"], [[6]])
        for name, item in data["media"].items():
            self.assertTrue(item.get("records") or item.get("source"), name)
            self.assertRegex(item["sha256"], "^[0-9a-f]{64}$")

    def test_incomplete_drive_evidence(self):
        with self.assertRaises(ValueError):
            check_audit({}, read(AUDIT))
