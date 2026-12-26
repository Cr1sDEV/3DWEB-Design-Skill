import contextlib
import hashlib
import io
import json
import os
from pathlib import Path
import re
import shlex
import shutil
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


def resolve_three_module_url():
    env_path = os.getenv("THREE_MODULE_PATH")
    if env_path:
        path = Path(env_path)
        if not path.is_file():
            raise FileNotFoundError(f"THREE_MODULE_PATH no existe: {path}")
        return path.resolve().as_uri()
    fallback = REPO.parent / "alforja-cuero-tienda/vendor/three/three.module.js"
    return fallback.resolve().as_uri() if fallback.is_file() else ""


class Sandbox(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = Path(folder.name) / "perfil de prueba"
        self.home.mkdir()
        self.cache = self.home / ".3dweb/specialists"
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
        self.assertIn("--section <especialista> ?", text)
        self.assertEqual(list(self.base.iterdir()), [dest])

    def test_offline_preserves_local_copy_and_installs_both(self):
        existing = self.base / "unslop/SKILL.md"
        existing.parent.mkdir(parents=True)
        original = "---\nname: unslop\n---\nPersonalizada"
        existing.write_text(original)
        for _ in range(2):
            self.run_script(REPO / "install.py", "--offline", code=1)
        self.assertEqual(existing.read_text(), original)
        self.assertTrue((self.cache / "mejorar-preguntas/SKILL.md").is_file())
        self.assertFalse((self.base / "mejorar-preguntas").exists())
        for base in self.base, self.google:
            self.assertTrue((base / "3dweb/SKILL.md").is_file())
            self.assertTrue((base / "3dweb/assets/scroll-scene.mjs").is_file())
            self.assertTrue((base / "3dweb/assets/step-scene.mjs").is_file())
            self.assertTrue((base / "3dweb/assets/studio-3d.mjs").is_file())
            self.assertTrue((base / "3dweb/assets/models-3d.mjs").is_file())
            self.assertTrue((base / "3dweb/assets/stage-choreo.mjs").is_file())
            self.assertTrue((base / "3dweb/assets/ui-kit.mjs").is_file())
            self.assertTrue((base / "3dweb/assets/ui/commerce.mjs").is_file())
            self.assertTrue((base / "3dweb/assets/ui/conversion.mjs").is_file())
            self.assertTrue((base / "3dweb/assets/ui/galleries.mjs").is_file())
            self.assertTrue((base / "3dweb/assets/ui/inputs.mjs").is_file())
            self.assertTrue((base / "3dweb/assets/ui/navigation.mjs").is_file())
            self.assertTrue((base / "3dweb/assets/ui/pointer.mjs").is_file())
            self.assertTrue((base / "3dweb/references/componentes.md").is_file())
            self.assertTrue((base / "3dweb/references/conversion.md").is_file())
            self.assertTrue((base / "3dweb/references/pasos.md").is_file())
            self.assertTrue((base / "3dweb/scripts/review_glb.mjs").is_file())
            self.run_script(base / "3dweb/scripts/prepare.py", "--check", code=1)

    def test_install_workspace_target_and_orphan_file_detection(self):
        project = self.home / "mi-proyecto"
        project.mkdir()
        self.run_script(
            REPO / "install.py",
            "--target", "workspace",
            "--workspace", str(project),
            "--offline",
            code=1,
        )
        installed = project / ".agents/skills/3dweb"
        self.assertTrue((installed / "SKILL.md").is_file())
        self.assertTrue((installed / "assets/ui/navigation.mjs").is_file())
        self.assertTrue((installed / "assets/ui/conversion.mjs").is_file())
        self.assertTrue((installed / "references/conversion.md").is_file())
        self.assertFalse((project / ".agents/skills/mejorar-preguntas").exists())
        self.assertTrue((self.cache / "mejorar-preguntas/SKILL.md").is_file())

        orphan = installed / "assets/stale-unused.mjs"
        orphan.write_text("// orphan\n", encoding="utf-8")
        self.run_script(
            REPO / "install.py",
            "--target", "workspace",
            "--workspace", str(project),
            "--check",
            code=1,
        )
        self.run_script(
            REPO / "install.py",
            "--target", "workspace",
            "--workspace", str(project),
            "--update",
            "--offline",
            code=1,
        )
        self.assertFalse(orphan.exists())

    def test_install_workspace_update_outside_home(self):
        external_tmp = tempfile.TemporaryDirectory()
        self.addCleanup(external_tmp.cleanup)
        external_project = Path(external_tmp.name) / "proyecto-externo"
        external_project.mkdir()
        self.assertFalse(external_project.resolve().is_relative_to(self.home.resolve()))

        self.run_script(
            REPO / "install.py",
            "--target", "workspace",
            "--workspace", str(external_project),
            "--offline",
            code=1,
        )
        installed = external_project / ".agents/skills/3dweb"
        self.assertTrue((installed / "SKILL.md").is_file())

        old = "---\nname: 3dweb\n---\nPersonalizacion externa\n"
        (installed / "SKILL.md").write_text(old, encoding="utf-8")
        orphan = installed / "assets/obsolete-external.mjs"
        orphan.write_text("// orphan\n", encoding="utf-8")

        for _ in range(2):
            self.run_script(
                REPO / "install.py",
                "--target", "workspace",
                "--workspace", str(external_project),
                "--update",
                "--offline",
                code=1,
            )

        self.assertFalse(orphan.exists())
        self.assertEqual(
            (installed / "SKILL.md").read_bytes(),
            (REPO / "skills/3dweb/SKILL.md").read_bytes(),
        )
        backups = list((self.home / ".3dweb/backups").rglob("SKILL.md"))
        self.assertEqual(len(backups), 1)
        self.assertIn("external", backups[0].parts)
        self.assertEqual(backups[0].read_text(encoding="utf-8"), old)

    def test_install_bundles_every_non_pycache_skill_file(self):
        self.run_script(REPO / "install.py", "--target", "codex", "--offline", code=1)
        source_root = REPO / "skills/3dweb"
        dest_root = self.base / "3dweb"
        expected = {
            p.relative_to(source_root).as_posix()
            for p in source_root.rglob("*")
            if p.is_file() and not p.is_symlink() and "__pycache__" not in p.parts
        }
        installed = {
            p.relative_to(dest_root).as_posix()
            for p in dest_root.rglob("*")
            if p.is_file() and not p.is_symlink() and "__pycache__" not in p.parts
        }
        self.assertEqual(installed, expected)
        for rel in sorted(expected):
            self.assertEqual(
                (dest_root / rel).read_bytes(),
                (source_root / rel).read_bytes(),
                f"Contenido distinto al instalar: {rel}",
            )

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
        self.assertEqual((current / "assets/step-scene.mjs").read_bytes(),
                         (prepare.HERE.parent / "assets/step-scene.mjs").read_bytes())
        self.assertEqual((current / "assets/studio-3d.mjs").read_bytes(),
                         (prepare.HERE.parent / "assets/studio-3d.mjs").read_bytes())
        self.assertEqual((current / "assets/models-3d.mjs").read_bytes(),
                         (prepare.HERE.parent / "assets/models-3d.mjs").read_bytes())
        self.assertEqual((current / "assets/stage-choreo.mjs").read_bytes(),
                         (prepare.HERE.parent / "assets/stage-choreo.mjs").read_bytes())
        self.assertEqual((current / "assets/ui-kit.mjs").read_bytes(),
                         (prepare.HERE.parent / "assets/ui-kit.mjs").read_bytes())
        self.assertEqual((current / "assets/ui/conversion.mjs").read_bytes(),
                         (prepare.HERE.parent / "assets/ui/conversion.mjs").read_bytes())
        self.assertEqual((current / "assets/ui/navigation.mjs").read_bytes(),
                         (prepare.HERE.parent / "assets/ui/navigation.mjs").read_bytes())
        self.assertEqual((current / "references/componentes.md").read_bytes(),
                         (prepare.HERE.parent / "references/componentes.md").read_bytes())
        self.assertEqual((current / "references/conversion.md").read_bytes(),
                         (prepare.HERE.parent / "references/conversion.md").read_bytes())
        self.assertEqual((current / "references/pasos.md").read_bytes(),
                         (prepare.HERE.parent / "references/pasos.md").read_bytes())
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

    def test_context_budget_stays_compact(self):
        entry = (REPO / "skills/3dweb/SKILL.md").read_text(encoding="utf-8")
        self.assertLess(len(entry), 950)
        for focus in prepare.FOCUSES:
            out = self.run_script(prepare.HERE / "prepare.py", "--offline", "--focus", focus)
            self.assertLess(len(out), 2300, f"{focus} exceeded 2300 chars ({len(out)})")

    def test_prepare_compacts_output_without_losing_core_rules(self):
        model_out = self.run_script(prepare.HERE / "prepare.py", "--offline", "--focus", "model")
        self.assertNotIn("https://", model_out)
        self.assertNotIn("| --- |", model_out)
        for token in ("auditScene", "InstancedMesh", "RoomEnvironment", "BoxGeometry"):
            self.assertIn(token, model_out)
        ui_out = self.run_script(prepare.HERE / "prepare.py", "--offline", "--focus", "componentes", "micro")
        self.assertLess(len(ui_out), 4200, f"componentes+micro exceeded 4200 chars ({len(ui_out)})")
        for token in ("magnetPull", "codeSlots", "cursor: none", "accordionGallery"):
            self.assertIn(token, ui_out)
        conv_out = self.run_script(prepare.HERE / "prepare.py", "--offline", "--focus", "conversion")
        self.assertLess(len(conv_out), 2300, f"conversion exceeded 2300 chars ({len(conv_out)})")
        self.assertNotIn("https://", conv_out)
        for token in ("beforeAfter", "billingSwitch", "roiCalculator", "stickyDock", "slotPicker", "scrollHeader", "data-depth-stage", "data-faq-item"):
            self.assertIn(token, conv_out)
        self.assertEqual(prepare.select(["conversion"], react=False), ["cro", "copywriting", "accessibility"])
        oficio_out = self.run_script(prepare.HERE / "prepare.py", "--offline", "--focus", "oficio")
        self.assertLess(len(oficio_out), 2300, f"oficio exceeded 2300 chars ({len(oficio_out)})")
        self.assertNotIn("https://", oficio_out)
        for token in ("60/30/10", "craft.css", "--craft", "tabular-nums", "text-wrap: balance", "background-clip: text"):
            self.assertIn(token, oficio_out)
        self.assertEqual(
            prepare.select(["oficio"], react=False),
            ["unslop", "frontend-design", "copywriting", "better-ui", "better-typography"],
        )
        self.assertEqual(len(prepare.PASSAGES), 24)
        self.assertEqual(set(prepare.PASSAGES), set(prepare.SOURCES) | {prepare.BRIEF})
        self.assertIn("emil-design-eng", prepare.select(["motion"], react=False))
        self.assertIn("core-web-vitals", prepare.select(["perf"], react=False))
        self.assertIn("core-web-vitals", prepare.select(["audit"], react=False))
        craft_css = (REPO / "skills/3dweb/assets/craft.css").read_text(encoding="utf-8")
        for selector in (
            "[data-craft-page]", "[data-craft-display]", "[data-craft-prose]",
            "[data-craft-num]", "[data-craft-kicker]", "[data-craft-band]",
            "[data-craft-rule]", "[data-craft-split]", "[data-craft-spec-list]",
            "[data-craft-index]", "[data-craft-button]", "[data-craft-grain]",
            "[data-craft-media]", "[data-craft-overlay]", "[data-craft-field]",
            "[data-craft-table]", "overscroll-behavior: contain",
            "scroll-padding-block-start", "touch-action: manipulation",
            "box-sizing: border-box", "forced-colors: active",
            "prefers-reduced-motion: reduce",
        ):
            self.assertIn(selector, craft_css)
        for preset in ("editorial", "estudio", "clinica", "industrial", "boutique", "saas"):
            self.assertIn(f'[data-craft-preset="{preset}"]', craft_css)
        self.assertNotIn("cursor: none", craft_css)
        self.assertNotIn("overflow-x: clip", craft_css)

        # Verify WCAG 2.1 AA+ (>= 4.5:1) contrast mathematically across all craft.css presets and dark-theme combos
        def _rel_lum(hex_color):
            r, g, b = (int(hex_color[i:i + 2], 16) / 255.0 for i in (1, 3, 5))
            lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
            return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)

        def _contrast(c1, c2):
            l1, l2 = _rel_lum(c1), _rel_lum(c2)
            return (max(l1, l2) + 0.05) / (min(l1, l2) + 0.05)

        def _extract_tokens(block_prefix):
            m = re.search(re.escape(block_prefix) + r"\s*\{([^}]*)\}", craft_css)
            self.assertIsNotNone(m, f"Bloque ausente en craft.css: {block_prefix}")
            return dict(re.findall(r"(--craft-[a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})\b", m.group(1)))

        base_tokens = _extract_tokens(":where([data-craft-page])")
        dark_tokens = _extract_tokens(':where([data-craft-page][data-craft-theme="dark"]:not([data-craft-preset="estudio"]))')
        themes_to_check = {"default": base_tokens, "dark": {**base_tokens, **dark_tokens}}
        for preset in ("editorial", "estudio", "clinica", "industrial", "boutique", "saas"):
            p_toks = {**base_tokens, **_extract_tokens(f':where([data-craft-page][data-craft-preset="{preset}"])')}
            themes_to_check[preset] = p_toks
            if preset != "estudio":
                combo = {**p_toks, **dark_tokens}
                m_override = re.search(
                    re.escape(f':where([data-craft-page][data-craft-preset="{preset}"][data-craft-theme="dark"])') + r"\s*\{([^}]*)\}",
                    craft_css,
                )
                if m_override:
                    combo.update(dict(re.findall(r"(--craft-[a-z-]+)\s*:\s*(#[0-9a-fA-F]{6})\b", m_override.group(1))))
                themes_to_check[f"{preset}+dark"] = combo

        for theme_name, tok in themes_to_check.items():
            for fg_k, bg_k in (
                ("--craft-ink", "--craft-ground"),
                ("--craft-ink", "--craft-surface"),
                ("--craft-muted", "--craft-ground"),
                ("--craft-muted", "--craft-surface"),
                ("--craft-muted", "--craft-sunken"),
                ("--craft-accent-ink", "--craft-accent"),
                ("--craft-accent", "--craft-ground"),
                ("--craft-accent", "--craft-surface"),
                ("--craft-accent", "--craft-sunken"),
            ):
                ratio = _contrast(tok[fg_k], tok[bg_k])
                self.assertGreaterEqual(
                    ratio,
                    4.5,
                    f"WCAG AA contrast fail in {theme_name}: {fg_k} ({tok[fg_k]}) on {bg_k} ({tok[bg_k]}) = {ratio:.2f}:1",
                )

        motion_css = (REPO / "skills/3dweb/assets/motion.css").read_text(encoding="utf-8")
        self.assertIn("overscroll-behavior: contain", motion_css)
        self.assertIn("touch-action: manipulation", motion_css)

    def test_all_reference_sections_are_reachable_and_urls_preserved_in_cases(self):
        import re
        refs = REPO / "skills/3dweb/references"
        reached = [
            (fn + ".md", t.casefold())
            for fn, *titles in prepare.FOCUSES.values()
            for t in titles
        ]
        for md in sorted(refs.glob("*.md")):
            if md.name in ("rubros.md", "casos.md"):
                continue
            parts = re.split(r"(?m)^## ", md.read_text(encoding="utf-8-sig"))[1:]
            for part in parts:
                heading = part.splitlines()[0].strip()
                self.assertTrue(
                    any(md.name == fn and heading.casefold().startswith(t) for fn, t in reached),
                    f"Sección inalcanzable desde FOCUSES: {md.name} -> ## {heading}",
                )
        case_out = self.run_script(prepare.HERE / "prepare.py", "--offline", "--case", "fuego-rosa")
        self.assertIn("https://cr1sdev.github.io/Demos-Web/fuego-rosa/", case_out)
        malva_out = self.run_script(prepare.HERE / "prepare.py", "--offline", "--case", "malva")
        self.assertIn("https://kolpusites.com/es/malva/", malva_out)
        aura_out = self.run_script(prepare.HERE / "prepare.py", "--offline", "--case", "aura")
        self.assertIn("https://kolpusites.com/es/aura-residencies/", aura_out)
        aurora_out = self.run_script(prepare.HERE / "prepare.py", "--offline", "--case", "aurora")
        self.assertIn("## Aurora", aurora_out)
        self.assertNotIn("aura-residencies", aurora_out)
        rubro_out = self.run_script(prepare.HERE / "prepare.py", "--offline", "--rubro", "teclados")
        self.assertIn("https://clavhello.com/", rubro_out)
        clinica_out = self.run_script(prepare.HERE / "prepare.py", "--offline", "--rubro", "clinica")
        self.assertIn("https://kolpusites.com/es/malva/", clinica_out)
        list_out = self.run_script(prepare.HERE / "prepare.py", "--list")
        for key in ("focus:", "propose:", "rubro:", "case:", "specialists:"):
            self.assertIn(key, list_out)
        self.assertIn("threejs-react-three-fiber", prepare.select(["carrusel"], react=True))
        self.assertIn("threejs-react-three-fiber", prepare.select(["componentes"], react=True))

    def test_all_focuses_sectors_and_cases_resolve_guides(self):
        for focus in prepare.FOCUSES:
            filename, *titles = prepare.FOCUSES[focus]
            with contextlib.redirect_stdout(io.StringIO()) as out:
                prepare.guide(filename, *titles)
            self.assertTrue(out.getvalue().strip(), focus)
        for sector in prepare.SECTORS:
            with contextlib.redirect_stdout(io.StringIO()) as out:
                prepare.guide("rubros", sector, keep_urls=True)
            self.assertTrue(out.getvalue().strip(), sector)
        for case in prepare.CASES:
            with contextlib.redirect_stdout(io.StringIO()) as out:
                prepare.guide("casos", case, keep_urls=True)
            self.assertTrue(out.getvalue().strip(), case)

    def test_rubros_and_casos_reverse_reachability(self):
        refs = REPO / "skills/3dweb/references"
        rubro_headings = [
            part.splitlines()[0].strip()
            for part in re.split(r"(?m)^## ", (refs / "rubros.md").read_text(encoding="utf-8-sig"))[1:]
        ]
        self.assertEqual(len(rubro_headings), len(prepare.SECTORS))
        for heading in rubro_headings:
            self.assertTrue(
                any(heading.casefold().startswith(s.casefold()) for s in prepare.SECTORS),
                f"Sección inalcanzable desde SECTORS: rubros.md -> ## {heading}",
            )

        caso_headings = [
            part.splitlines()[0].strip()
            for part in re.split(r"(?m)^## ", (refs / "casos.md").read_text(encoding="utf-8-sig"))[1:]
        ]
        self.assertEqual(len(caso_headings), len(prepare.CASES))
        for heading in caso_headings:
            self.assertTrue(
                any(heading.casefold().startswith(c.casefold()) for c in prepare.CASES),
                f"Sección inalcanzable desde CASES: casos.md -> ## {heading}",
            )

    def test_focuses_routes_and_profiles_integrity(self):
        self.assertEqual(set(prepare.FOCUSES), set(prepare.ROUTES))
        for focus, specialists in prepare.ROUTES.items():
            for specialist in specialists:
                self.assertIn(
                    specialist,
                    prepare.PASSAGES,
                    f"Especialista desconocido en ROUTES[{focus!r}]: {specialist}",
                )

        for kind, data in prepare.PROFILES.items():
            tokens = shlex.split(data["foco"])
            self.assertTrue(tokens, f"PROFILES[{kind!r}]['foco'] vacío")
            i = 0
            while i < len(tokens):
                flag = tokens[i]
                i += 1
                if flag == "--focus":
                    vals = []
                    while i < len(tokens) and not tokens[i].startswith("--"):
                        vals.append(tokens[i])
                        i += 1
                    self.assertTrue(vals, f"PROFILES[{kind!r}] --focus sin valores")
                    for val in vals:
                        self.assertIn(val, prepare.FOCUSES, f"PROFILES[{kind!r}] foco inválido: {val}")
                elif flag == "--rubro":
                    self.assertLess(i, len(tokens), f"PROFILES[{kind!r}] --rubro sin valor")
                    self.assertIn(tokens[i], prepare.SECTORS, f"PROFILES[{kind!r}] rubro inválido: {tokens[i]}")
                    i += 1
                elif flag == "--case":
                    self.assertLess(i, len(tokens), f"PROFILES[{kind!r}] --case sin valor")
                    self.assertIn(tokens[i], prepare.CASES, f"PROFILES[{kind!r}] caso inválido: {tokens[i]}")
                    i += 1
                else:
                    self.fail(f"Bandera no reconocida en PROFILES[{kind!r}]['foco']: {flag}")

    def test_measure_context_budgets_offline(self):
        out = self.run_script(REPO / "tests/measure_context.py", "--budgets", code=0)
        self.assertIn("SKILL.md", out)
        self.assertIn("componentes + micro", out)
        self.assertIn("Summary: PASS", out)

    @unittest.skipUnless(shutil.which("node"), "requiere Node.js")
    def test_node_esm_unit_tests(self):
        js_tests = sorted(str(p) for p in (REPO / "tests/js").glob("*.test.mjs"))
        self.assertTrue(js_tests, "Se esperaban pruebas Node en tests/js/")
        result = subprocess.run(
            ["node", "--test", *js_tests],
            cwd=REPO,
            capture_output=True,
            encoding="utf8",
            timeout=40,
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)

    @unittest.skipUnless(os.getenv("TEST_3DWEB_NETWORK") == "1", "requiere GitHub")
    def test_clean_install_and_repair_from_installed_skill(self):
        self.run_script(REPO / "install.py")
        self.run_script(REPO / "install.py", "--check")
        for base in self.google, self.base:
            script = base / "3dweb/scripts/prepare.py"
            for focus in prepare.FOCUSES:
                output = self.run_script(script, "--focus", focus, "--offline")
                self.assertNotIn("Consultar ", output)
                self.assertNotIn(prepare.REACT, output)
                self.assertLess(len(output), 8000)
        (self.cache / prepare.REACT).rename(self.home / "reserva")
        output = self.run_script(script, "--react")
        self.assertIn(prepare.REACT, output)
        self.assertNotIn("Consultar ", output)
        self.assertTrue((self.cache / prepare.REACT / "SKILL.md").exists())

    @unittest.skipUnless(shutil.which("node"), "requiere Node.js")
    def test_step_scene_module_transitions_and_interruption(self):
        mod_url = (REPO / "skills/3dweb/assets/step-scene.mjs").as_uri()
        script = f"""
import assert from 'node:assert/strict';
import {{ stepScene, blendPose, easeStep }} from {json.dumps(mod_url)};

assert.equal(easeStep(0), 0);
assert.equal(easeStep(1), 1);

// Shortest arc & logarithmic zoom check
const mid = blendPose({{ az: 3.0, dist: 1, target: [0, 0, 0] }}, {{ az: -3.0, dist: 4, target: [2, 4, 6] }}, 0.5);
assert.ok(Math.abs(mid.az) > 3.0, 'expected shortest arc across PI boundary, got ' + mid.az);
assert.ok(Math.abs(mid.dist - 2) < 1e-9, 'expected log zoom midpoint 2, got ' + mid.dist);
assert.deepEqual(mid.target, [1, 2, 3]);

let clock = 0;
let queue = [];
const frames = [];
const motion = {{ matches: false, addEventListener() {{}}, removeEventListener() {{}} }};
const raf = (cb) => {{ const id = queue.length + 1; queue.push({{ id, cb }}); return id; }};
const caf = (id) => {{ queue = queue.filter((x) => x.id !== id); }};
const stepTo = (dtMs) => {{
  clock += dtMs;
  const batch = queue.splice(0, queue.length);
  for (const item of batch) item.cb(clock);
}};
const drain = (maxSteps = 40, dtMs = 60) => {{
  for (let i = 0; i < maxSteps && queue.length; i++) stepTo(dtMs);
}};

const steps = [
  {{ id: 'paso-1', az: 0, dist: 4, explode: 0 }},
  {{ id: 'paso-2', az: 1.2, dist: 6, explode: 1 }},
  {{ id: 'paso-3', az: 2.0, dist: 2, explode: 0.3 }},
  {{ id: 'paso-4', az: -1.0, dist: 4, explode: 0 }},
];

const tour = stepScene(steps, (state) => frames.push(state), {{
  duration: 0.4,
  inspectIn: 0.2,
  inspectOut: 0.2,
  motion,
  raf,
  caf,
  now: () => clock,
}});

// Initial frame settles cleanly at step 0 with no idle queue
stepTo(0);
assert.equal(frames.at(-1).index, 0);
assert.equal(frames.at(-1).moving, false);
assert.equal(queue.length, 0);

// Sequential advance & clamp at step 3
assert.equal(tour.next(), 1);
drain();
assert.equal(frames.at(-1).index, 1);
assert.equal(frames.at(-1).pose.explode, 1);
assert.equal(tour.next(), 2);
drain();
assert.equal(tour.next(), 3);
drain();
assert.equal(tour.next(), 3);
assert.equal(tour.prev(), 2);
drain();
assert.equal(tour.go('paso-1'), 0);
drain();
assert.equal(frames.at(-1).index, 0);

// Mid-transition interruption: start 0 -> 1, interrupt halfway with go(3)
tour.go(1);
stepTo(0);   // frame at startPose (0)
stepTo(80);  // advance
stepTo(80);  // ~40%
stepTo(40);  // 50%
const midState = frames.at(-1);
assert.ok(midState.t > 0.1 && midState.t < 0.9, 'expected mid-flight t, got ' + midState.t);
const interruptedExplode = midState.pose.explode;
const interruptedAz = midState.pose.az;

tour.go(3);
stepTo(0); // very first frame of interrupted jump to step 3 must start from visible pose
const firstJump = frames.at(-1);
assert.equal(firstJump.index, 3);
assert.ok(Math.abs(firstJump.pose.explode - interruptedExplode) < 1e-6, 'explode jumped on interrupt');
assert.ok(Math.abs(firstJump.pose.az - interruptedAz) < 1e-6, 'az jumped on interrupt');
drain();
assert.equal(frames.at(-1).index, 3);
assert.equal(frames.at(-1).moving, false);

// Part inspection preserves active step index
tour.inspect({{ part: 'wheel' }});
drain();
assert.equal(frames.at(-1).index, 3);
assert.equal(frames.at(-1).focus.part, 'wheel');
assert.equal(frames.at(-1).amount, 1);
tour.inspect(null);
drain();
assert.equal(frames.at(-1).index, 3);
assert.equal(frames.at(-1).amount, 0);
assert.equal(frames.at(-1).focus, null);

// Reduced motion snaps immediately
motion.matches = true;
tour.go(2);
stepTo(0);
assert.equal(frames.at(-1).index, 2);
assert.equal(frames.at(-1).t, 1);
assert.equal(frames.at(-1).moving, false);

// Destroy cancels pending frames
motion.matches = false;
tour.go(0);
assert.ok(queue.length > 0);
tour.destroy();
assert.equal(queue.length, 0);

// DOM bind() updates status, --step-progress, aria-current="step", disabled bounds & focus
const mkEl = (dataset = {{}}) => {{
  const listeners = {{}};
  const attrs = {{}};
  const vars = {{}};
  return {{
    dataset,
    attrs,
    vars,
    disabled: false,
    textContent: '',
    focused: false,
    style: {{ setProperty: (k, v) => {{ vars[k] = v; }} }},
    setAttribute: (k, v) => {{ attrs[k] = v; }},
    addEventListener: (t, fn) => {{ (listeners[t] ||= []).push(fn); }},
    focus() {{ this.focused = true; }},
    emit(t, ev = {{ preventDefault() {{}} }}) {{ for (const fn of listeners[t] || []) fn(ev); }},
  }};
}};
const btn0 = mkEl({{ step: '0' }}), btn1 = mkEl({{ step: '1' }}), btn2 = mkEl({{ step: '2' }}), btn3 = mkEl({{ step: '3' }});
const prevBtn = mkEl(), nextBtn = mkEl(), navEl = mkEl(), statusEl = mkEl(), barEl = mkEl();
const root = mkEl();
root.querySelectorAll = (sel) => ({{
  '[data-step]': [btn0, btn1, btn2, btn3],
  '[data-step-prev]': [prevBtn],
  '[data-step-next]': [nextBtn],
  '[data-step-nav]': [navEl],
  '[data-step-status]': [statusEl],
  '[data-step-progress]': [barEl],
}}[sel] || []);

const boundTour = stepScene(4, () => {{}}, {{ motion, raf, caf, now: () => clock }});
const unbind = boundTour.bind(root);
assert.equal(statusEl.textContent, 'Paso 1 de 4');
assert.equal(prevBtn.disabled, true);
assert.equal(nextBtn.disabled, false);
assert.equal(btn0.attrs['aria-current'], 'step');
assert.equal(barEl.vars['--step-progress'], '0.0000');

navEl.emit('keydown', {{ key: 'ArrowRight', preventDefault() {{}} }});
assert.equal(boundTour.current().index, 1);
assert.equal(statusEl.textContent, 'Paso 2 de 4');
assert.equal(prevBtn.disabled, false);
assert.equal(btn1.attrs['aria-current'], 'step');
assert.equal(btn1.focused, true);

navEl.emit('keydown', {{ key: 'End', preventDefault() {{}} }});
assert.equal(boundTour.current().index, 3);
assert.equal(statusEl.textContent, 'Paso 4 de 4');
assert.equal(nextBtn.disabled, true);
assert.equal(btn3.focused, true);
drain();
assert.equal(barEl.vars['--step-progress'], '1.0000');
unbind();
boundTour.destroy();
console.log('step-scene assertions passed');
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            capture_output=True, encoding="utf8", timeout=20,
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("step-scene assertions passed", result.stdout)

    @unittest.skipUnless(shutil.which("node"), "requiere Node.js")
    def test_studio_3d_module_bevel_fit_and_audit(self):
        mod_url = (REPO / "skills/3dweb/assets/studio-3d.mjs").as_uri()
        script = f"""
