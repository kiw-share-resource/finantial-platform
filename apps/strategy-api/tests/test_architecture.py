"""Enforce hexagonal import boundaries.

Rules:
- domain/     imports nothing outside stdlib and `strategy_api.domain.*`
- ports/      imports only stdlib, typing, and `strategy_api.domain.*`
- application/ imports only stdlib, `strategy_api.domain.*`, and `strategy_api.ports.*`

Uses `importlib` and AST parsing — no external lib needed.
"""

from __future__ import annotations

import ast
from pathlib import Path

SRC = Path(__file__).parent.parent / "src" / "strategy_api"

ALLOWED_EXTERNAL = {
    "sortedcontainers",  # used by domain.book.order_book
}


def _top_level_imports(py_path: Path) -> set[str]:
    """Extract all imported module paths from a Python file.

    For standard imports, returns top-level component only (e.g., 'requests').
    For strategy_api imports, returns the full submodule path
    (e.g., 'strategy_api.domain.types').
    """
    tree = ast.parse(py_path.read_text())
    names: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                # import X.Y -> track X (unless it's strategy_api, track full path)
                if alias.name.startswith("strategy_api"):
                    names.add(alias.name)
                else:
                    names.add(alias.name.split(".")[0])
        elif isinstance(node, ast.ImportFrom):
            # from X.Y.Z import ... -> track X (unless X is strategy_api, track full X.Y.Z)
            if node.module and node.module.startswith("strategy_api"):
                names.add(node.module)
            elif node.module:
                names.add(node.module.split(".")[0])
    return names


def _collect_py_files(layer: str) -> list[Path]:
    return [p for p in (SRC / layer).rglob("*.py") if p.name != "__init__.py"]


class TestImportBoundaries:
    def test_domain_has_no_forbidden_imports(self) -> None:
        for py in _collect_py_files("domain"):
            imports = _top_level_imports(py)
            for name in imports:
                if name.startswith("strategy_api"):
                    # only other domain modules allowed
                    assert name.startswith("strategy_api.domain"), (
                        f"{py} imports {name} — domain must not depend on other layers"
                    )
                elif name not in ALLOWED_EXTERNAL and not _is_stdlib(name):
                    raise AssertionError(
                        f"{py} imports non-stdlib, non-allowlisted module {name!r}"
                    )

    def test_ports_only_imports_domain(self) -> None:
        for py in _collect_py_files("ports"):
            imports = _top_level_imports(py)
            for name in imports:
                if name.startswith("strategy_api"):
                    assert name.startswith("strategy_api.domain"), (
                        f"{py} imports {name} — ports must only depend on domain"
                    )

    def test_application_imports_only_domain_ports_and_application(self) -> None:
        # Application services may compose other application services (e.g. a
        # BacktestRunner reusing FeatureAggregator). The forbidden directions
        # remain: no imports from api, recording, or adapters.
        for py in _collect_py_files("application"):
            imports = _top_level_imports(py)
            for name in imports:
                if name.startswith("strategy_api"):
                    assert name.startswith(
                        ("strategy_api.domain", "strategy_api.ports", "strategy_api.application"),
                    ), (
                        f"{py} imports {name} — application may only depend on domain, ports, or application"
                    )


def _is_stdlib(module_name: str) -> bool:
    """Approximate stdlib check for Python 3.12. Keeps the test self-contained."""
    import sys

    stdlib_names = getattr(sys, "stdlib_module_names", None)
    if stdlib_names is None:
        # Python < 3.10 fallback (shouldn't hit — we pin 3.12).
        return True
    return module_name in stdlib_names
