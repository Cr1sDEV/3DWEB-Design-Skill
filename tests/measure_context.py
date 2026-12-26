"""Context budget checker and optional token benchmark.

Run offline budget checks with:
  python tests/measure_context.py --budgets

Run full o200k_base token comparison (when tiktoken + 19 specialists exist) with:
  uv run --with tiktoken tests/measure_context.py
"""
import argparse
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
import sys

try:
    import tiktoken
except ImportError:
    tiktoken = None

skill = Path(__file__).resolve().parents[1] / "skills/3dweb"
sys.path.insert(0, str(skill / "scripts"))
import prepare  # noqa: E402

SKILL_MD_LIMIT = 950
FOCUS_LIMIT = 2300
UI_COMBO_LIMIT = 4200
PROPOSE_LIMIT = 2000

encoding = tiktoken.get_encoding("o200k_base") if tiktoken is not None else None


def tokens(text):
    if encoding is None:
        return None
    return len(encoding.encode_ordinary(text))


def size(path):
    return tokens(path.read_text(encoding="utf-8"))


def render_focuses(focuses):
    seen = set()
    with redirect_stdout(StringIO()) as out:
        for task in focuses:
            filename, *titles = prepare.FOCUSES[task]
            for title in titles:
                if (filename, title) not in seen:
                    prepare.guide(filename, title)
                    seen.add((filename, title))
    return out.getvalue()


def render_propose(kind):
    with redirect_stdout(StringIO()) as out:
        prepare.propose(kind)
    return out.getvalue()


def format_row(label, text, limit):
    chars = len(text)
    words = len(text.split())
    headroom = limit - 1 - chars
    ok = chars < limit
    status = "OK" if ok else "OVER"
    tok = tokens(text)
    tok_col = f" | {tok:4d} tok" if tok is not None else ""
    sign = "+" if headroom >= 0 else ""
    return ok, f"  {label:<22} {chars:4d}/{limit:<4d} chars ({sign}{headroom:4d} headroom) | {words:3d} words{tok_col} [{status}]"


def print_budgets():
    all_ok = True
    print("=== 3DWEB Context Budgets (strict < limit, matching tests/test_skill.py) ===")

    entry_text = (skill / "SKILL.md").read_text(encoding="utf-8")
    ok, line = format_row("SKILL.md", entry_text, SKILL_MD_LIMIT)
    all_ok &= ok
    print("\n[Entry]")
    print(line)

    focus_rows = []
    for focus in prepare.FOCUSES:
        text = render_focuses([focus])
        focus_rows.append((len(text), focus, text))
    focus_rows.sort(key=lambda item: (-item[0], item[1]))
    print(f"\n[Focuses ({len(focus_rows)}, limit < {FOCUS_LIMIT})]")
    for _, focus, text in focus_rows:
        ok, line = format_row(f"--focus {focus}", text, FOCUS_LIMIT)
        all_ok &= ok
        print(line)

    combo_text = render_focuses(["componentes", "micro"])
    ok, line = format_row("componentes + micro", combo_text, UI_COMBO_LIMIT)
    all_ok &= ok
    print(f"\n[Combined UI Focus (limit < {UI_COMBO_LIMIT})]")
    print(line)

    propose_rows = []
    for kind in prepare.PROFILES:
        text = render_propose(kind)
        propose_rows.append((len(text), kind, text))
    propose_rows.sort(key=lambda item: (-item[0], item[1]))
    print(f"\n[Proposals ({len(propose_rows)}, limit < {PROPOSE_LIMIT})]")
    for _, kind, text in propose_rows:
        ok, line = format_row(f"--propose {kind}", text, PROPOSE_LIMIT)
        all_ok &= ok
        print(line)

    print("\nSummary:", "PASS (all budgets within limits)" if all_ok else "FAIL (budget exceeded)")
    return 0 if all_ok else 1


def print_token_comparison(found, names):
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
    return 0


def main():
    parser = argparse.ArgumentParser(description="Measure 3DWEB context budgets and optional token usage.")
    parser.add_argument(
        "--budgets",
        action="store_true",
        help="Muestra caracteres, palabras y margen frente a todos los límites de test_skill.py (offline).",
    )
    args = parser.parse_args()

    if args.budgets:
        return print_budgets()

    names = list(prepare.PASSAGES)
    with redirect_stdout(StringIO()):
        err_buf = StringIO()
        old_stderr = sys.stderr
        sys.stderr = err_buf
        try:
            found, errors = prepare.resolve(prepare.roots(), names, check=True)
        finally:
            sys.stderr = old_stderr

    if encoding is not None and not errors:
        return print_token_comparison(found, names)

    reasons = []
    if encoding is None:
        reasons.append("tiktoken no instalado")
    if errors:
        reasons.append(f"especialistas externos disponibles: {len(found)}/{len(names)}")
    print(
        f"Modo offline ({'; '.join(reasons)}): mostrando presupuestos locales (--budgets).\n",
        file=sys.stderr,
    )
    return print_budgets()


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    sys.exit(main())
