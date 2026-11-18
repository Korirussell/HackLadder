"""The /api/revalidate body `hl rate --revalidate-file` writes (§15 2026-11-18)."""

from __future__ import annotations

from hackladder.cli import revalidate_body


def test_targeted_refresh_sends_boards_and_changed_pages() -> None:
    assert revalidate_body(("event:x", "hacker:a")) == {"tags": ["ratings", "event:x", "hacker:a"]}


def test_nothing_changed_still_refreshes_boards() -> None:
    assert revalidate_body(()) == {"tags": ["ratings"]}


def test_too_many_changes_refreshes_everything() -> None:
    assert revalidate_body(None) == {}
