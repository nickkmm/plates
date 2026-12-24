from __future__ import annotations

import ast
from pathlib import Path

import pytest

APP = Path(__file__).resolve().parents[1] / "app"


def _imports_by_package() -> dict[str, set[str]]:
    edges: dict[str, set[str]] = {}
    for path in APP.rglob("*.py"):
        package = path.relative_to(APP).parts[0].removesuffix(".py")
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8"))):
            if isinstance(node, ast.Import):
                modules = [alias.name for alias in node.names]
            elif isinstance(node, ast.ImportFrom) and node.module and node.level == 0:
                modules = [node.module]
            else:
                continue
            for module in modules:
                parts = module.split(".")
                if parts[0] == "app" and len(parts) > 1 and parts[1] != package:
                    edges.setdefault(package, set()).add(parts[1])
    return edges


EDGES = _imports_by_package()


def _importers_of(target: str) -> set[str]:
    return {package for package, targets in EDGES.items() if target in targets}


def test_shared_imports_no_domain() -> None:
    assert EDGES.get("shared", set()) == set()


def test_portal_imports_only_orders_and_shared() -> None:
    assert EDGES.get("portal", set()) <= {"orders", "shared"}


def test_siigo_imports_only_shared() -> None:
    assert EDGES.get("siigo", set()) <= {"shared"}


@pytest.mark.parametrize("package", ["portal", "dashboard"])
def test_only_main_imports(package: str) -> None:
    assert _importers_of(package) <= {"main"}