import assert from 'node:assert/strict';
import {{ fitDistance, auditScene }} from {json.dumps(mod_url)};

// Portrait mobile needs farther camera distance than desktop landscape to avoid cropping
const desktopDist = fitDistance(1.5, 16 / 9, 34, 1.08);
const mobileDist = fitDistance(1.5, 9 / 16, 34, 1.08);
assert.ok(mobileDist > desktopDist * 1.4, 'mobile distance should exceed desktop: ' + mobileDist + ' vs ' + desktopDist);

const makeGroup = (children) => ({{
  traverse(fn) {{
    fn(this);
    for (const c of children) c.traverse ? c.traverse(fn) : fn(c);
  }},
}});

// 1. Generic raw BoxGeometry + unlit metal + single material + no shadow must FAIL audit
const flatMat = {{ roughness: 0.4, metalness: 0.8, color: {{ getHex: () => 0x555555 }} }};
const rawBox = () => ({{ isMesh: true, visible: true, geometry: {{ type: 'BoxGeometry', attributes: {{ position: {{ array: [0, 1, 2] }} }} }}, material: flatMat, userData: {{}} }});
const genericRoot = makeGroup([rawBox(), rawBox(), rawBox(), rawBox()]);
const bad = auditScene(genericRoot, {{ scene: {{ environment: null }} }});
assert.equal(bad.ok, false);
assert.ok(bad.issues.some((m) => /BoxGeometry/.test(m)), 'expected BoxGeometry issue: ' + bad.issues);
assert.ok(bad.issues.some((m) => /scene\\.environment/.test(m)), 'expected missing env issue: ' + bad.issues);
assert.ok(bad.issues.some((m) => /menos de 2 materiales/.test(m)), 'expected flat material issue: ' + bad.issues);
assert.ok(bad.hints.some((m) => /sombra de contacto/.test(m)), 'expected shadow hint: ' + bad.hints);

