import copy
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from reconcile_mirror import drive_checksums, file_id, list_all, reconcile
from validate_snapshot import DATA, read, validate

STAMP = "2026-06-05"


class Response:
    def __init__(self, obj):
        self.obj = obj

    def raise_for_status(self):
        pass

    def json(self):
        return self.obj


class Session:
    def __init__(self, pages):
        self.pages = iter(pages)
        self.requests = []

    def get(self, url, params, timeout):
        self.requests.append(params)
        return Response(next(self.pages))


class MirrorTests(unittest.TestCase):
    def setUp(self):
        self.snapshot = read(DATA / f"{STAMP}.json")
        self.mirror = read(DATA / "mirror" / f"{STAMP}.json")
        self.folder = self.mirror["folder"].rsplit("/", 1)[1]
        self.evidence = {"folder_id": self.folder, "checked_at": self.mirror["checked_at"],
                         "pagination_complete": True, "files": [
                             {"name": name, "id": file_id(f["url"]), "size": str(f["bytes"]),
                              "sha256Checksum": f["sha256"], "parents": [self.folder],
                              "trashed": False, "mimeType": "application/octet-stream",
                              "webViewLink": f["url"]}
                             for name, f in self.mirror["files"].items()]}

    def test_full_mirror_equals_catalogue(self):
        assets = validate(self.snapshot)
        self.assertEqual(set(self.mirror["files"]), set(assets))
        self.assertEqual(len(self.mirror["files"]), 221)
        self.assertEqual(sum(item["bytes"] for item in self.mirror["files"].values()), 8326445344)
        self.assertEqual(reconcile(self.snapshot, self.evidence, self.mirror), self.mirror)

    def test_reused_files_require_complete_evidence_and_pinned_ids(self):
        item = self.evidence["files"].pop()
        item["parents"] = ["base"]
        base = dict(self.evidence, folder_id="base", files=[item, dict(item, id="retired")])
        self.assertEqual(reconcile(self.snapshot, self.evidence, self.mirror, base), self.mirror)
        with self.assertRaises(ValueError):
            reconcile(self.snapshot, self.evidence, None, base)
        with self.assertRaises(ValueError):
            reconcile(self.snapshot, self.evidence, self.mirror, dict(base, pagination_complete=False))
        for change in ({"id": "unreviewed"}, {"parents": [self.folder]}, {"sha256Checksum": "0"*64}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                reconcile(self.snapshot, self.evidence, self.mirror, dict(base, files=[dict(item, **change)]))

    def test_checksum_list(self):
        manifests = sorted((DATA / "mirror").glob("*.sha256"))
        self.assertIn(DATA / "mirror" / f"{STAMP}.sha256", manifests)
        for manifest in manifests:
            with self.subTest(snapshot=manifest.stem):
                snapshot = DATA / f"{manifest.stem}.json"
                expected = drive_checksums(snapshot, manifest.with_suffix(".json"))
                self.assertEqual(manifest.read_text(encoding="utf-8"), expected)
                self.assertEqual(len(expected.splitlines()), len(validate(read(snapshot))) + 2)

    def test_follow_empty_page(self):
        session = Session([{"files": [{"id": "a"}], "nextPageToken": "one"},
                           {"files": [], "nextPageToken": "two"},
                           {"files": [{"id": "b"}]}])
        result = list_all(session, self.folder)
        self.assertEqual(result["files"], [{"id": "a"}, {"id": "b"}])
        self.assertEqual([p.get("pageToken") for p in session.requests], [None, "one", "two"])
        self.assertTrue(result["pagination_complete"])

    def test_incomplete_search_fails(self):
        with self.assertRaisesRegex(ValueError, "incompleteSearch"):
            list_all(Session([{"files": [], "incompleteSearch": True}]), self.folder)

    def test_repeated_token_fails(self):
        with self.assertRaisesRegex(ValueError, "repeated page token"):
            list_all(Session([{"files": [], "nextPageToken": "one"},
                              {"files": [], "nextPageToken": "one"}]), self.folder)

    def test_missing_record_fails(self):
        self.evidence["files"].pop()
        with self.assertRaisesRegex(ValueError, "Missing 1"):
            reconcile(self.snapshot, self.evidence)

    def test_duplicate_name_fails(self):
        self.evidence["files"].append(self.evidence["files"][0])
        with self.assertRaisesRegex(ValueError, "Duplicate Drive filename"):
            reconcile(self.snapshot, self.evidence)

    def test_duplicate_id_fails(self):
        self.evidence["files"][1]["id"] = self.evidence["files"][0]["id"]
        with self.assertRaisesRegex(ValueError, "duplicate Drive ID"):
            reconcile(self.snapshot, self.evidence)

    def test_size_hash_parent_and_pagination_fail(self):
        for key, value, pattern in [("size", "1", "size"), ("sha256Checksum", "", "SHA-256"),
                                    ("parents", ["incorrect"], "parent"), ("trashed", True, "trashed")]:
            with self.subTest(key=key):
                evidence = copy.deepcopy(self.evidence)
                evidence["files"][0][key] = value
                with self.assertRaisesRegex(ValueError, pattern):
                    reconcile(self.snapshot, evidence)
        self.evidence["pagination_complete"] = False
        with self.assertRaisesRegex(ValueError, "pagination"):
            reconcile(self.snapshot, self.evidence)

    def test_previous_hash_conflict_fails(self):
        self.evidence["files"][0]["sha256Checksum"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "Previously indexed file changed"):
            reconcile(self.snapshot, self.evidence, self.mirror)


if __name__ == "__main__":
    unittest.main()
