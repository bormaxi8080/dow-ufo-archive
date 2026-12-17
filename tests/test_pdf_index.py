import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import pdf_index as pdf


class PdfTests(unittest.TestCase):
    def test_editions(self):
        expected = pdf.sources()
        self.assertEqual(len(expected), 417)
        self.assertEqual(sum(len(dates) == 2 for dates in expected.values()), 121)
        coverage = pdf.read(pdf.REPORT)["coverage"]
        self.assertEqual(coverage["2026-12-17"]["documents"], 416)
        self.assertEqual(coverage["2026-06-05"]["documents"], 122)
        for totals in coverage.values():
            self.assertEqual(totals["pages"], totals["embedded"] + totals["ocr"] + totals["empty"])
            self.assertGreater(totals["ocr"], 0)

    def test_quality_flags(self):
        pages = pdf.prepare([{"method": "embedded", "text": "a"*80},
                             {"method": "tesseract", "text": "Short"},
                             {"method": "empty", "text": ""},
                             {"method": "embedded", "text": "b"*80+"�"}])
        self.assertEqual([p["review"] for p in pages], [False, True, True, True])
        with self.assertRaises(ValueError):
            pdf.prepare([{"method": "empty", "text": "invalid"}])

    def test_reuse_and_changed_bytes(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            with patch.object(pdf, "INDEX", root / "index.js"), patch.object(pdf, "REPORT", root / "report.json"):
                file = root / "example.pdf"
                file.write_bytes(b"old")
                key = pdf.sha256(file)
                digest_file = root / (key + ".json")
                digest_file.write_text('[{"method":"embedded","text":"old"}]')
                expected = {key: {"June": file.name}}
                result = pdf.build(expected, root, [], "unused")
                self.assertEqual(result[key][0]["text"], "old")
                pdf.REPORT.write_text(json.dumps(pdf.report(result, expected)))
                self.assertEqual(pdf.build(expected, root / "fresh", [], "unused"), result)
                with self.assertRaisesRegex(ValueError, "Missing verified PDF"):
                    pdf.build({"b"*64: {"December": file.name}}, root, [root], "unused")
                archive = root / "texts.zip"
                pdf.bundle(archive, result)
                with zipfile.ZipFile(archive) as z:
                    self.assertEqual(z.read(key + ".txt"), b"Page 1 [embedded]\nold")
