from __future__ import annotations

import ast
import io
import json
import re
import subprocess
import sys
import tokenize
from pathlib import Path

CODE = (".py", ".ts", ".tsx", ".js", ".jsx", ".mjs")
GENERATED = frozenset({"frontend/src/lib/api/schema.d.ts"})
DIRECTIVE = re.compile(
    r"^(#!|#\s*(noqa|type:\s*ignore|pragma|-\*-)|//\s*(eslint-|@ts-expect-error)|/\*\s*eslint-|///\s*<reference)"
)


def git(*args: str) -> str:
    return subprocess.run(["git", *args], capture_output=True, text=True, encoding="utf-8", check=True).stdout


def added_lines(base: str) -> dict[str, set[int]]:
    merge_base = git("merge-base", "HEAD", base).strip()
    lines: dict[str, set[int]] = {}
    path = None
    for line in git(
        "diff", "-U0", "--no-color", "--diff-filter=AM", merge_base, "--", *(f"*{e}" for e in CODE)
    ).splitlines():
        if line.startswith("+++ "):
            path = line[6:] if line.startswith("+++ b/") else None
        elif line.startswith("@@") and path:
            m = re.search(r"\+(\d+)(?:,(\d+))?", line)
            assert m
            start, count = int(m.group(1)), int(m.group(2) or 1)
            lines.setdefault(path, set()).update(range(start, start + count))
    for path in git(
        "ls-files", "--others", "--exclude-standard", "--", *(f"*{e}" for e in CODE)
    ).splitlines():
        lines[path] = set(range(1, len(Path(path).read_text(encoding="utf-8").splitlines()) + 1))
    return {p: n for p, n in lines.items() if n and Path(p).exists() and p not in GENERATED}


def python_comments(path: str) -> list[tuple[int, str]]:
    source = Path(path).read_text(encoding="utf-8")
    tokens = tokenize.generate_tokens(io.StringIO(source).readline)
    found = [(t.start[0], t.string) for t in tokens if t.type == tokenize.COMMENT]
    for node in ast.walk(ast.parse(source)):
        if not isinstance(node, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)):
            continue
        first = node.body[0] if node.body else None
        if (
            isinstance(first, ast.Expr)
            and isinstance(first.value, ast.Constant)
            and isinstance(first.value.value, str)
        ):
            assert first.end_lineno is not None
            found += [
                (line, f'"""{first.value.value.strip()}"""')
                for line in range(first.lineno, first.end_lineno + 1)
            ]
    return found


def script_comments(paths: list[str]) -> dict[str, list[tuple[int, str]]]:
    if not paths:
        return {}
    out = subprocess.run(
        ["node", "scripts/list_comments.mjs", *paths], capture_output=True, text=True, encoding="utf-8"
    )
    if out.returncode != 0:
        sys.exit(f"scripts/list_comments.mjs failed (is frontend/node_modules installed?):\n{out.stderr}")
    return {p: [(c["line"], c["text"]) for c in found] for p, found in json.loads(out.stdout).items()}


def main() -> None:
    base = sys.argv[1] if len(sys.argv) > 1 else "origin/main"
    added = added_lines(base)
    found = {p: python_comments(p) for p in added if p.endswith(".py")}
    found |= script_comments([p for p in added if not p.endswith(".py")])
    first_lines: dict[tuple[str, str], int] = {}
    for path, comments in sorted(found.items()):
        for line, text in comments:
            if line in added[path] and not DIRECTIVE.match(text.strip()):
                first_lines.setdefault((path, text), line)
    hits = [
        f"{path}:{line}: {(text.strip().splitlines() or [''])[0].strip()}"
        for (path, text), line in first_lines.items()
    ]
    if hits:
        print(
            'New code comments are not allowed (CLAUDE.md, "No code comments"):',
            *hits,
            sep="\n",
            file=sys.stderr,
        )
        sys.exit(1)
    print(f"No new comments in {len(added)} changed code file(s)")


if __name__ == "__main__":
    main()
