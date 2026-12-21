"""Install the self-contained skill and prepare dependencies for both agents."""
import argparse
import sys
from pathlib import Path

SKILL = Path(__file__).resolve().parent / "skills/3dweb"
sys.dont_write_bytecode = True
sys.path.insert(0, str(SKILL / "scripts"))
import prepare  # noqa: E402


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", choices=("both", "codex", "antigravity"), default="both")
    parser.add_argument("--offline", action="store_true")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    home = Path.home()
    targets = {"codex": home / ".agents/skills", "antigravity": home / ".gemini/config/skills"}
    locations = list(targets.values()) if args.target == "both" else [targets[args.target]]
    files = {p.relative_to(SKILL).as_posix(): p.read_bytes() for p in SKILL.rglob("*")
             if p.is_file() and not p.is_symlink() and "__pycache__" not in p.parts
             and p.suffix in (".md", ".py", ".json", ".yaml")}
    failed = False
    for base in locations:
        dest = base / "3dweb"
        if dest.exists() or dest.is_symlink():
            if any(not (dest / path).is_file() or
                   (dest / path).read_bytes().replace(b"\r\n", b"\n") != data.replace(b"\r\n", b"\n")
                   for path, data in files.items()):
                print(f"! Se conserva otra versión en {dest}", file=sys.stderr)
                failed = True
                continue
        elif args.check:
            print(f"! Ausente: {dest}", file=sys.stderr)
            failed = True
            continue
        else:
            prepare.publish(dest, files)
        print(f"3DWEB -> {dest}")
    found, errors = prepare.resolve(list(dict.fromkeys(locations + prepare.roots())),
                                    check=args.check, offline=args.offline)
    print(f"Dependencias disponibles: {len(found)}/5")
    return int(failed or bool(errors))


if __name__ == "__main__":
    sys.exit(main())
