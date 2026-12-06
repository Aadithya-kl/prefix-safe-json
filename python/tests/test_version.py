"""Tests for package version metadata consistency."""
from __future__ import annotations

import importlib.metadata

import psj_langchain


def test_version_matches_pyproject() -> None:
    """Ensure psj_langchain.__version__ matches installed package metadata."""
    assert psj_langchain.__version__ == importlib.metadata.version(
        "prefix-safe-json-langchain"
    )
