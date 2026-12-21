"""Install the self-contained skill and prepare dependencies for both agents."""
import argparse
import stat
import sys
import tempfile
from pathlib import Path

SKILL = Path(__file__).resolve().parent / "skills/3dweb"
sys.dont_write_bytecode = True
sys.path.insert(0, str(SKILL / "scripts"))
import prepare  # noqa: E402


def update(dest, files, home):
    """Preserve the entire previous installation outside agent discovery."""
    if (not dest.is_dir() or dest.is_symlink() or
            getattr(dest.lstat(), "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT or
            not prepare.valid(dest, "3dweb")):
        raise ValueError(f"Destino no reconocido o enlazado: {dest}")
    backups = home / ".3dweb/backups"
    backups.mkdir(parents=True, exist_ok=True)
    previous = Path(tempfile.mkdtemp(dir=backups)) / dest.relative_to(home)
    previous.parent.mkdir(parents=True)
    dest.rename(previous)
    print(f"Copia anterior -> {previous}")
    try:
        prepare.publish(dest, files)
    except BaseException:
        if not dest.exists() and not dest.is_symlink():
            previous.rename(dest)
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", choices=("both", "codex", "antigravity"), default="both")
    parser.add_argument("--offline", action="store_true")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--update", action="store_true", help="Respaldar y actualizar 3DWEB")
    args = parser.parse_args()
    home = Path.home()
    targets = {"codex": home / ".agents/skills", "antigravity": home / ".gemini/config/skills"}
    locations = list(targets.values()) if args.target == "both" else [targets[args.target]]
    files = {p.relative_to(SKILL).as_posix(): p.read_bytes() for p in SKILL.rglob("*")
             if p.is_file() and not p.is_symlink() and "__pycache__" not in p.parts
             and p.suffix in (".md", ".py", ".json", ".yaml", ".css", ".mjs")}
    failed = False
    for base in locations:
        dest = base / "3dweb"
        if dest.exists() or dest.is_symlink():
            if any(not (dest / path).is_file() or
                   (dest / path).read_bytes().replace(b"\r\n", b"\n") != data.replace(b"\r\n", b"\n")
                   for path, data in files.items()):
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
    search_roots = list(dict.fromkeys(locations + prepare.roots()))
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
    print(f"Dependencias disponibles: {len(found)}/{len(names)}")
    return int(failed or bool(errors))


if __name__ == "__main__":
    sys.exit(main())