// 2. Crafted multi-material beveled scene + environment + contact shadow + InstancedMesh + partId must PASS
const shellMat = {{ roughness: 0.36, metalness: 0.45, color: {{ getHex: () => 0xd5cec2 }} }};
const brassMat = {{ roughness: 0.22, metalness: 0.90, color: {{ getHex: () => 0xb48a48 }} }};
const goodRoot = makeGroup([
  {{ isMesh: true, visible: true, geometry: {{ type: 'ExtrudeGeometry', attributes: {{ position: {{ array: [0, 1, 2] }} }} }}, material: shellMat, userData: {{ partId: 'chasis' }} }},
  {{ isMesh: true, visible: true, isInstancedMesh: true, geometry: {{ type: 'ExtrudeGeometry', attributes: {{ position: {{ array: [0, 1, 2] }} }} }}, material: brassMat, userData: {{ partId: 'perilla' }} }},
  {{ isMesh: true, visible: true, geometry: {{ type: 'LatheGeometry', attributes: {{ position: {{ array: [0, 1, 2] }} }} }}, material: brassMat, userData: {{ partId: 'dial' }} }},
  {{ isMesh: true, visible: true, geometry: {{ type: 'PlaneGeometry' }}, material: {{ transparent: true }}, userData: {{ skipPick: true, isContactShadow: true }} }},
]);
const good = auditScene(goodRoot, {{ scene: {{ environment: {{ isTexture: true }} }} }});
assert.equal(good.ok, true, 'expected crafted scene to pass, got issues: ' + good.issues);
assert.equal(good.stats.hasShadow, true);
assert.equal(good.stats.instanced, 1);
assert.equal(good.stats.partIds.length, 3);
assert.equal(good.hints.length, 0);

// 3. NaN geometry must be caught
const nanRoot = makeGroup([
  {{ isMesh: true, visible: true, geometry: {{ type: 'BufferGeometry', attributes: {{ position: {{ array: [0, Number.NaN, 1] }} }} }}, material: shellMat, userData: {{}} }},
]);
const nanAudit = auditScene(nanRoot);
assert.equal(nanAudit.ok, false);
assert.ok(nanAudit.issues.some((m) => /NaN/.test(m)));
console.log('studio-3d assertions passed');
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            capture_output=True, encoding="utf8", timeout=20,
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("studio-3d assertions passed", result.stdout)

    @unittest.skipUnless(shutil.which("node"), "requiere Node.js")
    def test_studio_3d_module_sculpt_helpers_pbr_and_orbit_viewer(self):
        mod_url = (REPO / "skills/3dweb/assets/studio-3d.mjs").as_uri()
        three_url = resolve_three_module_url()
        script = f"""
import assert from 'node:assert/strict';
import {{
  latheProfile,
  extrudeProfile,
  tubeArc,
  instanceTransforms,
  surfaceTextures,
  pbrMaterial,
  createOrbitViewer,
  auditScene,
}} from {json.dumps(mod_url)};

const threeUrl = {json.dumps(three_url)};
let THREE;
if (threeUrl) {{
  THREE = await import(threeUrl);
}} else {{
  class Vector2 {{ constructor(x = 0, y = 0) {{ this.x = x; this.y = y; }} }}
  class Vector3 {{
    constructor(x = 0, y = 0, z = 0) {{ this.x = x; this.y = y; this.z = z; this.isVector3 = true; }}
    set(x, y, z) {{ this.x = x; this.y = y; this.z = z; return this; }}
    clone() {{ return new Vector3(this.x, this.y, this.z); }}
  }}
  class Shape {{
    constructor() {{ this.ops = []; }}
    moveTo(x, y) {{ this.ops.push(['M', x, y]); }}
    lineTo(x, y) {{ this.ops.push(['L', x, y]); }}
    closePath() {{ this.ops.push(['Z']); }}
  }}
  class LatheGeometry {{
    constructor(pts, segments, phiStart, phiLength) {{
      this.type = 'LatheGeometry'; this.pts = pts; this.segments = segments; this.phiLength = phiLength;
      this.centered = false; this.normals = false;
      this.attributes = {{ position: {{ array: new Float32Array([0, 0, 0, 1, 1, 0]) }} }};
    }}
    center() {{ this.centered = true; }}
    computeVertexNormals() {{ this.normals = true; }}
    dispose() {{}}
  }}
  class ExtrudeGeometry {{
    constructor(shape, opts) {{
      this.type = 'ExtrudeGeometry'; this.shape = shape; this.opts = opts;
      this.centered = false; this.normals = false;
      this.attributes = {{ position: {{ array: new Float32Array([0, 0, 0, 1, 1, 1]) }} }};
    }}
    center() {{ this.centered = true; }}
    computeVertexNormals() {{ this.normals = true; }}
    dispose() {{}}
  }}
  class CatmullRomCurve3 {{ constructor(pts, closed) {{ this.pts = pts; this.closed = closed; }} }}
  class TubeGeometry {{
    constructor(curve, tubular, radius, radial, closed) {{
      this.type = 'TubeGeometry'; this.curve = curve; this.tubular = tubular;
      this.radius = radius; this.radial = radial; this.closed = closed; this.normals = false;
      this.attributes = {{ position: {{ array: new Float32Array([0, 0, 0, 1, 0, 0]) }} }};
    }}
    computeVertexNormals() {{ this.normals = true; }}
    dispose() {{}}
  }}
  class Object3D {{
    constructor() {{
      this.position = new Vector3();
      this.rotation = {{ x: 0, y: 0, z: 0, set(x, y, z) {{ this.x = x; this.y = y; this.z = z; }} }};
      this.scale = new Vector3(1, 1, 1);
      this.matrix = {{ elements: [], clone() {{ return {{ elements: [...this.elements] }}; }} }};
    }}
    updateMatrix() {{
      this.matrix = {{
        pos: [this.position.x, this.position.y, this.position.z],
        rot: [this.rotation.x, this.rotation.y, this.rotation.z],
        scale: [this.scale.x, this.scale.y, this.scale.z],
        clone() {{ return {{ ...this }}; }},
      }};
    }}
  }}
  class InstancedMesh {{
    constructor(geometry, material, count) {{
      this.isMesh = true; this.isInstancedMesh = true; this.visible = true;
      this.geometry = geometry; this.material = material; this.count = count;
      this.matrices = new Array(count); this.instanceMatrix = {{ needsUpdate: false }};
      this.userData = {{}};
    }}
    setMatrixAt(i, m) {{ this.matrices[i] = m; }}
    computeBoundingSphere() {{}}
  }}
  class MeshStandardMaterial {{
    constructor(p = {{}}) {{ Object.assign(this, p); this.type = 'MeshStandardMaterial'; this.userData = {{}}; }}
    dispose() {{}}
  }}
  class MeshPhysicalMaterial extends MeshStandardMaterial {{
    constructor(p = {{}}) {{ super(p); this.type = 'MeshPhysicalMaterial'; }}
  }}
  class CanvasTexture {{
    constructor(canvas) {{
      this.canvas = canvas;
      this.repeat = {{ set(x, y) {{ this.x = x; this.y = y; }} }};
    }}
    dispose() {{}}
  }}
  THREE = {{
    Vector2, Vector3, Shape, LatheGeometry, ExtrudeGeometry, CatmullRomCurve3,
    TubeGeometry, Object3D, InstancedMesh, MeshStandardMaterial, MeshPhysicalMaterial,
    CanvasTexture, RepeatWrapping: 1000,
  }};
}}

// 1. latheProfile
const latheGeo = latheProfile(THREE, [[0.01, 0], [0.25, 0.1], [0.2, 0.4], [0.01, 0.45]], {{ segments: 24, center: true }});
assert.equal(latheGeo.type, 'LatheGeometry');
assert.ok(latheGeo.attributes.position.array.length > 0);
latheGeo.dispose?.();

// 2. extrudeProfile (both array of [x, y] and THREE.Shape)
const extArr = extrudeProfile(THREE, [[0, 0], [1, 0], [1, 0.5], [0, 0.5]], {{ depth: 0.2, bevel: 0.02, segments: 2, center: true }});
assert.equal(extArr.type, 'ExtrudeGeometry');
assert.ok(extArr.attributes.position.array.length > 0);
extArr.dispose?.();

const customShape = new THREE.Shape();
customShape.moveTo(-0.4, -0.2);
customShape.lineTo(0.4, -0.2);
customShape.lineTo(0.3, 0.2);
customShape.lineTo(-0.3, 0.2);
customShape.closePath();
const extShape = extrudeProfile(THREE, customShape, {{ depth: 0.08, bevel: 0, center: false }});
assert.equal(extShape.type, 'ExtrudeGeometry');
extShape.dispose?.();

// 3. tubeArc (tuple points, Vector3 points, and <2 points guard)
const tubeA = tubeArc(THREE, [[-0.5, 0, 0], [0, 0.4, 0], [0.5, 0, 0]], {{ radius: 0.04, tubular: 16, radial: 8 }});
assert.equal(tubeA.type, 'TubeGeometry');
assert.ok(tubeA.attributes.position.array.length > 0);
tubeA.dispose?.();

const tubeB = tubeArc(THREE, [new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.5, 0.2)], {{ radius: 0.02, closed: true }});
assert.equal(tubeB.type, 'TubeGeometry');
tubeB.dispose?.();

assert.throws(() => tubeArc(THREE, [[0, 0, 0]]), /al menos 2 puntos/);

// 4. instanceTransforms (object form + tuple form + partId + needsUpdate)
const instGeo = latheProfile(THREE, [[0.01, 0], [0.05, 0.02], [0.01, 0.04]], {{ segments: 8 }});
const instMat = pbrMaterial(THREE, 'brushedMetal');
const instMesh = instanceTransforms(THREE, instGeo, instMat, [
  {{ pos: [1, 2, 3], rot: [0, 0.5, 0], scale: 1.5 }},
  [4, 5, 6, 0.1, 0.2, 0.3],
  [7, 8, 9, 0, 0, 0, 2],
], {{ partId: 'rivets' }});
assert.equal(instMesh.isInstancedMesh, true);
assert.equal(instMesh.count, 3);
assert.equal(instMesh.userData.partId, 'rivets');
assert.ok(
  instMesh.instanceMatrix.needsUpdate === true || instMesh.instanceMatrix.version >= 1,
  'expected instanceMatrix to be marked for GPU upload',
);
if (typeof THREE.Matrix4 === 'function' && typeof instMesh.getMatrixAt === 'function') {{
  const m0 = new THREE.Matrix4();
  const m1 = new THREE.Matrix4();
  instMesh.getMatrixAt(0, m0);
  instMesh.getMatrixAt(1, m1);
  assert.deepEqual([m0.elements[12], m0.elements[13], m0.elements[14]], [1, 2, 3]);
  assert.deepEqual([m1.elements[12], m1.elements[13], m1.elements[14]], [4, 5, 6]);
}}
instGeo.dispose?.();
instMat.dispose?.();

// 5. surfaceTextures without document returns null; with mock document supports grain/brushed/weave
assert.equal(surfaceTextures(THREE, {{ kind: 'weave' }}), null);

const canvases = [];
globalThis.document = {{
  createElement(tag) {{
    assert.equal(tag, 'canvas');
    const c = {{
      width: 0,
      height: 0,
      lastImage: null,
      getContext(kind) {{
        assert.equal(kind, '2d');
        return {{
          createImageData: (w, h) => ({{ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }}),
          putImageData: (img) => {{ c.lastImage = img; }},
        }};
      }},
    }};
    canvases.push(c);
    return c;
  }},
}};

try {{
  for (const kind of ['grain', 'brushed', 'weave']) {{
    const tex = surfaceTextures(THREE, {{ kind, size: 32, repeat: 4, seed: 1234 }});
    assert.ok(tex, 'expected CanvasTexture for ' + kind);
    assert.equal(tex.wrapS, THREE.RepeatWrapping);
    assert.equal(tex.repeat.x, 4);
    const pixels = canvases.at(-1).lastImage.data;
    const vals = new Set();
    for (let i = 0; i < pixels.length; i += 4) {{
      assert.equal(pixels[i + 3], 255);
      vals.add(pixels[i]);
    }}
    assert.ok(vals.size > 10, 'expected tonal variation for ' + kind);
    tex.dispose?.();
  }}

  // 6. pbrMaterial across all 9 presets + unknown fallback + texture:false
  const presets = ['leather', 'brushedMetal', 'anodized', 'mattePlastic', 'ceramic', 'wood', 'fabric', 'glass', 'rubber'];
  for (const preset of presets) {{
    const m = pbrMaterial(THREE, preset);
    assert.equal(m.userData.preset, preset);
    if (preset === 'glass') {{
      assert.equal(m.bumpMap ?? null, null);
      assert.ok(m.roughness <= 0.1);
    }} else {{
      assert.ok(m.bumpMap, 'expected bumpMap on preset ' + preset);
      m.bumpMap.dispose?.();
    }}
    m.dispose?.();
  }}
  const noTex = pbrMaterial(THREE, 'fabric', {{ texture: false, roughness: 0.77 }});
  assert.equal(noTex.bumpMap ?? null, null);
  assert.equal(noTex.roughness, 0.77);
  noTex.dispose?.();

  const fallbackMat = pbrMaterial(THREE, 'unknownPreset');
  assert.equal(fallbackMat.userData.preset, 'mattePlastic');
  fallbackMat.bumpMap?.dispose?.();
  fallbackMat.dispose?.();
}} finally {{
  delete globalThis.document;
}}

// 7. createOrbitViewer fallback (missing canvas & throwing WebGL) + active viewer lifecycle & dispose
const fallbacks = [];
const fbNoCanvas = createOrbitViewer(THREE, null, null, {{ onFallback: (e) => fallbacks.push(e.reason) }});
assert.equal(fbNoCanvas.ok, false);
assert.equal(fbNoCanvas.studio, null);
assert.equal(fallbacks.at(-1), 'no-canvas');
assert.equal(fbNoCanvas.zoomBy(0.8), 1);
fbNoCanvas.setPose({{ az: 1 }});
fbNoCanvas.pause(true);
fbNoCanvas.reset();
fbNoCanvas.dispose();

const makeMockCanvas = () => {{
  const listeners = new Map();
  return {{
    width: 640,
    height: 480,
    clientWidth: 640,
    clientHeight: 480,
    style: {{}},
    listeners,
    getBoundingClientRect: () => ({{ left: 0, top: 0, width: 640, height: 480 }}),
    addEventListener(type, fn) {{
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    }},
    removeEventListener(type, fn) {{
      listeners.get(type)?.delete(fn);
    }},
    emit(type, ev = {{}}) {{
      for (const fn of [...(listeners.get(type) || [])]) fn({{ type, ...ev }});
    }},
  }};
}};

const throwingThree = {{
  WebGLRenderer: class {{ constructor() {{ throw new Error('no webgl'); }} }},
}};
const fbNoGl = createOrbitViewer(throwingThree, makeMockCanvas(), null, {{ onFallback: (e) => fallbacks.push(e.reason) }});
assert.equal(fbNoGl.ok, false);
assert.equal(fallbacks.at(-1), 'webgl-unavailable');

let renders = 0;
let disposedRenderer = false;
let envDisposed = false;
const mockThree = {{
  ACESFilmicToneMapping: 4,
  SRGBColorSpace: 'srgb',
  WebGLRenderer: class {{
    setPixelRatio() {{}}
    setSize() {{}}
    render() {{ renders++; }}
    dispose() {{ disposedRenderer = true; }}
  }},
  Scene: class {{ constructor() {{ this.children = []; }} add(...a) {{ this.children.push(...a); }} }},
  PerspectiveCamera: class {{
    constructor(fov, aspect, near, far) {{
      this.fov = fov; this.aspect = aspect; this.near = near; this.far = far;
      this.position = {{ x: 0, y: 0, z: 0, set(x, y, z) {{ this.x = x; this.y = y; this.z = z; }} }};
    }}
    updateProjectionMatrix() {{}}
    lookAt() {{}}
  }},
  DirectionalLight: class {{ constructor() {{ this.position = {{ set() {{}} }}; }} }},
  PMREMGenerator: class {{
    fromScene() {{ return {{ texture: {{ isTexture: true }}, dispose() {{ envDisposed = true; }} }}; }}
    dispose() {{}}
  }},
}};
class FakeRoomEnv {{}}

const canvas = makeMockCanvas();
let rafSeq = 0;
const rafMap = new Map();
const raf = (cb) => {{ const id = ++rafSeq; rafMap.set(id, cb); return id; }};
const caf = (id) => {{ rafMap.delete(id); }};
const motion = {{ matches: false, addEventListener() {{}}, removeEventListener() {{}} }};
const picked = [];
const viewer = createOrbitViewer(mockThree, canvas, {{ name: 'demo' }}, {{
  RoomEnvironment: FakeRoomEnv,
  autoRotate: true,
  motion,
  raf,
  caf,
  now: () => 16,
  partPickerFn: () => () => ({{ object: {{ userData: {{ partId: 'dial' }} }} }}),
  onPartSelect: (id) => picked.push(id),
}});

assert.equal(viewer.ok, true);
assert.equal(canvas.style.touchAction, 'pan-y pinch-zoom');
assert.ok(renders >= 1);
assert.ok(rafMap.size === 1);

viewer.setPose({{ az: 1.2, el: 0.4, zoom: 0.8, instant: true }});
assert.ok(Math.abs(viewer.state().az - 1.2) < 1e-6);
assert.ok(Math.abs(viewer.state().zoom - 0.8) < 1e-6);

// Zoom clamps cleanly within [minZoom, maxZoom]
assert.equal(viewer.zoomBy(0.1), 0.55);
assert.equal(viewer.zoomBy(10), 1.95);

// Tap triggers part selection
canvas.emit('pointerdown', {{ isPrimary: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 200, clientY: 200 }});
canvas.emit('pointerup', {{ isPrimary: true, button: 0, pointerId: 1, pointerType: 'mouse', clientX: 201, clientY: 200 }});
assert.deepEqual(picked, ['dial']);

// Vertical touch gesture yields to page scroll instead of orbiting
const azBeforeTouch = viewer.state().az;
canvas.emit('pointerdown', {{ isPrimary: true, button: 0, pointerId: 2, pointerType: 'touch', clientX: 100, clientY: 100 }});
canvas.emit('pointermove', {{ pointerId: 2, pointerType: 'touch', clientX: 102, clientY: 140 }});
canvas.emit('pointerup', {{ pointerId: 2, pointerType: 'touch', clientX: 102, clientY: 140 }});
assert.equal(viewer.state().az, azBeforeTouch);

// Pause cancels scheduled RAF; resume reschedules; reset restores initial pose
viewer.pause(true);
assert.equal(viewer.state().paused, true);
assert.equal(rafMap.size, 0);
viewer.pause(false);
assert.equal(viewer.state().paused, false);
viewer.reset(true);
assert.equal(viewer.state().zoom, 1);

// Dispose cleans RAF, listeners & studio resources
viewer.dispose();
assert.equal(rafMap.size, 0);
assert.equal(disposedRenderer, true);
assert.equal(envDisposed, true);
for (const set of canvas.listeners.values()) assert.equal(set.size, 0);

// 8. auditScene sculptedRatio, isolated rawBox hint, >=6 meshes without InstancedMesh hint, flat roughness hint
const makeGroup = (children) => ({{ traverse(fn) {{ fn(this); for (const c of children) fn(c); }} }});
const mA = {{ roughness: 0.3, metalness: 0.8, color: {{ getHex: () => 0x222222 }} }};
const mB = {{ roughness: 0.7, metalness: 0.1, color: {{ getHex: () => 0xcccccc }} }};
const mixedRoot = makeGroup([
  {{ isMesh: true, visible: true, geometry: {{ type: 'ExtrudeGeometry' }}, material: mA, userData: {{ partId: 'a' }} }},
  {{ isMesh: true, visible: true, geometry: {{ type: 'LatheGeometry' }}, material: mB, userData: {{ partId: 'b' }} }},
  {{ isMesh: true, visible: true, geometry: {{ type: 'TubeGeometry' }}, material: mA, userData: {{ partId: 'c' }} }},
  {{ isMesh: true, visible: true, geometry: {{ type: 'ExtrudeGeometry' }}, material: mB, userData: {{ partId: 'd' }} }},
  {{ isMesh: true, visible: true, geometry: {{ type: 'LatheGeometry' }}, material: mA, userData: {{ partId: 'e' }} }},
  {{ isMesh: true, visible: true, geometry: {{ type: 'BoxGeometry' }}, material: mB, userData: {{ partId: 'f' }} }},
  {{ isMesh: true, visible: true, geometry: {{ type: 'PlaneGeometry' }}, material: {{ transparent: true }}, userData: {{ skipPick: true, isContactShadow: true }} }},
]);
const mixedAudit = auditScene(mixedRoot, {{ scene: {{ environment: {{ isTexture: true }} }} }});
assert.equal(mixedAudit.ok, true);
assert.ok(Math.abs(mixedAudit.stats.sculptedRatio - 5 / 6) < 1e-6);
assert.equal(mixedAudit.stats.rawBoxes, 1);
assert.ok(mixedAudit.hints.some((h) => /BoxGeometry crudos/.test(h)), 'expected isolated rawBox hint: ' + mixedAudit.hints);
assert.ok(mixedAudit.hints.some((h) => /InstancedMesh/.test(h)), 'expected >=6 meshes no-instanced hint: ' + mixedAudit.hints);

const flatRoughRoot = makeGroup([
  {{ isMesh: true, visible: true, geometry: {{ type: 'ExtrudeGeometry' }}, material: mB, userData: {{ partId: 'a' }} }},
  {{ isMesh: true, visible: true, geometry: {{ type: 'LatheGeometry' }}, material: mB, userData: {{ partId: 'b' }} }},
]);
const flatRoughAudit = auditScene(flatRoughRoot);
assert.ok(flatRoughAudit.hints.some((h) => /rugosidad/.test(h)), 'expected roughness variation hint: ' + flatRoughAudit.hints);

console.log('studio-3d sculpt, pbr & orbit viewer assertions passed');
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            capture_output=True, encoding="utf8", timeout=20,
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("studio-3d sculpt, pbr & orbit viewer assertions passed", result.stdout)

    @unittest.skipUnless(shutil.which("node"), "requiere Node.js")
    def test_studio_3d_agx_dispose_stats_and_pbr_physical(self):
        mod_url = (REPO / "skills/3dweb/assets/studio-3d.mjs").as_uri()
        script = f"""
