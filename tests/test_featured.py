import copy
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build_site import build, featured
from validate_snapshot import DATA, ROOT, read


class FeaturedTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        payload = json.loads(build().removeprefix("window.ARCHIVE = ").removesuffix(";\n"))
        cls.entries = payload["snapshots"]
        cls.config = read(DATA / "featured.json")
        cls.output = payload["featured"]

    def test_seven_verified_previews(self):
        self.assertEqual(len(self.config["slides"]), 7)
        self.assertEqual(self.config["interval_ms"], 8000)
        self.assertEqual(self.output, featured(self.entries))
        self.assertEqual({s["agency"] for s in self.output["slides"]}, {"FBI", "NASA"})
        total = sum((ROOT / s["preview"]).stat().st_size for s in self.config["slides"])
        self.assertLess(total, 1_000_000)

    def test_full_image_coverage_for_june(self):
        date = "2026-06-05"
        capture = next(s for s in self.entries if s["info"]["date"] == date)
        expected = {r["id"] for r in capture["rows"] if r["document_kind"] == "image"}
        previews = self.output["slides"] + self.output["record_previews"]
        self.assertEqual({p["record_id"] for p in previews if p["snapshot"] == date}, expected)
        self.assertEqual(len(expected), 14)

    def test_record_previews_are_checked_like_slides(self):
        self.reject(lambda c: c["record_previews"][0].update(source_sha256="0" * 64))
        self.reject(lambda c: c["record_previews"].append(c["slides"][0]))

    def test_initial_html_uses_first_preview(self):
        first = self.config["slides"][0]
        html = (ROOT / "index.html").read_text()
        self.assertIn(f'src="{first["preview"]}"', html)
        self.assertIn('id="featured-image-link"', html)
        self.assertIn('id="featured-play"', html)
        self.assertIn('data-record-link', html)

    def reject(self, edit):
        config = copy.deepcopy(self.config)
        edit(config)
        with self.assertRaises(ValueError):
            featured(self.entries, config)

    def test_unknown_snapshot(self):
        self.reject(lambda c: c["slides"][0].update(snapshot="1999-01-01"))

    def test_unknown_record(self):
        self.reject(lambda c: c["slides"][0].update(record_id="unknown"))

    def test_non_image(self):
        row = next(r for r in self.entries[0]["rows"] if r["document_kind"] != "image")
        self.reject(lambda c: c["slides"][0].update(record_id=row["id"]))

    def test_duplicate(self):
        self.reject(lambda c: c["slides"].append(c["slides"][0].copy()))

    def test_duplicate_preview(self):
        self.reject(lambda c: c["slides"][1].update(preview=c["slides"][0]["preview"]))

    def test_source_checksum(self):
        self.reject(lambda c: c["slides"][0].update(source_sha256="0"*64))

    def test_preview_checksum(self):
        self.reject(lambda c: c["slides"][0].update(preview_sha256="0"*64))

    def test_preview_path(self):
        self.reject(lambda c: c["slides"][0].update(preview="img/featured/../other.webp"))

    def test_preview_missing(self):
        self.reject(lambda c: c["slides"][0].update(preview="img/featured/missing.webp"))

    def test_invalid_interval(self):
        self.reject(lambda c: c.update(interval_ms=0))

    def test_invalid_count(self):
        self.reject(lambda c: c.update(slides=[]))

    def test_invalid_dimensions(self):
        self.reject(lambda c: c["slides"][0].update(width=1201))
