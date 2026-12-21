"""Resolve 3DWEB skills and print only the guidance for the requested work."""
import argparse
import hashlib
import http.client
import io
import json
import os
from pathlib import Path
import re
import sys
import tempfile
import urllib.request
import zipfile

HERE = Path(__file__).resolve().parent
SOURCES = json.loads((HERE / "sources.json").read_text(encoding="utf-8"))
BRIEF = "mejorar-preguntas"
REACT = "vercel-react-best-practices"
FOCUSES = ("web", "style", "motion", "ux", "model", "perf", "audit")
LIMIT = 32 * 1024 * 1024


def roots():
    home = Path.home()
    shared = home / ".agents/skills"
    codex = Path(os.getenv("CODEX_HOME") or home / ".codex") / "skills"
    google = home / ".gemini/config/skills"
    parent = HERE.parent.parent
    # A development checkout should never receive downloaded dependencies.
    primary = parent if parent.name == "skills" and (
        parent in (shared, codex, google) or parent.parent.name == ".agents"
    ) else shared
    return list(dict.fromkeys([primary, shared, codex, google,
                               home / ".gemini/antigravity/skills"]))


def unpack(raw, source):
    prefix = f"{source['repo'].split('/')[-1]}-{source['commit']}/skills/{source['folder']}/"
    files = {}
    size = 0
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        for entry in archive.infolist():
            if entry.is_dir() or not entry.filename.startswith(prefix):
                continue
            path = entry.filename[len(prefix):]
            if (not re.fullmatch(r"[\w./-]+", path) or path in files or
                    any(part in ("", ".", "..") for part in path.split("/"))):
                raise ValueError("ruta de archivo no válida")
            size += entry.file_size
            if size > LIMIT:
                raise ValueError("contenido demasiado grande")
            files[path] = archive.read(entry)
    digest = hashlib.sha256()
    for path in sorted(files):
        digest.update(path.encode() + b"\0" + hashlib.sha256(files[path]).digest())
    if digest.hexdigest() != source["sha256"]:
        raise ValueError("el contenido no coincide con la revisión fijada")
    return files


def download(source):
    url = f"https://codeload.github.com/{source['repo']}/zip/{source['commit']}"
    with urllib.request.urlopen(url, timeout=25) as response:
        raw = response.read(LIMIT + 1)
    if len(raw) > LIMIT:
        raise ValueError("descarga demasiado grande")
    return unpack(raw, source)


def publish(dest, files):
    """Stage complete files and keep existing user installations intact."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent, prefix=".3dweb-") as temp:
        stage = Path(temp) / dest.name
        for path, data in files.items():
            target = stage / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        if dest.exists() or dest.is_symlink():
            raise FileExistsError(f"ya existe {dest}")
        stage.rename(dest)


def valid(folder, name):
    path = folder / "SKILL.md"
    if not path.is_file():
        return False
    content = path.read_text(encoding="utf-8-sig")
    return bool(re.search(rf"""^name:\s*['"]?{re.escape(name)}['"]?\s*$""",
                          content, re.M))


def resolve(locations, *, check=False, offline=False):
    found, errors = {}, {}
    for name in [BRIEF, *SOURCES]:
        try:
            aliases = (name, "react-best-practices") if name == REACT else (name,)
            existing = next((base / alias for base in locations for alias in aliases
                             if valid(base / alias, name)), None)
            if existing:
                found[name] = existing
                continue
            dest = locations[0] / name
            if dest.exists() or dest.is_symlink():
                raise ValueError(f"instalación incompleta, se conserva {dest}")
            if check or (offline and name != BRIEF):
                raise ValueError("ausente")
            files = ({"SKILL.md": (HERE / "mejorar-preguntas.md").read_bytes()}
                     if name == BRIEF else download(SOURCES[name]))
            publish(dest, files)
            found[name] = dest
            print(f"+ {name} -> {dest}")
        except (OSError, ValueError, zipfile.BadZipFile, http.client.HTTPException, EOFError) as exc:
            errors[name] = str(exc)
            print(f"! {name}: {exc}", file=sys.stderr)
    return found, errors


def extract(folder, filename, heading, start, count):
    """Take whole markdown lines from a known section, bounded for local variants."""
    try:
        content = (folder / filename).read_text(encoding="utf-8-sig")
    except (OSError, UnicodeError):
        return ""
    block = re.search(rf"^## {re.escape(heading)}[ \t]*\n(.*?)(?=^## |\Z)",
                      content, re.M | re.S)
    if not block:
        return ""
    lines = [line.strip() for line in block[1].splitlines() if line.strip()]
    return "\n".join(lines[start:start + count])[:1100]


def context(found, focus, react):
    # Read selected sections locally. Never run scripts from downloaded packages.
    sections = [(BRIEF, "SKILL.md", "Formula el encargo web", 0, 2)]
    if focus != "perf":
        sections.append(("refero-design", "SKILL.md", "Non-Negotiables", 10, 5))
        guide = "motion" if focus in ("ux", "motion") else "color" if focus == "model" else "typography"
        sections.append(("refero-design", f"references/{guide}.md", "0. Context First", 3, 3))
        if focus == "style":
            sections.append(("refero-design", "references/color.md", "0. Context First", 3, 3))
            sections.append(("unslop", "SKILL.md", "Direction", 3, 3))
        elif focus == "motion":
            sections.append(("unslop", "SKILL.md", "9. Motion", 3, 2))
        elif focus == "web":
            sections.append(("unslop", "SKILL.md", "Direction", 2, 3))
        elif focus == "model":
            sections.append(("unslop", "SKILL.md", "8. Visuals", 0, 2))
        elif focus == "ux":
            sections.append(("unslop", "SKILL.md", "9. Motion", 0, 3))
        else:
            sections.append(("unslop", "SKILL.md", "What good looks like", 0, 3))
    if focus == "perf":
        sections.append(("unslop-anything", "reference/performance.md", "The rule", 0, 3))
    elif focus == "ux":
        sections.append(("unslop-anything", "reference/web.md", "The web floor", 1, 3))
    elif focus == "motion":
        sections.append(("unslop-anything", "reference/web.md", "The web floor", 6, 3))
    else:
        sections.append(("unslop-anything", "reference/web.md", "Two kinds of page", 1, 2))
    if react:
        sections.extend([
            (REACT, "rules/bundle-conditional.md", "Conditional Module Loading", 0, 1),
            (REACT, "rules/rerender-use-ref-transient-values.md",
             "Use useRef for Transient Values", 0, 1),
        ])
    for name, filename, heading, start, count in sections:
        if name not in found:
            continue
        folder = found[name]
        excerpt = extract(folder, filename, heading, start, count)
        if excerpt:
            print(f"\n[{name} / {filename} / {heading}]\n{excerpt}")
        else:
            print(f"[{name}] Consulta {folder / 'SKILL.md'} ({heading})")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--focus", choices=FOCUSES, default="web")
    parser.add_argument("--react", action="store_true")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Solo listar, sin escribir ni conectar")
    mode.add_argument("--read-only", action="store_true", help="Extractos locales sin instalar")
    parser.add_argument("--offline", action="store_true", help="Sin descargas")
    args = parser.parse_args()
    found, errors = resolve(roots(), check=args.check or args.read_only, offline=args.offline)
    if args.check:
        for path in found.values():
            print(path)
    else:
        context(found, args.focus, args.react)
    return int(bool(errors))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
