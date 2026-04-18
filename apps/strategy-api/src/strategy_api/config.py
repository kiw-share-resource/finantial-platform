"""Environment config. Real env parsing lands in Phase 4 with pydantic-settings.

Phase 3 exposes only a placeholder so the package name is importable.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Config:
    """Stub config. Replaced by pydantic-settings in Phase 4."""

    pass
