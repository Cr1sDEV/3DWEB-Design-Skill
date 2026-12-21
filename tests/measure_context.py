"""Optional benchmark. Run with uv run --with tiktoken tests/measure_context.py."""
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
import sys

import tiktoken

skill = Path(__file__).resolve().parents[1] / "skills/3dweb"
sys.path.insert(0, str(skill / "scripts"))
import prepare

encoding = tiktoken.get_encoding("o200k_base")


def tokens(text):
    return len(encoding.encode_ordinary(text))


def size(path):
    return tokens(path.read_text(encoding="utf-8"))


if __name__ == "__main__":
    names = list(prepare.PASSAGES)
    found, errors = prepare.resolve(prepare.roots(), names, check=True)
    if errors:
        sys.exit(f"Faltan dependencias para medir la comparación completa ({len(found)}/{len(names)}).")
    print(f"{len(names)} SKILL.md:", sum(size(p / "SKILL.md") for p in found.values()))
    entry = size(skill / "SKILL.md")
    guides = sum(size(p) for p in (skill / "references").glob("*.md"))
    print("3DWEB:", entry, "| guías opcionales:", guides)
    for focus in prepare.FOCUSES:
        filename, *titles = prepare.FOCUSES[focus]
        with redirect_stdout(StringIO()) as out:
            prepare.guide(filename, *titles)
            for name in prepare.select([focus], react=True):
                if name in found:
                    print(f"[{name}] {prepare.excerpt(name, found[name], [focus])}")
        print(f"{focus} --react + 3DWEB:", entry + tokens(out.getvalue()))