import assert from 'node:assert/strict';
import {{ createStudio, disposeObject, renderStats, pbrMaterial }} from {json.dumps(mod_url)};

// 1. createStudio toneMapping: AgXToneMapping default + fallback to ACESFilmicToneMapping
const makeMockThree = (extra = {{}}) => ({{
  ACESFilmicToneMapping: 4,
  SRGBColorSpace: 'srgb',
  WebGLRenderer: class {{
    setPixelRatio() {{}}
    setSize() {{}}
    render() {{}}
    dispose() {{}}
  }},
  Scene: class {{ add() {{}} }},
  PerspectiveCamera: class {{
    constructor() {{ this.position = {{ set() {{}} }}; }}
    updateProjectionMatrix() {{}}
  }},
  DirectionalLight: class {{ constructor() {{ this.position = {{ set() {{}} }}; }} }},
  ...extra,
}});
const mockCanvas = {{ clientWidth: 320, clientHeight: 240, addEventListener() {{}}, removeEventListener() {{}} }};

const agxThree = makeMockThree({{ AgXToneMapping: 6, NeutralToneMapping: 7, NoToneMapping: 0 }});
const stAgx = createStudio(agxThree, mockCanvas);
assert.equal(stAgx.renderer.toneMapping, 6);
stAgx.dispose();

const stAces = createStudio(agxThree, mockCanvas, {{ toneMapping: 'aces' }});
assert.equal(stAces.renderer.toneMapping, 4);
stAces.dispose();

const stNeutral = createStudio(agxThree, mockCanvas, {{ toneMapping: 'neutral' }});
assert.equal(stNeutral.renderer.toneMapping, 7);
stNeutral.dispose();

const stNone = createStudio(agxThree, mockCanvas, {{ toneMapping: 'none' }});
assert.equal(stNone.renderer.toneMapping, 0);
stNone.dispose();

const stNum = createStudio(agxThree, mockCanvas, {{ toneMapping: 99 }});
assert.equal(stNum.renderer.toneMapping, 99);
stNum.dispose();

const legacyThree = makeMockThree(); // no AgXToneMapping -> fallback to ACES
const stFallback = createStudio(legacyThree, mockCanvas, {{ toneMapping: 'agx' }});
assert.equal(stFallback.renderer.toneMapping, 4);
stFallback.dispose();

// 2. disposeObject: deduplication, material arrays, 10+ texture slots, envMap excluded, children fallback
assert.deepEqual(disposeObject(null), {{ geometries: 0, materials: 0, textures: 0, instanced: 0 }});

const mkDisposable = (extra = {{}}) => {{
  const obj = {{ count: 0, dispose() {{ this.count++; }}, ...extra }};
  return obj;
}};
const sharedGeo = mkDisposable();
const uniqueGeo = mkDisposable();
const sharedOrmTex = mkDisposable({{ isTexture: true }});
const mapTex = mkDisposable({{ isTexture: true }});
const normalTex = mkDisposable({{ isTexture: true }});
const bumpTex = mkDisposable({{ isTexture: true }});
const emissiveTex = mkDisposable({{ isTexture: true }});
const alphaTex = mkDisposable({{ isTexture: true }});
const ccNormalTex = mkDisposable({{ isTexture: true }});
const sheenColorTex = mkDisposable({{ isTexture: true }});
const envTex = mkDisposable({{ isTexture: true }});

const matA = mkDisposable({{
  map: mapTex,
  normalMap: normalTex,
  roughnessMap: sharedOrmTex,
  metalnessMap: sharedOrmTex,
  aoMap: sharedOrmTex,
  bumpMap: bumpTex,
  emissiveMap: emissiveTex,
  alphaMap: alphaTex,
  clearcoatNormalMap: ccNormalTex,
  sheenColorMap: sheenColorTex,
  envMap: envTex,
}});
const matB = mkDisposable({{ map: mapTex }});

const treeWithTraverse = {{
  traverse(fn) {{
    fn(this);
    fn({{ geometry: sharedGeo, material: matA }});
    fn({{ geometry: sharedGeo, material: [matA, matB] }});
    fn({{ geometry: uniqueGeo, material: matB }});
  }},
}};
const counts = disposeObject(treeWithTraverse);
assert.deepEqual(counts, {{ geometries: 2, materials: 2, textures: 8, instanced: 0 }});
assert.equal(sharedGeo.count, 1);
assert.equal(uniqueGeo.count, 1);
assert.equal(matA.count, 1);
assert.equal(matB.count, 1);
assert.equal(sharedOrmTex.count, 1);
assert.equal(mapTex.count, 1);
assert.equal(ccNormalTex.count, 1);
assert.equal(sheenColorTex.count, 1);
assert.equal(envTex.count, 0, 'envMap must not be disposed by disposeObject');

// Plain children tree without traverse()
const childGeo = mkDisposable();
const childMat = mkDisposable();
const plainTree = {{ children: [{{ geometry: childGeo, material: childMat }}] }};
assert.deepEqual(disposeObject(plainTree), {{ geometries: 1, materials: 1, textures: 0, instanced: 0 }});
assert.equal(childGeo.count, 1);
assert.equal(childMat.count, 1);

// 3. renderStats: safe zeros + populated info
assert.deepEqual(renderStats(null), {{ calls: 0, triangles: 0, geometries: 0, textures: 0, programs: 0 }});
assert.deepEqual(renderStats({{}}), {{ calls: 0, triangles: 0, geometries: 0, textures: 0, programs: 0 }});
assert.deepEqual(
  renderStats({{
    info: {{
      render: {{ calls: 14, triangles: 32400 }},
      memory: {{ geometries: 9, textures: 5 }},
      programs: [{{}}, {{}}, {{}}],
    }},
  }}),
  {{ calls: 14, triangles: 32400, geometries: 9, textures: 5, programs: 3 }},
);
assert.equal(renderStats({{ info: {{ programs: 7 }} }}).programs, 7);

// 4. pbrMaterial: clearcoat on ceramic/wood & sheen on fabric/leather + MeshStandardMaterial fallback
class MeshStandardMaterial {{
  constructor(p = {{}}) {{ Object.assign(this, p); this.type = 'MeshStandardMaterial'; this.userData = {{}}; }}
}}
class MeshPhysicalMaterial extends MeshStandardMaterial {{
  constructor(p = {{}}) {{ super(p); this.type = 'MeshPhysicalMaterial'; }}
}}
const physThree = {{ MeshStandardMaterial, MeshPhysicalMaterial }};
const stdThree = {{ MeshStandardMaterial }};

const ceramic = pbrMaterial(physThree, 'ceramic', {{ texture: false }});
assert.equal(ceramic.type, 'MeshPhysicalMaterial');
assert.ok(ceramic.clearcoat > 0 && ceramic.clearcoatRoughness > 0);

const wood = pbrMaterial(physThree, 'wood', {{ texture: false }});
assert.equal(wood.type, 'MeshPhysicalMaterial');
assert.ok(wood.clearcoat > 0 && wood.clearcoatRoughness > 0);

const fabric = pbrMaterial(physThree, 'fabric', {{ texture: false }});
assert.equal(fabric.type, 'MeshPhysicalMaterial');
assert.ok(fabric.sheen > 0 && fabric.sheenRoughness > 0 && fabric.sheenColor !== undefined);

const leather = pbrMaterial(physThree, 'leather', {{ texture: false }});
assert.equal(leather.type, 'MeshPhysicalMaterial');
assert.ok(leather.sheen > 0 && leather.sheenRoughness > 0 && leather.sheenColor !== undefined);

