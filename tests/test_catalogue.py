import copy
import sys
import unittest
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from catalogue import incident_span, related_records, search_metadata
from export_csv import FIELDS, select
from validate_snapshot import DATA, read


class CatalogueTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = read(DATA / "2026-06-05.json")
        cls.rows = cls.data["documents"]
        cls.meta = search_metadata(cls.rows, "2026-06-05")
        cls.links = cls.meta["related"]

    def matches(self, **filters):
        return list(select(self.data, **filters))

    def test_graph_is_bidirectional_and_local(self):
        ids = {row["id"] for row in self.rows}
        self.assertEqual(len(self.links), 59)
        counts = Counter()
        for key, targets in self.links.items():
            self.assertIn(key, ids)
            self.assertNotIn(key, targets)
            for target, reason in targets.items():
                self.assertEqual(self.links[target][key], reason)
                counts[reason] += 1
        self.assertEqual(counts, {"Linked document":24, "Source pairing":140, "Same file":2})
        self.assertEqual({r["id"] for r in self.matches(related=True)}, set(self.links))

    def test_source_pairings_and_shared_file(self):
        report = next(k for k in self.links if k.startswith("DOW-UAP-D032-"))
        self.assertEqual({key.split("-")[2] for key in self.links[report]}, {"PR031","PR032","PR033"})
        self.assertEqual(len(self.links["FBI-Photo-A001"]), 2)
        self.assertIn("USPER-Statement-about-UAP-Sighting", self.links["FBI-Photo-A001"])
        self.assertTrue(any(k.startswith("ODNI-UAP-D001-") for k in self.links["FBI-Photo-B024"]))
        first, second = self.matches(query="1007720", field="dvids")
        self.assertEqual(self.links[first["id"]][second["id"]], "Same file")

    def test_ambiguous_reference_and_unpaired_identifiers(self):
        report = next(r for r in self.rows if r["id"].startswith("DOW-UAP-D032-"))
        video = next(r for r in self.rows if r["id"].startswith("DOW-UAP-PR031-"))
        other = copy.deepcopy(video)
        other.update(id="other", download_path="other.mp4", download_url="https://example.com/other")
        subset = copy.deepcopy([report,video,other])
        for r in subset[1:]:
            r["raw_record"] = {}
            r["related_document_url"] = None
        self.assertEqual(related_records(subset), {})
        self.assertEqual(related_records([video]), {})

    def test_search_phrases_and_scope(self):
        self.assertEqual(len(self.matches(query='“Apollo 17”')), 5)
        self.assertEqual(len(self.matches(query='NASA "Apollo 12"')), 7)
        self.assertEqual(len(self.matches(query='USPER', field='title')), 2)
        self.assertEqual(len(self.matches(query='NASA', field='dvids')), 0)
        self.assertEqual(len(self.matches(query='260508-o-d0360-1071')), 1)
        hit, = self.matches(query="260508-O-D0360-1071", field="virin")
        self.assertEqual(hit["id"], "NASA-UAP-VM005-Apollo-12-1969")
        self.assertEqual(tuple(hit), FIELDS)
        self.assertEqual(len(self.meta["virins"]), 137)

    def test_inclusive_date_bounds(self):
        stamp = "2026-06-05"
        self.assertEqual(incident_span("12/30/47", stamp), ["1947-12-30"]*2)
        self.assertEqual(incident_span("1970s", stamp), ["1970-01-01", "1979-12-31"])
        self.assertEqual(incident_span("Late 2025", stamp), ["2025-01-01", "2025-12-31"])
        self.assertEqual(incident_span("4/10/2025-4/11/2025", stamp), ["2025-04-10", "2025-04-11"])
        for value in ("N/A","", "2/30/21", "2024-2020"):
            self.assertIsNone(incident_span(value, stamp))
        self.assertEqual(len(self.meta["incidents"]), 157)
        row, = self.matches(start="1949-01-01", end="1949-12-31")
        self.assertEqual(row["incident_date"], "1948-1950")
        self.assertEqual(len(self.matches(date_field="release", start="2026-05-08", end="2026-05-08")), 158)
        self.assertEqual(len(self.matches(start="1900-01-01")), 157)

    def test_location_and_combined_filters(self):
        self.assertEqual(len(self.matches(location="Unknown")), 52)
        self.assertEqual(len(self.matches(location="kazakhstan")), 2)
        self.assertEqual(len(self.matches(location="Moon", agency="NASA", kind="image")), 6)
