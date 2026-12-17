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

        self.assertEqual(diff["rename_candidates"], [
            {"old_id": old_key, "new_id": "replacement", "matched_by": "download_url"}])

    def test_retitled_record_with_new_permalink(self):
        self.b["metadata"]["snapshot_date"] = "2026-12-17"
        row = next(r for r in self.b["documents"] if r["id"].startswith("DOW-UAP-D042-"))
        old_id, title, url = row["id"], row["title"], row["detail_url"]
        row["id"] = old_id.replace("Japan", "Arabian-Gulf")
        row["title"] = row["raw_record"]["Title"] = title.replace("Japan", "Arabian Gulf")
        row["detail_url"] = url.replace(old_id, row["id"])
        links = self.b["archive_page_links"]
        links[links.index(url)] = row["detail_url"]
        page = self.b["catalog_pages"][row["catalog_page_number"] - 1]
        link = next(l for l in page["record_links"] if l["text"].startswith(title))
        link["text"] = link["text"].replace(title, row["title"])
        result = compare(self.a, self.b)
        self.assertEqual(result["rename_candidates"], [
            {"old_id": old_id, "new_id": row["id"], "matched_by": "download_url"}])
        self.assertEqual(result["added_paths"], [])
        self.assertEqual(result["removed_paths"], [])

    def test_hash_matches_even_when_the_file_moves(self):
        row = self.b["documents"][0]
        old_id = row["id"]
        old_name = Path(row["download_path"]).name
        files = read(DATA / "mirror" / "2026-06-05.json")["files"]
        row["id"] = "new-id"
        row["download_url"] = "https://example.org/moved.mp4"
        row["download_path"] = "war_gov_ufo_asset_archive/moved.mp4"
        other = {"moved.mp4": files[old_name]}
        diff = compare(self.a, self.b, files, other)
        self.assertEqual(diff["rename_candidates"], [
            {"old_id": old_id, "new_id": "new-id", "matched_by": "sha256"}])

    def test_same_url_with_conflicting_hashes(self):
        row = self.b["documents"][0]
        row["id"] = "new-id"
        name = Path(row["download_path"]).name
        files = read(DATA / "mirror" / "2026-06-05.json")["files"]
        other = {name: {**files[name], "sha256": "0" * 64}}
        self.assertEqual(compare(self.a, self.b, files, other)["rename_candidates"], [])

    def test_no_rename_for_shared_file(self):
        row = next(r for r in self.b["documents"] if "PR057a" in r["id"])
        row["id"] = "new-id"
        files = read(DATA / "mirror" / "2026-06-05.json")["files"]
        self.assertEqual(compare(self.a, self.b)["rename_candidates"], [])
        self.assertEqual(compare(self.a, self.b, files, files)["rename_candidates"], [])

    def test_hashes_and_missing_coverage(self):
        files = read(DATA / "mirror" / "2026-06-05.json")["files"]
        other = copy.deepcopy(files)
        first, second = list(other)[:2]
        del other[first]
        other[second]["sha256"] = "0" * 64
        diff = compare(self.a, self.b, files, other)["file_comparison"]
        self.assertEqual(diff["no_longer_indexed"], [first])
        self.assertEqual(diff["different_hashes"], [second])
