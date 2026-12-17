import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import preserve as p


class PreservationTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.vault = self.root / "vault"
        self.vault.mkdir()
        self.inputs = []
        self.editions = {}
        for day, version in [("2026-06-05", b"one"), ("2026-12-17", b"two")]:
            folder = self.root / day
            folder.mkdir()
            self.inputs.append(folder)
            self.editions[day] = {}
            for name, data in [("same.pdf", b"abc"), ("changed.pdf", version)]:
                (folder / name).write_bytes(data)
                self.editions[day][name] = {"sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data)}
        self.unique = p.objects(self.editions)
        self.release = self.vault / "v1"
        self.store = self.vault / "objects"
        self.output = self.root / "restored"
        self.files = {}
        for date in self.editions:
            for path in [date+".json", "mirror/"+date+".json", "mirror/"+date+".sha256"]:
                name = "project/data/" + path
                file = self.release / name
                file.parent.mkdir(exist_ok=True, parents=True)
                file.write_text(path)
                self.files[name] = p.sha256(file)

    def restore(self):
        p.restore(self.vault, self.release, self.files, self.editions, self.output)

    def test_two_versions_and_deduplication(self):
        p.populate(self.store, self.unique, self.inputs)
        self.assertEqual(len(list(self.store.iterdir())), 3)
        p.populate(self.store, self.unique, [])
        self.restore()
        for date, source in zip(self.editions, self.inputs):
            for file in source.iterdir():
                dest = self.output / date / p.ASSETS / file.name
                self.assertEqual(dest.read_bytes(), file.read_bytes())
                self.assertFalse(dest.samefile(self.store / p.sha256(file)))
        with self.assertRaisesRegex(ValueError, "already exists"):
            self.restore()

    def test_corruption_aborts_before_publication(self):
        p.populate(self.store, self.unique, self.inputs)
        file = next(self.store.iterdir())
        file.write_bytes(b"bad")
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            self.restore()
        self.assertFalse(self.output.exists())
        with self.assertRaisesRegex(ValueError, "SHA-256"):
            p.populate(self.store, self.unique, self.inputs)
        self.assertEqual(file.read_bytes(), b"bad")

    def test_missing_source_and_unsafe_paths(self):
        with self.assertRaisesRegex(ValueError, "No matching"):
            p.populate(self.store, self.unique, self.inputs[:1])
        for path in ["project/../name", "/tmp/project/file", "other/file", "extras/../../a"]:
            with self.assertRaisesRegex(ValueError, "Unsafe"):
                p.relative(path)

    def test_symlink_cannot_substitute_an_object(self):
        p.populate(self.store, self.unique, self.inputs)
        file = self.store / p.sha256(self.inputs[0] / "same.pdf")
        file.unlink()
        file.symlink_to(self.inputs[0] / "same.pdf")
        with self.assertRaisesRegex(ValueError, "Unavailable"):
            self.restore()
        self.assertFalse(self.output.exists())

    def test_manifest_receipt(self):
        path = self.release / "manifest.json"
        path.write_text(json.dumps({"objects": []}))
        receipt = p.sha256(path)
        (self.release / "manifest.sha256").write_text(receipt + "  manifest.json\n")
        with self.assertRaisesRegex(ValueError, "digest mismatch"):
            p.audit(self.release, {}, "a"*64)
        path.write_text("{}")
        with self.assertRaisesRegex(ValueError, "Corrupt manifest"):
            p.audit(self.release, {})

    def test_published_inventories(self):
        entries = p.objects(p.catalogue())
        self.assertEqual(len(entries), 602)
        self.assertEqual(sum(v[0] for v in entries.values()), 24815598935)