for (const preset of ['ceramic', 'wood', 'fabric', 'leather']) {{
  const fb = pbrMaterial(stdThree, preset, {{ texture: false }});
  assert.equal(fb.type, 'MeshStandardMaterial');
  assert.equal(fb.clearcoat, undefined);
  assert.equal(fb.sheen, undefined);
}}

console.log('studio-3d agx, dispose, stats & physical pbr assertions passed');
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            capture_output=True, encoding="utf8", timeout=20,
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("studio-3d agx, dispose, stats & physical pbr assertions passed", result.stdout)

    @unittest.skipUnless(shutil.which("node"), "requiere Node.js")
    def test_models_3d_archetypes_pass_audit_and_lifecycle(self):
        models_url = (REPO / "skills/3dweb/assets/models-3d.mjs").as_uri()
        studio_url = (REPO / "skills/3dweb/assets/studio-3d.mjs").as_uri()
        three_url = resolve_three_module_url()
        script = f"""
import assert from 'node:assert/strict';
import {{ MODEL_PRESETS, createArchetype }} from {json.dumps(models_url)};
import {{ auditScene }} from {json.dumps(studio_url)};

const threeUrl = {json.dumps(three_url)};
let THREE;
if (threeUrl) {{
  THREE = await import(threeUrl);
}} else {{
  class Color {{
    constructor(v = 0) {{ this.hex = v; }}
    setHex(v) {{ this.hex = v; return this; }}
    set(v) {{ this.hex = v; return this; }}
    getHex() {{ return this.hex; }}
  }}
  class Vector2 {{ constructor(x = 0, y = 0) {{ this.x = x; this.y = y; }} }}
  class Vector3 {{
    constructor(x = 0, y = 0, z = 0) {{ this.x = x; this.y = y; this.z = z; }}
    set(x, y, z) {{ this.x = x; this.y = y; this.z = z; return this; }}
    length() {{ return Math.hypot(this.x, this.y, this.z); }}
  }}
  class BaseGeo {{
    constructor(type) {{
      this.type = type;
      this.attributes = {{ position: {{ array: new Float32Array([0, 0, 0, 1, 1, 1]) }} }};
    }}
    center() {{}}
    translate() {{}}
    rotateY() {{}}
    computeVertexNormals() {{}}
    dispose() {{}}
  }}
  class Shape {{
    constructor() {{ this.holes = []; }}
    moveTo() {{}} lineTo() {{}} absarc() {{}} quadraticCurveTo() {{}} closePath() {{}}
  }}
  class Path extends Shape {{}}
  class Object3D {{
    constructor() {{
      this.children = [];
      this.parent = null;
      this.visible = true;
      this.userData = {{}};
      this.position = new Vector3();
      this.rotation = {{ x: 0, y: 0, z: 0, set(x, y, z) {{ this.x = x; this.y = y; this.z = z; }} }};
      this.scale = new Vector3(1, 1, 1);
      this.matrix = {{}};
    }}
    add(...items) {{ for (const c of items) {{ c.parent = this; this.children.push(c); }} return this; }}
    traverse(fn) {{ fn(this); for (const c of this.children) c.traverse(fn); }}
    updateMatrix() {{}}
    updateMatrixWorld() {{}}
  }}
  class Group extends Object3D {{}}
  class Mesh extends Object3D {{
    constructor(geometry, material) {{ super(); this.isMesh = true; this.geometry = geometry; this.material = material; }}
  }}
  class InstancedMesh extends Mesh {{
    constructor(geometry, material, count) {{
      super(geometry, material);
      this.isInstancedMesh = true; this.count = count;
      this.instanceMatrix = {{ needsUpdate: false }};
    }}
    setMatrixAt() {{}}
  }}
  class Mat {{
    constructor(p = {{}}) {{
      this.roughness = p.roughness ?? 0.5;
      this.metalness = p.metalness ?? 0;
      this.color = new Color(p.color ?? 0xffffff);
      this.emissive = new Color(p.emissive ?? 0);
      Object.assign(this, p, {{ color: this.color, emissive: this.emissive }});
    }}
    dispose() {{}}
  }}
  THREE = {{
    Vector2, Vector3, Shape, Path, Object3D, Group, Mesh, InstancedMesh,
    MeshBasicMaterial: Mat, MeshStandardMaterial: Mat, MeshPhysicalMaterial: Mat,
    ExtrudeGeometry: class extends BaseGeo {{ constructor() {{ super('ExtrudeGeometry'); }} }},
    LatheGeometry: class extends BaseGeo {{ constructor() {{ super('LatheGeometry'); }} }},
    TubeGeometry: class extends BaseGeo {{ constructor() {{ super('TubeGeometry'); }} }},
    CylinderGeometry: class extends BaseGeo {{ constructor() {{ super('CylinderGeometry'); }} }},
    TorusGeometry: class extends BaseGeo {{ constructor() {{ super('TorusGeometry'); }} }},
    PlaneGeometry: class extends BaseGeo {{ constructor() {{ super('PlaneGeometry'); }} }},
    CatmullRomCurve3: class {{ constructor(pts) {{ this.pts = pts; }} }},
  }};
}}

const names = Object.keys(MODEL_PRESETS);
assert.deepEqual(names, ['electronics', 'vessel', 'leather', 'keydeck']);

const samplePoses = {{
  electronics: {{ dial: 0.75, tilt: 0.8 }},
  vessel: {{ capLift: 0.9 }},
  leather: {{ flap: 0.85 }},
  keydeck: {{ press: 1, knob: 0.5 }},
}};

const summary = {{}};
for (const name of names) {{
  const preset = MODEL_PRESETS[name];
  assert.ok(preset.finishes.length >= 3, 'expected >= 3 finishes for ' + name);

  const model = createArchetype(THREE, name);
  assert.ok(model.root, name + ' missing root');
  assert.ok(Number.isFinite(model.radius) && model.radius > 0.2, name + ' invalid radius: ' + model.radius);
  assert.ok(Object.keys(model.parts).length >= 3, name + ' missing parts');

  const audit = auditScene(model.root, {{ scene: {{ environment: {{ isTexture: true }} }}, minMaterials: 3 }});
  assert.equal(audit.ok, true, name + ' audit failed: ' + JSON.stringify(audit));
  assert.equal(audit.stats.rawBoxes, 0, name + ' rawBoxes != 0');
  assert.ok(audit.stats.instanced >= 1, name + ' instanced < 1');
  assert.equal(audit.stats.hasShadow, true, name + ' missing shadow');
  assert.ok(audit.stats.materials >= 3, name + ' materials < 3');
  assert.ok(audit.stats.partIds.length >= 3, name + ' partIds < 3');
  assert.equal(audit.stats.sculptedRatio, 1, name + ' sculptedRatio != 1');
  assert.deepEqual(audit.issues, [], name + ' had issues');
  assert.deepEqual(audit.hints, [], name + ' had hints');

  for (const finishId of preset.finishes) {{
    assert.equal(model.setFinish(finishId), finishId);
  }}
  model.setFinish({{ base: preset.defaultFinish }});

  const posed = model.setPose(samplePoses[name]);
  assert.ok(posed && typeof posed === 'object');
  const clamped = model.setPose(Object.fromEntries(preset.poses.map((k) => [k, 5])));
  for (const k of preset.poses) assert.equal(clamped[k], 1);

  const postAudit = auditScene(model.root, {{ scene: {{ environment: {{ isTexture: true }} }}, minMaterials: 3 }});
  assert.equal(postAudit.ok, true, name + ' post-pose audit failed');

  model.dispose();
  model.dispose(); // idempotent double dispose

  summary[name] = {{ radius: model.radius, ...audit.stats }};
}}

assert.throws(() => createArchetype(THREE, 'nonexistent'), /Arquetipo 3D desconocido/);
console.log('models-3d assertions passed ' + JSON.stringify(summary));
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            capture_output=True, encoding="utf8", timeout=20,
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("models-3d assertions passed", result.stdout)

    @unittest.skipUnless(shutil.which("node"), "requiere Node.js")
    def test_stage_choreo_module_milestones_drawer_and_reveal(self):
        mod_url = (REPO / "skills/3dweb/assets/stage-choreo.mjs").as_uri()
        script = f"""
import assert from 'node:assert/strict';
import {{ milestoneTrack, steppedDrawer }} from {json.dumps(mod_url)};

const hits = [];
const nodes = [{{ dataset: {{}} }}, {{ dataset: {{}} }}, {{ dataset: {{}} }}, {{ dataset: {{}} }}];
const track = milestoneTrack(nodes, (s) => hits.push(s), {{ observe: false, scanMs: 0 }});

const s1 = track.trigger(0);
assert.equal(s1.count, 1);
assert.equal(s1.allDone, false);
assert.equal(nodes[0].dataset.milestone, 'done');

track.trigger(2);
track.trigger(1);
assert.equal(track.state().count, 3);
assert.deepEqual(track.state().visited, [0, 1, 2]);
const s4 = track.trigger(3);
assert.equal(s4.count, 4);
assert.equal(s4.progress, 1);
assert.equal(s4.allDone, true);

track.reset();
assert.equal(track.state().count, 0);
assert.equal(nodes[0].dataset.milestone, 'idle');
track.destroy();

// Stepped drawer moves mechanically across stages 0..4 and finishes at 0% offset
const vars = {{}};
const drawerEl = {{ dataset: {{}}, style: {{ setProperty: (k, v) => {{ vars[k] = v; }} }} }};
const drawer = steppedDrawer(drawerEl, {{ total: 4, steps: 6, peek: 0.88 }});
assert.equal(drawerEl.dataset.drawerStage, '0');
assert.equal(vars['--drawer-offset'], '88.00%');
drawer.set(2);
assert.equal(drawerEl.dataset.drawerStage, '2');
assert.equal(vars['--drawer-offset'], '44.00%');
drawer.finish(12);
assert.equal(drawerEl.dataset.drawerStage, '4');
assert.equal(vars['--drawer-offset'], '0.00%');
assert.equal(vars['--drawer-steps'], '12');
console.log('stage-choreo assertions passed');
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            capture_output=True, encoding="utf8", timeout=20,
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("stage-choreo assertions passed", result.stdout)

    @unittest.skipUnless(shutil.which("node"), "requiere Node.js")
    def test_stage_choreo_frame_scrub_and_column_parallax(self):
        mod_url = (REPO / "skills/3dweb/assets/stage-choreo.mjs").as_uri()
        script = f"""
import assert from 'node:assert/strict';
import {{ frameIndex, coverRect, frameScrub, columnParallax }} from {json.dumps(mod_url)};

// frameIndex clamps safely and maps 0..1 across frames
assert.equal(frameIndex(0, 11), 0);
assert.equal(frameIndex(0.5, 11), 5);
assert.equal(frameIndex(1, 11), 10);
assert.equal(frameIndex(-0.5, 11), 0);
assert.equal(frameIndex(2, 11), 10);
assert.equal(frameIndex(0.5, 1), 0);

// coverRect preserves aspect ratio for cover and contain
const cov = coverRect(1600, 900, 400, 400, 'cover');
assert.ok(Math.abs(cov.dh - 400) < 1e-6 && cov.dw > 400 && cov.dx < 0);
const con = coverRect(1600, 900, 400, 400, 'contain');
assert.ok(Math.abs(con.dw - 400) < 1e-6 && con.dh < 400 && con.dy > 0);
const port = coverRect(900, 1600, 800, 400, 'cover');
assert.ok(Math.abs(port.dw - 800) < 1e-6 && port.dh > 400 && port.dy < 0);

// frameScrub with mock canvas and deferred loader
const draws = [];
const ctx = {{ clearRect() {{}}, drawImage: (img, dx, dy, dw, dh) => draws.push({{ id: img.id, dx, dy, dw, dh }}) }};
const canvas = {{ width: 400, height: 400, getContext: () => ctx }};
const pending = new Map();
const loadImage = (url) => new Promise((resolve, reject) => {{ pending.set(url, {{ resolve, reject }}); }});
const mediaListeners = [];
const media = {{
  matches: false,
  addEventListener: (_, fn) => mediaListeners.push(fn),
  removeEventListener: (_, fn) => {{
    const idx = mediaListeners.indexOf(fn);
    if (idx >= 0) mediaListeners.splice(idx, 1);
  }},
}};
const motion = {{ matches: false }};

const scrub = frameScrub(canvas, {{
  count: 11,
  src: (i) => `desk-${{i}}.webp`,
  mobileSrc: (i) => `mob-${{i}}.webp`,
  preload: 0,
  staticFrame: 0,
  media,
  motion,
  loadImage,
}});

// Load frame 0
scrub.render(0);
assert.ok(pending.has('desk-0.webp'));
pending.get('desk-0.webp').resolve({{ id: 'desk-0', naturalWidth: 1600, naturalHeight: 900 }});
await Promise.resolve();
await Promise.resolve();
assert.equal(scrub.state().drawn, 0);
assert.equal(draws.at(-1).id, 'desk-0');

// Jump to 0.5 (frame 5) while pending -> draws nearest loaded (frame 0), no blank flash
const beforeCount = draws.length;
scrub.render(0.5);
assert.equal(scrub.state().index, 5);
assert.equal(scrub.state().drawn, 0);
assert.equal(draws.length, beforeCount + 1);
assert.equal(draws.at(-1).id, 'desk-0');

// Resolve frame 5 -> automatically redraws frame 5
pending.get('desk-5.webp').resolve({{ id: 'desk-5', naturalWidth: 1600, naturalHeight: 900 }});
await Promise.resolve();
await Promise.resolve();
assert.equal(scrub.state().drawn, 5);
assert.equal(draws.at(-1).id, 'desk-5');

// Switch media to mobile variant
media.matches = true;
scrub.render(0.5);
assert.equal(scrub.state().mobile, true);
assert.ok(pending.has('mob-5.webp'));
pending.get('mob-5.webp').resolve({{ id: 'mob-5', naturalWidth: 900, naturalHeight: 1200 }});
await Promise.resolve();
await Promise.resolve();
assert.equal(draws.at(-1).id, 'mob-5');

// Reduced motion snaps to staticFrame (0)
motion.matches = true;
scrub.render(0.9);
assert.equal(scrub.state().index, 0);

// Queue one more pending mobile load, destroy, then resolve -> must NOT draw after destroy
motion.matches = false;
scrub.render(0.8);
assert.ok(pending.has('mob-8.webp'));
const countBeforeDestroy = draws.length;
scrub.destroy();
pending.get('mob-8.webp').resolve({{ id: 'mob-8', naturalWidth: 900, naturalHeight: 1200 }});
await Promise.resolve();
await Promise.resolve();
assert.equal(draws.length, countBeforeDestroy);
assert.equal(mediaListeners.length, 0);

// columnParallax desktop, mobile cutoff & reduced motion
let w = 1440;
const colMotion = {{ matches: false }};
const left = {{ style: {{ transform: '' }}, dataset: {{ parallaxSpeed: '-0.35' }} }};
const right = {{ style: {{ transform: '' }}, dataset: {{ parallaxSpeed: '-1' }} }};
const px = columnParallax([left, right], {{ maxShift: 48, minWidth: 769, width: () => w, motion: colMotion }});

assert.deepEqual(px.update(1), [-16.8, -48]);
assert.equal(left.style.transform, 'translate3d(0, -16.8px, 0)');
assert.equal(right.style.transform, 'translate3d(0, -48px, 0)');

w = 390;
assert.deepEqual(px.update(1), [0, 0]);
assert.equal(left.style.transform, '');
assert.equal(right.style.transform, '');

w = 1440;
colMotion.matches = true;
assert.deepEqual(px.update(1), [0, 0]);
assert.equal(left.style.transform, '');
assert.equal(right.style.transform, '');

console.log('stage-choreo scrub & parallax assertions passed');
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            capture_output=True, encoding="utf8", timeout=20,
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("stage-choreo scrub & parallax assertions passed", result.stdout)

    @unittest.skipUnless(shutil.which("node"), "requiere Node.js")
    def test_stage_choreo_scroll_spine_stops_and_reduced_motion(self):
        mod_url = (REPO / "skills/3dweb/assets/stage-choreo.mjs").as_uri()
        script = f"""
