#!/usr/bin/env bash
# The checks for plates. Exit 0 only when the branch is fit to review.
#
# The gate runs this script with the job's worktree as the working directory.
# Same steps as .github/workflows/test.yml (ruff, mypy, pytest), plus a few
# repo rules. Tests that need Postgres run against plates_test on
# 127.0.0.1:5433 (tests/conftest.py). Run by hand without a reachable DB and
# POSTGRES_PASSWORD they skip; the gate passes the credentials, a per-job
# TEST_POSTGRES_DB and TEST_REQUIRE_DB=1, so there they must run.
set -euo pipefail

# A Python that really runs: on Windows `python3` can be the Microsoft Store
# stub, which exists on PATH but fails.
PY=""
for candidate in "${PYTHON:-}" .venv/bin/python .venv/Scripts/python python3 python; do
  if [ -n "$candidate" ] && "$candidate" -c 'import sys; sys.exit(sys.version_info < (3, 11))' >/dev/null 2>&1; then
    PY="$candidate"
    break
  fi
done
if [ -z "$PY" ]; then
  echo "No Python 3.11+ found (set PYTHON=/path/to/python)" >&2
  exit 1
fi
echo "== Using $("$PY" --version) at $PY"

echo "== No secrets or real business data are tracked"
if git ls-files | grep -E '(^|/)\.env$|(^|/)\.env\.[^/]*$|\.pem$|(^|/)id_ed25519|_deploy(\.pub)?$|(^|/)dozzle_users\.yml$|^data/|\.xlsx?$' | grep -v '^\.env\.example$'; then
  echo "These files must never be committed (see .gitignore)" >&2
  exit 1
fi

echo "== No new code comments"
if [ -f scripts/check_new_comments.py ]; then
  "$PY" scripts/check_new_comments.py "${CHECKS_BASE:-origin/main}"
fi

echo "== Dev dependencies"
# Installed by the setup in CLAUDE.md (a .venv in the worktree); never here,
# so the gate never touches a global Python.
if ! "$PY" -c 'import ruff, mypy, pytest, xdist' >/dev/null 2>&1; then
  echo "ruff/mypy/pytest/xdist missing for $PY: run the CLAUDE.md setup in this checkout" >&2
  exit 1
fi

# A branch that only touches the front end, docs, Markdown or agent/skill files
# can't change what ruff, mypy or pytest see, so those three are skipped there
# (about 4 of the 5 minutes). CI (.github/workflows/test.yml) still runs the
# whole suite on every PR. FULL_CHECKS=1 forces them; so does any other path
# (deploy/ included: tests read the nginx config), uncommitted changes
# included, and a branch with no changes or no reachable base.
PY_CHECKS=1
if [ "${FULL_CHECKS:-0}" != 1 ] && base=$(git merge-base HEAD "${CHECKS_BASE:-origin/main}" 2>/dev/null); then
  changed=$( { git diff --name-only "$base"; git ls-files --others --exclude-standard; } | sort -u)
  if [ -n "$changed" ] && ! printf '%s\n' "$changed" | grep -qvE '^(frontend/|docs/|\.claude/)|^[^/]+\.md$'; then
    PY_CHECKS=0
    echo "== Python checks skipped: only frontend/, docs/, .claude/ or top-level .md files changed"
  fi
fi

if [ "${SKIP_PY_CHECKS:-0}" = 1 ]; then
  PY_CHECKS=0
  echo "== Python checks skipped: SKIP_PY_CHECKS=1 (the factory gate reads them from CI)"
fi

if [ "$PY_CHECKS" = 1 ]; then
  echo "== Lint (ruff)"
  "$PY" -m ruff check app/

  echo "== Type-check (mypy)"
  "$PY" -m mypy app/

  echo "== Tests (pytest)"
  "$PY" -m pytest -q -p no:cacheprovider -n auto
fi

echo "== Check shell scripts"
for f in scripts/*.sh factory/checks.sh; do bash -n "$f"; done

echo "== Factory scripts"
# compile() checks the syntax without writing __pycache__ into the worktree
for f in factory/bin/*; do [ -f "$f" ] || continue; "$PY" -c 'import sys; compile(open(sys.argv[1]).read(), sys.argv[1], "exec")' "$f"; done
