import contextlib
import hashlib
import io
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch
import zipfile

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(REPO / "skills/3dweb/scripts"))
import model_stats
import prepare


class Sandbox(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = Path(folder.name) / "perfil de prueba"
        self.home.mkdir()
        self.base = self.home / ".agents/skills"
        self.google = self.home / ".gemini/config/skills"

    def run_script(self, file, *args, code=0):
        env = dict(os.environ, HOME=str(self.home), USERPROFILE=str(self.home),
                   CODEX_HOME=str(self.home / ".codex"), PYTHONUTF8="1")
        result = subprocess.run([sys.executable, "-B", str(file), *args], cwd=self.home,
                                capture_output=True, encoding="utf8", env=env, timeout=140)
        self.assertEqual(result.returncode, code, result.stderr + result.stdout)
        return result.stdout

    def test_check_writes_nothing(self):
        self.run_script(REPO / "install.py", "--check", code=1)
        self.assertEqual(list(self.home.iterdir()), [])

    def test_read_only_provides_context_without_installing(self):
        dest = self.base / prepare.BRIEF
        dest.mkdir(parents=True)
        (dest / "SKILL.md").write_bytes((prepare.HERE / "mejorar-preguntas.md").read_bytes())
        text = self.run_script(prepare.HERE / "prepare.py", "--read-only", code=0)
        self.assertIn(prepare.BRIEF, text)
        self.assertEqual(list(self.base.iterdir()), [dest])

    def test_offline_preserves_local_copy_and_installs_both(self):
        existing = self.base / "unslop/SKILL.md"
        existing.parent.mkdir(parents=True)
        original = "---\nname: unslop\n---\nPersonalizada"
        existing.write_text(original)
        for _ in range(2):
            self.run_script(REPO / "install.py", "--offline", code=1)
        self.assertEqual(existing.read_text(), original)
        self.assertTrue((self.base / "mejorar-preguntas/SKILL.md").is_file())
        for base in self.base, self.google:
            self.assertTrue((base / "3dweb/SKILL.md").is_file())
            self.assertTrue((base / "3dweb/assets/scroll-scene.mjs").is_file())
            self.assertTrue((base / "3dweb/scripts/review_glb.mjs").is_file())
            self.run_script(base / "3dweb/scripts/prepare.py", "--check", code=1)

    def test_broken_folder_is_preserved(self):
        partial = self.base / prepare.BRIEF
        partial.mkdir(parents=True)
        with contextlib.redirect_stderr(io.StringIO()), patch.object(prepare, "download") as dl:
            _, errors = prepare.resolve([self.base], [prepare.BRIEF], check=False)
        dl.assert_not_called()
        self.assertIn(prepare.BRIEF, errors)
        self.assertEqual(list(partial.iterdir()), [])

    def test_update_preserves_previous_installation_and_includes_css(self):
        current = self.base / "3dweb"
        current.mkdir(parents=True)
        old = "---\nname: 3dweb\n---\nMis ajustes"
        (current / "SKILL.md").write_text(old)
        args = ("--target", "codex", "--offline")
        self.run_script(REPO / "install.py", *args, code=1)
        self.assertEqual((current / "SKILL.md").read_text(), old)
        for _ in range(2):
            self.run_script(REPO / "install.py", "--update", *args, code=1)
        copies = list((self.home / ".3dweb/backups").rglob("SKILL.md"))
        self.assertEqual([p.read_text() for p in copies], [old])
        self.assertEqual((current / "assets/motion.css").read_bytes(),
                         (prepare.HERE.parent / "assets/motion.css").read_bytes())
        self.assertEqual((current / "assets/scroll-scene.mjs").read_bytes(),
                         (prepare.HERE.parent / "assets/scroll-scene.mjs").read_bytes())
        self.assertFalse(self.google.exists())

    def test_unavailable_network_keeps_other_skills(self):
        with (contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()),
              patch.object(prepare, "download", side_effect=TimeoutError("timeout"))):
            found, errors = prepare.resolve([self.base], list(prepare.PASSAGES))
        self.assertEqual(list(found), [prepare.BRIEF])
        self.assertEqual(set(errors), set(prepare.SOURCES))

    def test_archive_is_pinned_and_bounded_to_subtree(self):
        data = b"---\nname: example\n---\n"
        digest = hashlib.sha256(b"SKILL.md\0" + hashlib.sha256(data).digest()).hexdigest()
        source = dict(repo="example/tool", commit="abc", folder="example", sha256=digest)

        def archive(path, body):
            buf = io.BytesIO()
            with zipfile.ZipFile(buf, "w") as z:
                z.writestr("tool-abc/other/unused", "ignored")
                z.writestr("tool-abc/skills/example/" + path, body)
            return buf.getvalue()

        self.assertEqual(prepare.unpack(archive("SKILL.md", data), source), {"SKILL.md": data})
        for path, body in (("SKILL.md", b"changed"), ("../escape", data), ("C:/x", data)):
            with self.assertRaises(ValueError):
                prepare.unpack(archive(path, body), source)

    def test_all_focuses_sectors_and_cases_resolve_guides(self):
        for focus in prepare.FOCUSES:
            filename, *titles = prepare.FOCUSES[focus]
            with contextlib.redirect_stdout(io.StringIO()) as out:
                prepare.guide(filename, *titles)
            self.assertTrue(out.getvalue().strip(), focus)
        for sector in prepare.SECTORS:
            with contextlib.redirect_stdout(io.StringIO()) as out:
                prepare.guide("rubros", sector)
            self.assertTrue(out.getvalue().strip(), sector)
        for case in prepare.CASES:
            with contextlib.redirect_stdout(io.StringIO()) as out:
                prepare.guide("casos", case)
            self.assertTrue(out.getvalue().strip(), case)

    @unittest.skipUnless(os.getenv("TEST_3DWEB_NETWORK") == "1", "requiere GitHub")
    def test_clean_install_and_repair_from_installed_skill(self):
        self.run_script(REPO / "install.py")
        self.run_script(REPO / "install.py", "--check")
        for base in self.google, self.base:
            script = base / "3dweb/scripts/prepare.py"
            for focus in prepare.FOCUSES:
                output = self.run_script(script, "--focus", focus, "--offline")
                self.assertNotIn("Consulta ", output)
                self.assertNotIn(prepare.REACT, output)
                self.assertLess(len(output), 8000)
        (self.base / prepare.REACT).rename(self.home / "reserva")
        output = self.run_script(script, "--react")
        self.assertIn(prepare.REACT, output)
        self.assertNotIn("Consulta ", output)
        self.assertTrue((self.base / prepare.REACT / "SKILL.md").exists())

    def test_inventory(self):
        doc = {
            "asset": {"version": "2.0"},
            "accessors": [{"count": 12}, {"count": 9}],
            "meshes": [{"primitives": [{"indices": 0}, {"attributes": {"POSITION": 1}},
                                       {"mode": 5, "indices": 1}, {"mode": 1, "indices": 0}]}],
            "nodes": [{"mesh": 0}, {"mesh": 0}],
            "images": [{"bufferView": 0}, {"uri": "external.png"}],
            "bufferViews": [{"byteLength": 2048}],
        }
        payload = json.dumps(doc).encode()
        payload += b" " * (-len(payload) % 4)
        for kind in ("glb", "gltf"):
            path = self.home / f"test.{kind}"
            header = struct.pack("<4sIII4s", b"glTF", 2, len(payload)+20, len(payload), b"JSON")
            path.write_bytes(header + payload if kind == "glb" else payload)
            stats = model_stats.inventory(path)
            self.assertEqual(stats["triangles_by_mesh_total"], 4 + 3 + 7)
            self.assertEqual(stats["external_uris_excluded"], 1)
            self.assertEqual(stats["largest_image_views"][0]["bytes"], 2048)

    def test_truncated_model(self):
        path = self.home / "broken.glb"
        path.write_bytes(b"glTF")
        self.run_script(REPO / "skills/3dweb/scripts/model_stats.py", str(path), code=1)


if __name__ == "__main__":
    unittest.main()
