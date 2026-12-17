import copy
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from prepare_snapshot import prepare
from validate_snapshot import DATA, read, sha256, validate, verify_downloads, verify_source_csv


class CatalogueTests(unittest.TestCase):
    def setUp(self):
        self.data = read(DATA / "2026-06-05.json")

    def test_csv_capture_checks_bytes_and_source_fields(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "source.csv"
            path.write_bytes(b"Title,Featured,Column1,Agency\r\nExample,,,NASA\r\n")
            row = {"title": "Example", "raw_record": {"Title": "Example", "Agency": "NASA"}}
            capture = {"metadata": {"pagination_source": "single_csv", "capture_sha256": sha256(path)},
                       "documents": [row]}
            verify_source_csv(capture, path)
            row["raw_record"]["Agency"] = "FBI"
            with self.assertRaisesRegex(ValueError, "record 1"):
                verify_source_csv(capture, path)
            path.write_bytes(b"Title,Agency\nExample,FBI\n")
            with self.assertRaisesRegex(ValueError, "digest"):
                verify_source_csv(capture, path)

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

    def test_calendar_dates(self):
        row = self.data["documents"][0]
        for value in ("13/40/26", "0/1/26", "2/29/2025", "4/31/26", "12/1/0000"):
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, "release date"):
                row["release_date"] = value
                validate(self.data)
        for value in ("2/29/24", "02/29/2024"):
            row["release_date"] = value
            validate(self.data)

    def test_invalid_page_numbers(self):
        for number in (0, 999, True, "1", 2):
            with self.subTest(number=number), self.assertRaisesRegex(ValueError, "page"):
                self.data["documents"][0]["catalog_page_number"] = number
                validate(self.data)

    def test_duplicate_page_number(self):
        self.data["catalog_pages"][1]["page_number"] = 1
        with self.assertRaisesRegex(ValueError, "page number"):
            validate(self.data)

    def test_replaced_page_link_with_same_total(self):
        links = self.data["catalog_pages"][0]["record_links"]
        links[0] = links[1]
        with self.assertRaisesRegex(ValueError, "page links"):
            validate(self.data)

    def test_page_link_target(self):
        link = self.data["catalog_pages"][0]["record_links"][0]
        link["href"] = self.data["documents"][0]["detail_url"]
        validate(self.data)
        link["href"] = self.data["documents"][1]["detail_url"]
        with self.assertRaisesRegex(ValueError, "target mismatch"):
            validate(self.data)

    def test_duplicate_archive_link(self):
        links = self.data["archive_page_links"]
        links[0] = links[1]
        with self.assertRaisesRegex(ValueError, "Catalogue links"):
            validate(self.data)

    def test_boolean_is_not_a_file_size(self):
        self.data["documents"][0]["download_bytes"] = True
        with self.assertRaisesRegex(ValueError, "file sizes"):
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
