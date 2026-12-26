"""Install the self-contained skill and prepare dependencies for both agents."""
import argparse
import shutil
import stat
import sys
import tempfile
from pathlib import Path

SKILL = Path(__file__).resolve().parent / "skills/3dweb"
sys.dont_write_bytecode = True
sys.path.insert(0, str(SKILL / "scripts"))
import prepare  # noqa: E402


def _backup_relpath(dest, home):
    if dest.is_relative_to(home):
        return dest.relative_to(home)
    resolved_dest = dest.resolve()
    resolved_home = home.resolve()
    if resolved_dest.is_relative_to(resolved_home):
        return resolved_dest.relative_to(resolved_home)
    return Path("external") / (dest.parent.name or "root") / dest.name


def update(dest, files, home):
    """Preserve the entire previous installation outside agent discovery."""
    if (not dest.is_dir() or dest.is_symlink() or
            getattr(dest.lstat(), "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT or
            not prepare.valid(dest, "3dweb")):
        raise ValueError(f"Destino no reconocido o enlazado: {dest}")
    backups = home / ".3dweb/backups"
    backups.mkdir(parents=True, exist_ok=True)
    previous = Path(tempfile.mkdtemp(dir=backups)) / _backup_relpath(dest, home)
    previous.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(dest), str(previous))
    print(f"Copia anterior -> {previous}")
    try:
        prepare.publish(dest, files)
    except BaseException:
        if not dest.exists() and not dest.is_symlink():
            shutil.move(str(previous), str(dest))
        raise


def has_drift(dest, files):
    existing = {
        p.relative_to(dest).as_posix()
        for p in dest.rglob("*")
        if (p.is_file() or p.is_symlink()) and "__pycache__" not in p.parts
    }
    if existing != set(files):
        return True
    return any(
        not (dest / path).is_file() or (dest / path).is_symlink() or
        (dest / path).read_bytes().replace(b"\r\n", b"\n") != data.replace(b"\r\n", b"\n")
        for path, data in files.items()
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--target",
        choices=("both", "codex", "antigravity", "workspace"),
        default="both",
    )
    parser.add_argument(
        "--workspace",
        type=Path,
        default=None,
        help="Raíz del proyecto para --target workspace (por defecto, directorio actual)",
    )
    parser.add_argument("--offline", action="store_true")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--update", action="store_true", help="Respaldar y actualizar 3DWEB")
    args = parser.parse_args()
    home = Path.home()
    workspace_root = (args.workspace.resolve() if args.workspace else Path.cwd()) / ".agents/skills"
    targets = {
        "codex": home / ".agents/skills",
        "antigravity": home / ".gemini/config/skills",
        "workspace": workspace_root,
    }
    locations = [targets["codex"], targets["antigravity"]] if args.target == "both" else [targets[args.target]]
    files = {p.relative_to(SKILL).as_posix(): p.read_bytes() for p in SKILL.rglob("*")
             if p.is_file() and not p.is_symlink() and "__pycache__" not in p.parts
             and p.suffix in (".md", ".py", ".json", ".yaml", ".css", ".mjs")}
    failed = False
    for base in locations:
        dest = base / "3dweb"
        if dest.exists() or dest.is_symlink():
            if not dest.is_dir() or dest.is_symlink() or has_drift(dest, files):
                if not args.update:
                    print(f"! Se conserva otra versión en {dest}. Para actualizar usa --update.", file=sys.stderr)
                    failed = True
                    continue
                try:
                    update(dest, files, home)
                except (ValueError, OSError) as error:
                    print(f"! {error}", file=sys.stderr)
                    failed = True
                    continue
        elif args.check:
            print(f"! Ausente: {dest}", file=sys.stderr)
            failed = True
            continue
        else:
            prepare.publish(dest, files)
        print(f"3DWEB -> {dest}")
    # Put isolated specialist cache first so downloaded dependencies never pollute
    # global agent auto-discovery or workspace .agents/skills folders.
    search_roots = list(dict.fromkeys(prepare.roots() + locations))
    names = list(prepare.PASSAGES)
    if args.check:
        found, errors = prepare.resolve(search_roots, names, check=True)
    elif args.offline:
        found_brief, err_brief = prepare.resolve(search_roots, [prepare.BRIEF], check=False)
        found_ext, err_ext = prepare.resolve(
            search_roots, [n for n in names if n != prepare.BRIEF], check=True
        )
        found = {**found_brief, **found_ext}
        errors = {**err_brief, **err_ext}
    else:
        found, errors = prepare.resolve(search_roots, names, check=False)
    print(f"Dependencias disponibles: {len(found)}/{len(names)} (caché: {search_roots[0]})")
    return int(failed or bool(errors))


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    sys.exit(main())