import assert from 'node:assert/strict';
import {{ scrollSpine }} from {json.dumps(mod_url)};

const mkEl = () => {{
  const attrs = {{}};
  const vars = {{}};
  return {{
    dataset: {{}},
    attrs,
    vars,
    style: {{
      strokeDasharray: '',
      strokeDashoffset: '',
      opacity: '',
      setProperty: (k, v) => {{ vars[k] = v; }},
    }},
    setAttribute: (k, v) => {{ attrs[k] = v; }},
  }};
}};

const pathEl = {{
  ...mkEl(),
  getTotalLength: () => 400,
  getPointAtLength: (d) => ({{ x: 20, y: d }}),
}};
const dotEl = mkEl();
const stopNodes = [mkEl(), mkEl(), mkEl()];
const hits = [];
const motion = {{ matches: false }};

const spine = scrollSpine(pathEl, {{
  dotEl,
  stops: [
    {{ at: 0.2, el: stopNodes[0] }},
    {{ at: 0.5, el: stopNodes[1] }},
    {{ at: 0.9, el: stopNodes[2] }},
  ],
  motion,
  onStop: (s) => hits.push(s.index),
}});

const s0 = spine.update(0);
assert.equal(s0.offset, 400);
assert.equal(s0.activeStop, -1);
assert.equal(dotEl.attrs.cx, '20');
assert.equal(dotEl.attrs.cy, '0');
assert.equal(dotEl.style.opacity, '1');

const sMid = spine.update(0.5);
assert.equal(sMid.offset, 200);
assert.equal(pathEl.style.strokeDashoffset, '200');
assert.equal(dotEl.attrs.cy, '200');
assert.equal(dotEl.vars['--spine-y'], '200px');
assert.equal(stopNodes[0].dataset.spineActive, 'true');
assert.equal(stopNodes[0].dataset.spineCurrent, 'false');
assert.equal(stopNodes[1].dataset.spineActive, 'true');
assert.equal(stopNodes[1].dataset.spineCurrent, 'true');
assert.equal(stopNodes[2].dataset.spineActive, 'false');
assert.deepEqual(hits, [1]);

// Same stop index must not re-fire onStop
spine.update(0.6);
assert.deepEqual(hits, [1]);

const sEnd = spine.update(1);
assert.equal(sEnd.offset, 0);
assert.equal(sEnd.activeStop, 2);
assert.deepEqual(hits, [1, 2]);

// Reduced motion keeps full static connector, hides dot, still updates semantic stops
motion.matches = true;
const sRed = spine.update(0.25);
assert.equal(sRed.reduced, true);
assert.equal(sRed.offset, 0);
assert.equal(pathEl.style.strokeDashoffset, '0');
assert.equal(dotEl.style.opacity, '0');
assert.equal(sRed.activeStop, 0);
assert.equal(stopNodes[0].dataset.spineCurrent, 'true');
assert.equal(stopNodes[1].dataset.spineActive, 'false');

spine.reset();
assert.equal(spine.state().progress, 0);
assert.equal(spine.state().activeStop, -1);
assert.equal(pathEl.style.strokeDashoffset, '400');
assert.equal(stopNodes[0].dataset.spineActive, 'false');
assert.equal(dotEl.style.opacity, '0');

console.log('stage-choreo scrollSpine assertions passed');
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            capture_output=True, encoding="utf8", timeout=20,
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("stage-choreo scrollSpine assertions passed", result.stdout)

    def test_propose_profiles_offer_three_curated_options(self):
        for expected in ("clinica", "servicios", "b2b"):
            self.assertIn(expected, prepare.PROFILES)
        outputs = {}
        for kind in prepare.PROFILES:
            out = self.run_script(prepare.HERE / "prepare.py", "--offline", "--propose", kind)
            self.assertIn("A ·", out, kind)
            self.assertIn("B ·", out, kind)
            self.assertIn("C ·", out, kind)
            self.assertIn("Evitar:", out, kind)
            self.assertIn("Pregunta al usuario", out, kind)
            self.assertLess(len(out), 2000, f"{kind} proposal exceeded 2000 chars ({len(out)})")
            outputs[kind] = out
        for token in ("beforeAfter", "slotPicker", "stickyDock", "--case malva"):
            self.assertIn(token, outputs["clinica"])
        for token in ("scrollHeader", "roiCalculator", "billingSwitch", "--case twokeys"):
            self.assertIn(token, outputs["servicios"])
        for token in ("scrollHeader", "roiCalculator", "data-compare-col", "--rubro legal"):
            self.assertIn(token, outputs["b2b"])

    @unittest.skipUnless(shutil.which("node"), "requiere Node.js")
    def test_ui_kit_module_carousel_code_slots_micro_and_reticle(self):
        mod_url = (REPO / "skills/3dweb/assets/ui-kit.mjs").as_uri()
        css_text = (REPO / "skills/3dweb/assets/motion.css").read_text(encoding="utf-8")
        self.assertNotIn("cursor: none", css_text)
        self.assertNotIn("cursor:none", css_text)
        script = f"""
import assert from 'node:assert/strict';
import {{
  circularCarousel,
  codeSlots,
  rubberSegment,
  spotlightGrid,
  scrollStack,
  foldSend,
  tearTicket,
  signalOrb,
  targetReticle,
}} from {json.dumps(mod_url)};

const mkEl = (extra = {{}}) => {{
  const attrs = {{}};
  const vars = {{}};
  const listeners = {{}};
  return {{
    dataset: {{}},
    attrs,
    vars,
    textContent: '',
    value: '',
    disabled: false,
    tabIndex: 0,
    focused: false,
    style: {{ transform: '', setProperty: (k, v) => {{ vars[k] = v; }} }},
    setAttribute: (k, v) => {{ attrs[k] = v; }},
    addEventListener: (t, fn) => {{ (listeners[t] ||= []).push(fn); }},
    removeEventListener: (t, fn) => {{ listeners[t] = (listeners[t] || []).filter((f) => f !== fn); }},
    emit: (t, ev = {{ preventDefault() {{}} }}) => {{ for (const fn of listeners[t] || []) fn(ev); }},
    focus() {{ this.focused = true; }},
    ...extra,
  }};
}};

// 1. circularCarousel shortest-arc navigation, drag & reduced-motion tilt
const cItems = [mkEl(), mkEl(), mkEl(), mkEl()];
const cRoot = mkEl({{ querySelectorAll: () => cItems }});
const motion = {{ matches: false }};
const car = circularCarousel(cRoot, {{ radius: 320, tilt: -6, motion }});
assert.equal(car.state().index, 0);
assert.equal(cItems[0].dataset.front, 'true');
car.prev();
assert.equal(car.state().index, 3);
assert.equal(car.state().angle, -90);
car.drag(100);
assert.equal(typeof car.state().angle, 'number');
car.release();
motion.matches = true;
car.go(1);
assert.equal(cRoot.vars['--carousel-tilt'], '0deg');
car.destroy();

// 2. codeSlots 6-digit paste, filtering, backspace, error & success lock
const slots = Array.from({{ length: 6 }}, () => mkEl());
const live = mkEl();
const input = mkEl();
const codeRoot = mkEl({{
  querySelectorAll: () => slots,
  querySelector: (sel) => (sel === '[data-code-input]' ? input : sel === '[data-code-live]' ? live : null),
}});
let completed = '';
const otp = codeSlots(codeRoot, {{ length: 6, onComplete: (v) => {{ completed = v; }} }});
otp.type('a');
assert.equal(otp.value(), '');
otp.type('4');
otp.type('8');
otp.backspace();
assert.equal(otp.value(), '4');
otp.paste('12-34 5678');
assert.equal(otp.value(), '123456');
assert.equal(completed, '123456');
otp.setStatus('error', 'Código incorrecto');
assert.equal(codeRoot.dataset.codeStatus, 'error');
assert.equal(live.textContent, 'Código incorrecto');
otp.type('9');
assert.equal(codeRoot.dataset.codeStatus, 'idle');
otp.setStatus('success', 'Verificado');
assert.equal(codeRoot.dataset.codeStatus, 'success');
const lockedVal = otp.value();
otp.type('0');
assert.equal(otp.value(), lockedVal);
otp.reset();
assert.equal(otp.value(), '');
otp.destroy();

// 3. rubberSegment radiogroup & arrow keys
const segBtns = [mkEl(), mkEl(), mkEl()];
const segRoot = mkEl({{ querySelectorAll: () => segBtns }});
const seg = rubberSegment(segRoot, {{ items: segBtns }});
assert.equal(segBtns[0].attrs['aria-checked'], 'true');
assert.equal(segBtns[1].tabIndex, -1);
segRoot.emit('keydown', {{ key: 'ArrowRight', preventDefault() {{}} }});
assert.equal(seg.state().index, 1);
assert.equal(segBtns[1].focused, true);
assert.equal(segRoot.vars['--seg-index'], '1');
segRoot.emit('keydown', {{ key: 'End', preventDefault() {{}} }});
assert.equal(seg.state().index, 2);
seg.destroy();

// 4. spotlightGrid proximity & reduced motion
const sCardA = mkEl({{ getBoundingClientRect: () => ({{ left: 0, top: 0, right: 100, bottom: 100 }}) }});
const sCardB = mkEl({{ getBoundingClientRect: () => ({{ left: 140, top: 0, right: 240, bottom: 100 }}) }});
const spMotion = {{ matches: false }};
const grid = spotlightGrid([sCardA, sCardB], {{ proximity: 80, motion: spMotion }});
const res = grid.point(50, 50);
assert.equal(res[0].alpha, 1);
assert.equal(res[1].alpha, 0);
const near = grid.point(110, 50);
assert.ok(near[0].alpha > 0.8 && near[1].alpha > 0.5, 'expected proximity bleed');
spMotion.matches = true;
assert.equal(grid.point(50, 50)[0].alpha, 0);
grid.destroy();

// 5. scrollStack compression & reduced motion
const stCards = [mkEl(), mkEl(), mkEl()];
const stMotion = {{ matches: false }};
const stack = scrollStack(stCards, {{ step: 20, scaleStep: 0.05, minScale: 0.8, motion: stMotion }});
const stEnd = stack.update(1);
assert.ok(stEnd[0].scale < stEnd[2].scale);
assert.ok(stEnd[0].dim > 0);
stMotion.matches = true;
assert.equal(stack.update(1)[0].scale, 1);
stack.destroy();

// 6. foldSend prevents double submit & handles error retry + success reset
const fLabel = mkEl();
const fBtn = mkEl({{ querySelector: () => fLabel }});
let calls = 0;
let shouldFail = true;
let releaseAction;
const sender = foldSend(fBtn, () => new Promise((res, rej) => {{
  calls++;
  releaseAction = () => (shouldFail ? rej(new Error('net')) : res('ok'));
}}), {{ resetMs: 0 }});
const p1 = sender.submit();
const p2 = sender.submit();
assert.equal(calls, 1);
assert.equal(fBtn.disabled, true);
assert.equal(fBtn.attrs['aria-busy'], 'true');
releaseAction();
await Promise.all([p1, p2]);
assert.equal(sender.state(), 'error');
assert.equal(fLabel.textContent, 'Reintentar');
shouldFail = false;
const p3 = sender.submit();
releaseAction();
await p3;
assert.equal(sender.state(), 'success');
assert.equal(fLabel.textContent, 'Enviado');
sender.destroy();

// 7. tearTicket pull threshold, keyboard tear & reset
const stub = mkEl();
const tRoot = mkEl({{ querySelector: () => stub }});
let tornHits = 0;
const ticket = tearTicket(tRoot, {{ threshold: 0.7, onTear: () => tornHits++ }});
assert.equal(ticket.pull(0.4).torn, false);
assert.equal(ticket.pull(0.8).torn, true);
assert.equal(tornHits, 1);
assert.equal(stub.attrs['aria-pressed'], 'true');
ticket.reset();
assert.equal(ticket.state().state, 'intact');
stub.emit('keydown', {{ key: 'Enter', preventDefault() {{}} }});
assert.equal(ticket.state().torn, true);
ticket.destroy();

// 8. signalOrb validates states & clamps level
const orbEl = mkEl();
const orb = signalOrb(orbEl, {{ initial: 'idle' }});
orb.setState('invalid');
assert.equal(orb.state().state, 'idle');
orb.setState('speaking');
orb.setLevel(1.8);
assert.equal(orbEl.dataset.orbState, 'speaking');
assert.equal(orbEl.vars['--orb-level'], '1.000');
orb.destroy();

// 9. targetReticle locks on fine pointer & disables on touch/reduced motion
const retEl = mkEl();
const rMotion = {{ matches: false }};
const rPointer = {{ matches: true }};
const target = mkEl({{ getBoundingClientRect: () => ({{ left: 20, top: 30, width: 100, height: 40 }}) }});
target.dataset.cursorLabel = 'Ver';
const ret = targetReticle(retEl, {{ padding: 6, motion: rMotion, pointer: rPointer }});
assert.equal(ret.lock(target).locked, true);
assert.equal(retEl.dataset.reticleLabel, 'Ver');
assert.equal(retEl.vars['--reticle-w'], '112px');
rPointer.matches = false;
assert.equal(ret.lock(target).locked, false);
rPointer.matches = true;
rMotion.matches = true;
assert.equal(ret.lock(target).locked, false);
ret.destroy();

console.log('ui-kit assertions passed');
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            capture_output=True, encoding="utf8", timeout=20,
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("ui-kit assertions passed", result.stdout)

    @unittest.skipUnless(shutil.which("node"), "requiere Node.js")
    def test_ui_kit_local_bag_undo_export_and_view_filter(self):
        mod_url = (REPO / "skills/3dweb/assets/ui-kit.mjs").as_uri()
        script = f"""
import assert from 'node:assert/strict';
import {{ localBag, viewFilter }} from {json.dumps(mod_url)};

const storeData = new Map();
const storage = {{
  getItem: (k) => (storeData.has(k) ? storeData.get(k) : null),
  setItem: (k, v) => storeData.set(k, v),
}};

const bag = localBag({{ key: 'demo-bag', storage }});
bag.add({{ id: 'marraqueta', name: 'Marraqueta', variant: '½ kg', priceCents: 110000 }}, 2);
bag.add({{ id: 'kuchen', name: 'Kuchen de frambuesa', priceCents: 240000 }});
bag.add({{ id: 'marraqueta', name: 'Marraqueta', variant: '½ kg', priceCents: 110000 }}, 1);
assert.equal(bag.count(), 4);
assert.equal(bag.totalCents(), 570000);

// Removal via setQty(0) supports undo restoring item to original position
bag.setQty('marraqueta', 0);
assert.equal(bag.count(), 1);
assert.equal(bag.snapshot().canUndo, true);
assert.equal(bag.undo(), true);
assert.equal(bag.count(), 4);
assert.equal(bag.items()[0].id, 'marraqueta');
assert.equal(bag.undo(), false);

// Persistence across instances
const reloaded = localBag({{ key: 'demo-bag', storage }});
assert.equal(reloaded.count(), 4);
assert.equal(reloaded.totalCents(), 570000);

