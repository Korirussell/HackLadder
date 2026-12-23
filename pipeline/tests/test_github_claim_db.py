"""The database reads a GitHub link from real saved Devpost profiles (§11)."""

from __future__ import annotations

import os

import psycopg
import pytest
from conftest import read_fixture

pytestmark = [
    pytest.mark.db,
    pytest.mark.skipif(not os.environ.get("DATABASE_URL"), reason="needs DATABASE_URL"),
]


@pytest.mark.parametrize(
    ("page", "github"),
    [
        ("NilsIrl", "nilsirl"),
        ("dylanjpaulson", "dylanjpaulson"),
        ("jemsbhai", "jemsbhai"),
        ("aaravwattal", None),
    ],
)
def test_reads_the_linked_github_account(page: str, github: str | None) -> None:
    with psycopg.connect(os.environ["DATABASE_URL"]) as conn:
        row = conn.execute("select public.linked_github(%s)", (read_fixture(f"user/{page}.html"),)).fetchone()
    assert row == (github,)
