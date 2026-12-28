import re
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build_site import build, sources
from validate_snapshot import DATA, ROOT, inventory, read, sha256, snapshots


class ReleaseTests(unittest.TestCase):
    def test_manifest(self):
        self.assertEqual(read(DATA / "snapshots.json"), [inventory(p) for p in snapshots()])

    def test_site(self):
        self.assertEqual((ROOT / "web/data.js").read_text(encoding="utf-8"), build())
        links = [s["url"] for s in sources()]
        self.assertGreaterEqual(len(links), 18)
        self.assertEqual(len(set(links)), len(links))
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        self.assertIn('lang="en"', html)
        for link in re.findall(r'(?:src|href)="([^"]+)"', html):
            self.check_path(ROOT, link)

    def test_support_destination(self):
        account = "osintech"
        url = f"https://buymeacoffee.com/{account}"
        funding = (ROOT / ".github/FUNDING.yml").read_text(encoding="utf-8")
        self.assertEqual(funding.strip(), f"buy_me_a_coffee: {account}")
        readme = (ROOT / "README.md").read_text(encoding="utf-8")
        self.assertIn(f"[![Buy Me a Coffee](img/buy-me-a-coffee.svg)]({url})", readme)
        html = (ROOT / "index.html").read_text(encoding="utf-8")
        for tag in ("header", "footer"):
            block = html.split(f"<{tag}>", 1)[1].split(f"</{tag}>", 1)[0]
            self.assertIn(f'href="{url}"', block)
            self.assertIn('src="img/buy-me-a-coffee.svg"', block)

    def test_related_projects(self):
        readme = (ROOT / "README.md").read_text(encoding="utf-8").split("## Related projects")[1]
        page = (ROOT / "index.html").read_text(encoding="utf-8").split('id="related"')[1].split("</section>")[0]
        credits = (ROOT / "img/CREDITS.md").read_text(encoding="utf-8")
        for preview, url in (
            ("featured/fbi-photo-a006.webp", "https://war-gov-ufo-release-1.vercel.app/"),
            ("related/salem-1952.jpg", "http://ufoevidence.org/"),
            ("related/trace-directory.svg", "https://uaptrace.org/"),
        ):
            for text in (readme, page):
                self.assertIn(f'href="{url}"', text)
                self.assertIn(f'src="img/{preview}"', text)
            self.assertIn(f"]({url})", readme)
            self.assertIn(f"]({preview})", credits)
            data = (ROOT / "img" / preview).read_bytes()
            if preview.endswith(".svg"):
                self.assertTrue(data.startswith(b"<svg "))
            elif preview.endswith(".webp"):
                self.assertEqual(data[8:12], b"WEBP")
            else:
                self.assertTrue(data.startswith(b"\xff\xd8\xff"))

        for preview in ("eso1737b.jpg", "related/archive-regions.svg"):
            self.assertIn(f"](img/{preview})", readme)
            self.assertIn(f"]({preview})", credits)

    def test_archive_cover(self):
        name = "nasa-uap-vm5-apollo-12-1969.jpg"
        mirror = read(DATA / "mirror/2026-06-05.json")["files"][name]
        cover = ROOT / "img" / name
        self.assertEqual(cover.stat().st_size, mirror["bytes"])
        self.assertEqual(sha256(cover), mirror["sha256"])
        snapshot = read(DATA / "2026-06-05.json")
        record = next(row for row in snapshot["documents"]
                      if Path(row["download_path"]).name == name)
        for path in ("README.md",):
            content = (ROOT / path).read_text(encoding="utf-8")
            self.assertIn(f'src="img/{name}"', content)
            self.assertIn(record["detail_url"], content)
        credits = (ROOT / "img/CREDITS.md").read_text(encoding="utf-8")
        self.assertIn(record["download_url"], credits)

    def check_path(self, folder, link):
        if link.startswith(("https://", "http://ufoevidence.org/", "#")):
            return
        path = (folder / link.split("#")[0].split("?")[0]).resolve()
        self.assertTrue(path.is_relative_to(ROOT) and path.is_file(), link)

    def test_local_links(self):
        for folder in (ROOT, ROOT / "docs", ROOT / "data", ROOT / "img"):
            for path in folder.glob("*.md"):
                content = path.read_text(encoding="utf-8")
                for link in re.findall(r"\]\(([^)]+)\)", content):
                    self.check_path(folder, link)

    def test_version(self):
        version = (ROOT / "VERSION").read_text().strip()
        self.assertRegex(version, r"^\d+\.\d+\.\d+$")
        changes = (ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
        newest = re.search(r"^## (\d+\.\d+\.\d+) — (\d{4}-\d\d-\d\d)$", changes, re.M)
        self.assertEqual(newest[1], version)
        citation = (ROOT / "CITATION.cff").read_text(encoding="utf-8")
        self.assertIn(f'version: "{version}"', citation.splitlines())
        self.assertIn(f"date-released: {newest[2]}", citation.splitlines())

    def test_notebook_outputs(self):
        book = read(ROOT / "notebooks/archive_analysis.ipynb")
        cells = [c for c in book["cells"] if c["cell_type"] == "code"]
        self.assertEqual(len(cells), 5)
        for index, cell in enumerate(cells, 1):
            compile("".join(cell["source"]), "archive_analysis.ipynb", "exec")
            self.assertEqual(cell["execution_count"], index)
            self.assertTrue(cell["outputs"])
            self.assertTrue(all(o["output_type"] == "stream" for o in cell["outputs"]))