// Plain-text summary export for copy/download
const txt = reloaded.toText({{ title: 'Lista Panadería', note: 'Retiro: Tacna 1292' }});
assert.ok(txt.includes('Lista Panadería'));
assert.ok(txt.includes('3× Marraqueta (½ kg)'));
assert.ok(txt.includes('Kuchen de frambuesa'));
assert.ok(txt.includes('Retiro: Tacna 1292'));

// viewFilter uses startViewTransition when available & motion allowed, else runs directly
let vtCalls = 0;
let applied = 0;
const mockDoc = {{ startViewTransition: (fn) => {{ vtCalls++; fn(); }} }};
const r1 = viewFilter(() => {{ applied++; }}, {{ motion: {{ matches: false }}, doc: mockDoc }});
assert.equal(r1.transitioned, true);
assert.equal(vtCalls, 1);
assert.equal(applied, 1);

const r2 = viewFilter(() => {{ applied++; }}, {{ motion: {{ matches: true }}, doc: mockDoc }});
assert.equal(r2.transitioned, false);
assert.equal(vtCalls, 1);
assert.equal(applied, 2);

const r3 = viewFilter(() => {{ applied++; }}, {{ motion: {{ matches: false }}, doc: {{}} }});
assert.equal(r3.transitioned, false);
assert.equal(applied, 3);

console.log('localBag & viewFilter assertions passed');
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            capture_output=True, encoding="utf8", timeout=20,
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("localBag & viewFilter assertions passed", result.stdout)

    @unittest.skipUnless(shutil.which("node"), "requiere Node.js")
    def test_ui_kit_option_wheel_edge_glow_and_auto_tabs(self):
        mod_url = (REPO / "skills/3dweb/assets/ui-kit.mjs").as_uri()
        script = f"""
import assert from 'node:assert/strict';
import {{ optionWheel, edgeGlow, autoTabs }} from {json.dumps(mod_url)};

const mkEl = (extra = {{}}) => {{
  const attrs = {{}};
  const vars = {{}};
  const listeners = {{}};
  return {{
    dataset: {{}},
    attrs,
    vars,
    hidden: false,
    tabIndex: 0,
    focused: false,
    style: {{ transform: '', opacity: '1', setProperty: (k, v) => {{ vars[k] = v; }} }},
    setAttribute: (k, v) => {{ attrs[k] = v; }},
    addEventListener: (t, fn) => {{ (listeners[t] ||= []).push(fn); }},
    removeEventListener: (t, fn) => {{ listeners[t] = (listeners[t] || []).filter((f) => f !== fn); }},
    emit: (t, ev = {{ preventDefault() {{}} }}) => {{ for (const fn of listeners[t] || []) fn(ev); }},
    focus() {{ this.focused = true; }},
    ...extra,
  }};
}};

// 1. optionWheel curvature, keyboard & reduced motion
const wItems = [mkEl(), mkEl(), mkEl(), mkEl()];
const wRoot = mkEl({{ querySelectorAll: () => wItems }});
const wMotion = {{ matches: false }};
const wheel = optionWheel(wRoot, {{ items: wItems, curve: 48, tilt: 14, motion: wMotion }});
assert.equal(wItems[0].attrs['aria-selected'], 'true');
assert.ok(wheel.layout()[2].x > 0 && wheel.layout()[2].rotate > 0);
wRoot.emit('keydown', {{ key: 'ArrowDown', preventDefault() {{}} }});
assert.equal(wheel.state().index, 1);
assert.equal(wItems[1].focused, true);
wRoot.emit('keydown', {{ key: 'End', preventDefault() {{}} }});
assert.equal(wheel.state().index, 3);
wMotion.matches = true;
assert.equal(wheel.layout()[0].x, 0);
assert.equal(wheel.layout()[0].rotate, 0);
wheel.destroy();

// 2. edgeGlow directional angle & proximity
const gCard = mkEl({{ getBoundingClientRect: () => ({{ left: 100, top: 100, right: 300, bottom: 200 }}) }});
const gMotion = {{ matches: false }};
const glow = edgeGlow([gCard], {{ proximity: 100, motion: gMotion }});
const topHit = glow.point(200, 50);
assert.equal(topHit[0].angle, 0);
assert.equal(topHit[0].alpha, 0.5);
assert.equal(gCard.vars['--edge-angle'], '0deg');
assert.equal(glow.point(350, 150)[0].angle, 90);
assert.equal(glow.point(200, 150)[0].alpha, 1);
assert.equal(glow.point(800, 800)[0].alpha, 0);
gMotion.matches = true;
assert.equal(glow.point(200, 150)[0].alpha, 0);
glow.destroy();

// 3. autoTabs timed progression, pause, reduced motion & keyboard
const tTabs = [mkEl(), mkEl(), mkEl()];
const tPanels = [mkEl(), mkEl(), mkEl()];
const tRoot = mkEl();
const tMotion = {{ matches: false }};
const tabs = autoTabs(tRoot, {{ tabs: tTabs, panels: tPanels, duration: 4800, motion: tMotion }});
assert.equal(tPanels[0].hidden, false);
assert.equal(tPanels[1].hidden, true);
tabs.tick(2400);
assert.equal(tabs.state().progress, 0.5);
assert.equal(tRoot.vars['--tab-progress'], '0.5');
tabs.pause(true);
tabs.tick(5000);
assert.equal(tabs.state().index, 0);
tabs.pause(false);
tabs.tick(2500);
assert.equal(tabs.state().index, 1);
assert.equal(tPanels[0].hidden, true);
assert.equal(tPanels[1].hidden, false);
tMotion.matches = true;
tabs.tick(6000);
assert.equal(tabs.state().index, 1);
tRoot.emit('keydown', {{ key: 'ArrowRight', preventDefault() {{}} }});
assert.equal(tabs.state().index, 2);
assert.equal(tTabs[2].focused, true);
tRoot.emit('keydown', {{ key: 'Home', preventDefault() {{}} }});
assert.equal(tabs.state().index, 0);
tabs.destroy();

console.log('optionWheel, edgeGlow & autoTabs assertions passed');
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            capture_output=True, encoding="utf8", timeout=20,
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("optionWheel, edgeGlow & autoTabs assertions passed", result.stdout)

    @unittest.skipUnless(shutil.which("node"), "requiere Node.js")
    def test_ui_kit_accordion_gallery_flex_keyboard_and_reduced_motion(self):
        mod_url = (REPO / "skills/3dweb/assets/ui-kit.mjs").as_uri()
        script = f"""
import assert from 'node:assert/strict';
import {{ accordionGallery }} from {json.dumps(mod_url)};

const mkEl = () => {{
  const attrs = {{}};
  const vars = {{}};
  const listeners = {{}};
  return {{
    dataset: {{}},
    attrs,
    vars,
    tabIndex: 0,
    focused: false,
    style: {{ flexGrow: '1', transform: '', setProperty: (k, v) => {{ vars[k] = v; }} }},
    setAttribute: (k, v) => {{ attrs[k] = v; }},
    addEventListener: (t, fn) => {{ (listeners[t] ||= []).push(fn); }},
    removeEventListener: (t, fn) => {{ listeners[t] = (listeners[t] || []).filter((f) => f !== fn); }},
    emit: (t, ev = {{ preventDefault() {{}} }}) => {{ for (const fn of listeners[t] || []) fn(ev); }},
    focus() {{ this.focused = true; }},
  }};
}};

// 1. Flex ratio, signed tilt & consecutive ArrowRight focus advancement (fixes stuck-on-1 bug)
const panels = Array.from({{ length: 5 }}, mkEl);
const root = mkEl();
const motion = {{ matches: false }};
const gal = accordionGallery(root, {{ items: panels, initial: 0, expandRatio: 0.52, tilt: 8, trigger: 'click', motion }});
const lay0 = gal.layout();
assert.ok(Math.abs(lay0[0].grow - 4.3333) < 0.001);
assert.equal(lay0[1].grow, 1);
assert.equal(lay0[0].tilt, 0);
assert.equal(lay0[1].tilt, -8);

// trigger: 'click' ignores pointerenter
panels[3].emit('pointerenter', {{ pointerType: 'mouse' }});
assert.equal(gal.state().index, 0);

// Consecutive ArrowRight advances 0 -> 1 -> 2 and moves DOM focus each step
root.emit('keydown', {{ key: 'ArrowRight', preventDefault() {{}} }});
assert.equal(gal.state().index, 1);
assert.equal(panels[1].focused, true);
assert.equal(panels[0].attrs['aria-expanded'], 'false');
assert.equal(panels[1].attrs['aria-expanded'], 'true');
root.emit('keydown', {{ key: 'ArrowRight', preventDefault() {{}} }});
assert.equal(gal.state().index, 2);
assert.equal(panels[2].focused, true);
assert.equal(gal.layout()[0].tilt, 8);
assert.equal(gal.layout()[4].tilt, -8);

root.emit('keydown', {{ key: 'End', preventDefault() {{}} }});
assert.equal(gal.state().index, 4);
root.emit('keydown', {{ key: 'Home', preventDefault() {{}} }});
assert.equal(gal.state().index, 0);

// Reduced motion zeroes tilt & transform
motion.matches = true;
assert.equal(gal.layout()[2].tilt, 0);
assert.equal(gal.layout()[2].transform, '');
gal.destroy();

// 2. Hover trigger expands on mouse pointerenter, ignores touch; vertical uses rotateX
const vPanels = Array.from({{ length: 4 }}, mkEl);
const vRoot = mkEl();
const vGal = accordionGallery(vRoot, {{ items: vPanels, orientation: 'vertical', trigger: 'hover', motion: {{ matches: false }} }});
vPanels[2].emit('pointerenter', {{ pointerType: 'touch' }});
assert.equal(vGal.state().index, 0);
vPanels[2].emit('pointerenter', {{ pointerType: 'mouse' }});
assert.equal(vGal.state().index, 2);
assert.ok(vGal.layout()[0].transform.startsWith('rotateX('));
vGal.destroy();

console.log('accordionGallery assertions passed');
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            capture_output=True, encoding="utf8", timeout=20,
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("accordionGallery assertions passed", result.stdout)

    @unittest.skipUnless(shutil.which("node"), "requiere Node.js")
    def test_ui_kit_peek_rating_and_bell_toggle(self):
        mod_url = (REPO / "skills/3dweb/assets/ui-kit.mjs").as_uri()
        script = f"""
import assert from 'node:assert/strict';
import {{ peekRating, bellToggle }} from {json.dumps(mod_url)};

const mkEl = (extra = {{}}) => {{
  const attrs = {{}};
  const vars = {{}};
  const listeners = {{}};
  return {{
    dataset: {{}},
    attrs,
    vars,
    hidden: false,
    textContent: '',
    tabIndex: 0,
    focused: false,
    style: {{ setProperty: (k, v) => {{ vars[k] = v; }} }},
    setAttribute: (k, v) => {{ attrs[k] = v; }},
    addEventListener: (t, fn) => {{ (listeners[t] ||= []).push(fn); }},
    removeEventListener: (t, fn) => {{ listeners[t] = (listeners[t] || []).filter((f) => f !== fn); }},
    emit: (t, ev = {{ preventDefault() {{}} }}) => {{ for (const fn of listeners[t] || []) fn(ev); }},
    focus() {{ this.focused = true; }},
    ...extra,
  }};
}};

// 1. peekRating wave ramp, Enter commit at 0, arrow keys, clear, readOnly & reduced motion
const stars = Array.from({{ length: 5 }}, () => mkEl());
const tip = mkEl();
const rRoot = mkEl({{ querySelector: (s) => (s === '[data-rating-tip]' ? tip : null) }});
const rMotion = {{ matches: false }};
const rating = peekRating(rRoot, {{ items: stars, lift: 8, magnify: 1.15, motion: rMotion }});
const w = rating.preview(4);
assert.ok(w[3].y === -8 && w[3].scale === 1.15);
assert.ok(w[0].y < 0 && w[0].y > w[3].y && w[4].y === 0);
assert.equal(tip.textContent, 'Genial');
assert.equal(tip.dataset.show, 'true');

// Pressing Enter on star 0 while value is 0 MUST commit 1 (fixes ReactBits gap)
stars[0].emit('keydown', {{ key: 'Enter', preventDefault() {{}} }});
assert.equal(rating.state().value, 1);
rRoot.emit('keydown', {{ key: 'ArrowRight', preventDefault() {{}} }});
assert.equal(rating.state().value, 2);
assert.equal(stars[1].focused, true);
rating.commit(2); // clear active star when allowClear=true
assert.equal(rating.state().value, 0);
rating.commit(4);
rRoot.emit('keydown', {{ key: 'Backspace', preventDefault() {{}} }});
assert.equal(rating.state().value, 0);

rMotion.matches = true;
const rw = rating.preview(5);
assert.equal(rw[4].y, 0);
assert.equal(rw[4].scale, 1);
rating.destroy();

// Read-only renders role="img" and ignores mutations
const roRoot = mkEl();
const ro = peekRating(roRoot, {{ items: [], initial: 3, readOnly: true }});
assert.equal(roRoot.attrs.role, 'img');
assert.equal(roRoot.attrs['aria-label'], '3 de 5');
assert.equal(ro.commit(5).value, 3);
ro.destroy();

// 2. bellToggle aria-pressed, badge count exposed in aria-label, ringing & reduced motion
const label = mkEl();
const badge = mkEl();
const bBtn = mkEl({{
  querySelector: (s) => (s === '[data-bell-label]' ? label : s === '[data-bell-badge]' ? badge : null),
}});
const bMotion = {{ matches: false }};
const bell = bellToggle(bBtn, {{ count: 2, ringMs: 0, motion: bMotion }});
assert.equal(bBtn.attrs['aria-pressed'], 'false');
assert.equal(bBtn.attrs['aria-label'], 'Avisarme · 2 avisos');
bell.toggle();
assert.equal(bBtn.attrs['aria-pressed'], 'true');
assert.equal(bBtn.attrs['aria-label'], 'Te avisaremos · 2 avisos');
assert.equal(label.textContent, 'Te avisaremos');
bell.setCount(0);
assert.equal(badge.hidden, true);
assert.equal(bBtn.attrs['aria-label'], 'Te avisaremos');
bell.destroy();

const bBtn2 = mkEl();
const bell2 = bellToggle(bBtn2, {{ ringMs: 500, motion: bMotion }});
bell2.setPressed(true, {{ silent: true }});
assert.equal(bell2.state().ringing, false);
bell2.setPressed(false);
bell2.setPressed(true);
assert.equal(bell2.state().ringing, true);
bMotion.matches = true;
bell2.setPressed(false);
bell2.setPressed(true);
assert.equal(bell2.state().ringing, false);
bell2.destroy();

console.log('peekRating & bellToggle assertions passed');
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            capture_output=True, encoding="utf8", timeout=20,
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("peekRating & bellToggle assertions passed", result.stdout)

    @unittest.skipUnless(shutil.which("node"), "requiere Node.js")
    def test_ui_kit_staggered_drawer_and_tilted_card(self):
        mod_url = (REPO / "skills/3dweb/assets/ui-kit.mjs").as_uri()
        script = f"""
import assert from 'node:assert/strict';
import {{ staggeredDrawer, tiltedCard }} from {json.dumps(mod_url)};

const mkEl = (extra = {{}}) => {{
  const attrs = {{}};
  const vars = {{}};
  const listeners = {{}};
  return {{
    dataset: {{}},
    attrs,
    vars,
    hidden: false,
    focused: false,
    style: {{ setProperty: (k, v) => {{ vars[k] = v; }} }},
    setAttribute: (k, v) => {{ attrs[k] = v; }},
    addEventListener: (t, fn) => {{ (listeners[t] ||= []).push(fn); }},
    removeEventListener: (t, fn) => {{ listeners[t] = (listeners[t] || []).filter((f) => f !== fn); }},
    emit: (t, ev = {{ preventDefault() {{}} }}) => {{ for (const fn of listeners[t] || []) fn(ev); }},
    focus() {{ this.focused = true; }},
    ...extra,
  }};
}};

// 1. staggeredDrawer open, Escape close & focus restore (fixes ReactBits Escape gap)
const trig = mkEl();
const pan = mkEl();
const cls = mkEl();
const doc = mkEl();
const root = mkEl({{ contains: () => true }});
const drawer = staggeredDrawer(root, {{ trigger: trig, panel: pan, closeBtn: cls, doc }});
assert.equal(trig.attrs['aria-expanded'], 'false');
assert.equal(pan.hidden, true);
trig.emit('click');
assert.equal(drawer.state().open, true);
assert.equal(trig.attrs['aria-expanded'], 'true');
assert.equal(pan.hidden, false);
assert.equal(cls.focused, true);
doc.emit('keydown', {{ key: 'Escape', preventDefault() {{}} }});
assert.equal(drawer.state().open, false);
assert.equal(trig.attrs['aria-expanded'], 'false');
assert.equal(pan.inert, true);
assert.equal(pan.hidden, false);
pan.emit('transitionend', {{ target: pan }});
assert.equal(pan.hidden, true);
assert.equal(trig.focused, true);
drawer.destroy();

// 2. tiltedCard 3D angle, glare, Enter flip & reduced motion
const cardEl = mkEl({{ getBoundingClientRect: () => ({{ left: 100, top: 100, width: 200, height: 200 }}) }});
const tMotion = {{ matches: false }};
const card = tiltedCard(cardEl, {{ maxTilt: 12, flipOnClick: true, motion: tMotion }});
const hit = card.point(300, 100);
assert.equal(hit.ry, 12);
assert.equal(hit.rx, 12);
assert.equal(hit.alpha, 1);
assert.equal(cardEl.vars['--glare-x'], '100.0%');
assert.equal(cardEl.vars['--glare-y'], '0.0%');
card.reset();
assert.equal(card.state().rx, 0);
assert.equal(card.state().alpha, 0);
cardEl.emit('keydown', {{ key: 'Enter', preventDefault() {{}} }});
assert.equal(card.state().flipped, true);
assert.equal(cardEl.dataset.flipped, 'true');
assert.equal(cardEl.attrs['aria-pressed'], 'true');
tMotion.matches = true;
const redHit = card.point(300, 100);
assert.equal(redHit.rx, 0);
assert.equal(redHit.ry, 0);
assert.equal(redHit.alpha, 0);
card.destroy();

console.log('staggeredDrawer & tiltedCard assertions passed');
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            capture_output=True, encoding="utf8", timeout=20,
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("staggeredDrawer & tiltedCard assertions passed", result.stdout)

    @unittest.skipUnless(shutil.which("node"), "requiere Node.js")
    def test_ui_kit_magnet_pull_clamping_exclusive_touch_and_reduced_motion(self):
        mod_url = (REPO / "skills/3dweb/assets/ui-kit.mjs").as_uri()
        script = f"""
import assert from 'node:assert/strict';
import {{ magnetPull }} from {json.dumps(mod_url)};

const mkEl = (rect, inner) => {{
  const vars = {{}};
  return {{
    dataset: {{}},
    vars,
    inner,
    style: {{ setProperty: (k, v) => {{ vars[k] = v; }} }},
    getBoundingClientRect: () => rect,
    querySelector: (sel) => (sel === '[data-magnet-inner]' ? inner : null),
  }};
}};

const mkDoc = () => {{
  const listeners = {{}};
  return {{
    addEventListener: (t, fn) => {{ (listeners[t] ||= []).push(fn); }},
    removeEventListener: (t, fn) => {{ listeners[t] = (listeners[t] || []).filter((f) => f !== fn); }},
    emit: (t, ev = {{}}) => {{ for (const fn of listeners[t] || []) fn(ev); }},
  }};
}};

const innerA = mkEl(null, null);
const wrapA = mkEl({{ left: 100, top: 100, right: 200, bottom: 140 }}, innerA);
const innerB = mkEl(null, null);
const wrapB = mkEl({{ left: 220, top: 100, right: 320, bottom: 140 }}, innerB);
const motion = {{ matches: false }};
const pointer = {{ matches: true }};

// 1. Inside padding pulls inner node & sets data-magnet-active="true" on fixed outer wrapper
const mag = magnetPull([wrapA, wrapB], {{ padding: 60, strength: 0.5, maxOffset: 18, exclusive: true, motion, pointer }});
const r1 = mag.point(170, 120); // 20px right of wrapA center (150, 120), closer than wrapB (270, 120)
assert.equal(r1[0].active, true);
assert.equal(r1[0].x, 10);
assert.equal(r1[0].y, 0);
assert.equal(wrapA.dataset.magnetActive, 'true');
assert.equal(innerA.vars['--mag-x'], '10px');
assert.equal(r1[1].active, false);
assert.equal(wrapB.dataset.magnetActive, 'false');

// 2. Radial clamp enforces maxOffset even near outer padding edge
const r2 = mag.point(205, 165); // dx=55, dy=45 -> raw=(27.5, 22.5), mag=35.53 > 18
assert.equal(r2[0].active, true);
assert.ok(Math.hypot(r2[0].x, r2[0].y) <= 18.02, 'expected radial clamp <= 18');

// 3. Exclusive mode between adjacent buttons activates ONLY the closer one
const r3 = mag.point(215, 120); // 65px from A center (150), 55px from B center (270) -> B wins
assert.equal(r3[0].active, false);
assert.equal(r3[0].x, 0);
assert.equal(r3[1].active, true);
assert.equal(wrapA.dataset.magnetActive, 'false');
assert.equal(wrapB.dataset.magnetActive, 'true');

// 4. Outside padding snaps back to 0
const r4 = mag.point(500, 500);
assert.deepEqual(r4, [{{ x: 0, y: 0, active: false }}, {{ x: 0, y: 0, active: false }}]);
assert.equal(innerB.vars['--mag-x'], '0px');

// 5. Coarse/touch pointer & reduced motion disable pull
pointer.matches = false;
const rTouch = mag.point(170, 120);
assert.equal(rTouch[0].active, false);
assert.equal(rTouch[0].x, 0);
pointer.matches = true;
motion.matches = true;
const rRed = mag.point(170, 120);
assert.equal(rRed[0].active, false);
assert.equal(rRed[0].x, 0);

// 6. bind(doc) ignores touch pointerType and resets on pointercancel
motion.matches = false;
const doc = mkDoc();
mag.bind(doc);
doc.emit('pointermove', {{ pointerType: 'touch', clientX: 170, clientY: 120 }});
assert.equal(mag.state()[0].active, false);
doc.emit('pointermove', {{ pointerType: 'mouse', clientX: 170, clientY: 120 }});
assert.equal(mag.state()[0].active, true);
doc.emit('pointercancel');
assert.equal(mag.state()[0].active, false);
mag.destroy();

// 7. axis: 'x' zeroes vertical pull
const axInner = mkEl(null, null);
const axWrap = mkEl({{ left: 0, top: 0, right: 100, bottom: 100 }}, axInner);
const axMag = magnetPull(axWrap, {{ padding: 40, strength: 0.5, maxOffset: 20, axis: 'x', motion: {{ matches: false }}, pointer: {{ matches: true }} }});
const rAx = axMag.point(70, 80);
assert.equal(rAx[0].active, true);
assert.equal(rAx[0].x, 10);
assert.equal(rAx[0].y, 0);
axMag.destroy();

console.log('magnetPull assertions passed');
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            capture_output=True, encoding="utf8", timeout=20,
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("magnetPull assertions passed", result.stdout)

    @unittest.skipUnless(shutil.which("node"), "requiere Node.js")
    def test_ui_kit_dialog_light_dismiss_in_view_pause_and_motion_css(self):
        css = (REPO / "skills/3dweb/assets/motion.css").read_text(encoding="utf-8")
        self.assertNotIn("cursor: none", css.lower())
        self.assertNotIn("cursor:none", css.lower())
        self.assertIn("[data-lazy-section]", css)
        self.assertIn("content-visibility: auto", css)
        self.assertIn("@supports (animation-timeline: view())", css)
        self.assertIn("[data-reveal-scroll]", css)

        mod_url = (REPO / "skills/3dweb/assets/ui-kit.mjs").as_uri()
        script = f"""
import assert from 'node:assert/strict';
import {{ dialogLightDismiss, inViewPause }} from {json.dumps(mod_url)};

const mkDialog = (rect = {{ left: 100, top: 100, right: 300, bottom: 260 }}) => {{
  const attrs = {{}};
  const listeners = new Map();
  const dlg = {{
    open: true,
    closedCount: 0,
    attrs,
    listeners,
    getAttribute: (k) => attrs[k] ?? null,
    setAttribute: (k, v) => {{ attrs[k] = v; }},
    getBoundingClientRect: () => rect,
    addEventListener(t, fn) {{
      if (!listeners.has(t)) listeners.set(t, new Set());
      listeners.get(t).add(fn);
    }},
    removeEventListener(t, fn) {{
      listeners.get(t)?.delete(fn);
    }},
    emit(t, ev = {{}}) {{
      for (const fn of [...(listeners.get(t) || [])]) fn(ev);
    }},
    close() {{
      this.open = false;
      this.closedCount++;
      this.emit('close');
    }},
  }};
  return dlg;
}};

// 1. dialogLightDismiss null safety + Safari fallback mode
const nullCtl = dialogLightDismiss(null);
assert.equal(nullCtl.native, false);
nullCtl.destroy();

const dlg = mkDialog();
let closeCallbacks = 0;
const ctl = dialogLightDismiss(dlg, {{ onClose: () => {{ closeCallbacks++; }} }});
assert.equal(ctl.native, false);
assert.equal(dlg.attrs.closedby, 'any');

// Inside click does not close
dlg.emit('pointerdown', {{ target: dlg, clientX: 150, clientY: 150 }});
dlg.emit('click', {{ target: dlg, clientX: 150, clientY: 150, detail: 1 }});
assert.equal(dlg.open, true);

// Child element click does not close
const child = {{}};
dlg.emit('pointerdown', {{ target: child, clientX: 50, clientY: 50 }});
dlg.emit('click', {{ target: child, clientX: 50, clientY: 50, detail: 1 }});
assert.equal(dlg.open, true);

// Drag starting inside and ending outside does not close
dlg.emit('pointerdown', {{ target: dlg, clientX: 150, clientY: 150 }});
dlg.emit('click', {{ target: dlg, clientX: 20, clientY: 20, detail: 1 }});
assert.equal(dlg.open, true);

// Synthetic keyboard click at (0, 0) with detail 0 does not close
dlg.emit('click', {{ target: dlg, clientX: 0, clientY: 0, detail: 0 }});
assert.equal(dlg.open, true);

// Backdrop click outside rect closes dialog and fires onClose exactly once
dlg.emit('pointerdown', {{ target: dlg, clientX: 20, clientY: 20 }});
dlg.emit('click', {{ target: dlg, clientX: 20, clientY: 20, detail: 1 }});
assert.equal(dlg.open, false);
assert.equal(dlg.closedCount, 1);
assert.equal(closeCallbacks, 1);

// Re-open & native close event still notifies onClose once
dlg.open = true;
dlg.close();
assert.equal(closeCallbacks, 2);

ctl.destroy();
for (const set of dlg.listeners.values()) assert.equal(set.size, 0);

// 2. dialogLightDismiss native closedBy mode skips fallback click listener
globalThis.HTMLDialogElement = {{ prototype: {{ closedBy: 'any' }} }};
try {{
  const natDlg = mkDialog();
  let natCloses = 0;
  const natCtl = dialogLightDismiss(natDlg, {{ onClose: () => {{ natCloses++; }} }});
  assert.equal(natCtl.native, true);
  assert.equal(natDlg.attrs.closedby, 'any');
  assert.equal(natDlg.listeners.get('click')?.size ?? 0, 0);
  assert.equal(natDlg.listeners.get('pointerdown')?.size ?? 0, 0);
  natDlg.close();
  assert.equal(natCloses, 1);
  natCtl.destroy();
  assert.equal(natDlg.listeners.get('close')?.size ?? 0, 0);
}} finally {{
  delete globalThis.HTMLDialogElement;
}}

// 3. inViewPause combines IntersectionObserver + visibilitychange
let observerCb = null;
let observedEl = null;
let disconnected = false;
class FakeObserver {{
  constructor(cb, opts) {{
    observerCb = cb;
    this.opts = opts;
  }}
  observe(el) {{ observedEl = el; }}
  disconnect() {{ disconnected = true; }}
}}
const docListeners = new Map();
const mockDoc = {{
  hidden: false,
  visibilityState: 'visible',
  addEventListener(t, fn) {{
    if (!docListeners.has(t)) docListeners.set(t, new Set());
    docListeners.get(t).add(fn);
  }},
  removeEventListener(t, fn) {{
    docListeners.get(t)?.delete(fn);
  }},
  emit(t) {{
    for (const fn of [...(docListeners.get(t) || [])]) fn();
  }},
}};
const targetEl = {{ id: 'stage' }};
const transitions = [];
const ivp = inViewPause(targetEl, (active, info) => transitions.push({{ active, ...info }}), {{
  threshold: 0.1,
  Observer: FakeObserver,
  doc: mockDoc,
}});
assert.equal(observedEl, targetEl);
assert.equal(ivp.active(), true);

// Leave viewport -> pauses
observerCb([{{ isIntersecting: false, intersectionRatio: 0 }}]);
assert.equal(ivp.active(), false);
assert.deepEqual(transitions.at(-1), {{ active: false, inView: false, visible: true }});

// Duplicate out-of-view or hidden tab while already paused does not emit redundant transitions
observerCb([{{ isIntersecting: false, intersectionRatio: 0 }}]);
mockDoc.hidden = true;
mockDoc.visibilityState = 'hidden';
mockDoc.emit('visibilitychange');
assert.equal(transitions.length, 1);

// Returning to viewport while tab is still hidden keeps it paused
observerCb([{{ isIntersecting: true, intersectionRatio: 0.5 }}]);
assert.equal(ivp.active(), false);
assert.equal(transitions.length, 1);

// Tab becomes visible while in view -> resumes
mockDoc.hidden = false;
mockDoc.visibilityState = 'visible';
mockDoc.emit('visibilitychange');
assert.equal(ivp.active(), true);
assert.deepEqual(transitions.at(-1), {{ active: true, inView: true, visible: true }});

// Tab hidden while in view -> pauses
mockDoc.hidden = true;
mockDoc.visibilityState = 'hidden';
mockDoc.emit('visibilitychange');
assert.equal(ivp.active(), false);
assert.deepEqual(transitions.at(-1), {{ active: false, inView: true, visible: false }});

// Destroy cleans observer and document listener
ivp.destroy();
assert.equal(disconnected, true);
assert.equal(ivp.active(), false);
assert.equal(docListeners.get('visibilitychange')?.size ?? 0, 0);
const countBefore = transitions.length;
observerCb([{{ isIntersecting: true }}]);
assert.equal(transitions.length, countBefore);

console.log('dialogLightDismiss & inViewPause assertions passed');
"""
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            capture_output=True, encoding="utf8", timeout=20,
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("dialogLightDismiss & inViewPause assertions passed", result.stdout)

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
