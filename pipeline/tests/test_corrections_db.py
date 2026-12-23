"""Approved corrections reach the rating run's inputs, and stay there (§7.4)."""

from __future__ import annotations

import os
from collections.abc import Iterator
from typing import Any

import psycopg
import pytest

from hackladder.config import load_rating_config
from hackladder.rate.corrections import Applied, apply_corrections

pytestmark = [
    pytest.mark.db,
    pytest.mark.skipif(not os.environ.get("DATABASE_URL"), reason="needs DATABASE_URL"),
]


@pytest.fixture
def conn() -> Iterator[psycopg.Connection[Any]]:
    with psycopg.connect(os.environ["DATABASE_URL"]) as c:
        c.execute(
            "insert into public.hackathons (source, source_id, slug, title, url, ends_on)"
            " values ('test', 'co1', 'co-hack', 'Co Hack', 'https://example.com/co', current_date - 5)"
        )
        c.execute("insert into public.people (slug, display_name) values ('co-a', 'Co A'), ('co-b', 'Co B')")
        c.execute(
            "insert into public.accounts (source, source_id, display_name, person_id)"
            " select 'devpost', slug, display_name, id from public.people where slug like 'co-%'"
        )
        c.execute(
            "insert into public.projects (source, source_id, hackathon_id, title, is_winner)"
            " select 'test', 'co-p', id, 'Co P', true from public.hackathons where slug = 'co-hack'"
        )
        c.execute(
            "insert into public.project_members select p.id, a.id from public.projects p, public.accounts a"
            " where p.source_id = 'co-p' and a.source_id = 'co-a'"
        )
        c.execute(
            "insert into public.prizes_won select id, 'Best Use of X', 4 from public.projects"
            " where source_id = 'co-p'"
        )
        yield c
        c.rollback()


def _approve(conn: psycopg.Connection[Any], person: str, kind: str, prizes: list[str] | None = None) -> None:
    conn.execute(
        "insert into public.corrections (person_id, kind, status, reviewed_at, project_id, prizes)"
        " select p.id, %s, 'approved', clock_timestamp(), pr.id, %s from public.people p, public.projects pr"
        " where p.slug = %s and pr.source_id = 'co-p'",
        (kind, prizes, person),
    )


def _members(conn: psycopg.Connection[Any]) -> list[str]:
    return [
        r[0]
        for r in conn.execute(
            "select a.source_id from public.project_members m join public.accounts a on a.id = m.account_id"
            " join public.projects p on p.id = m.project_id where p.source_id = 'co-p' order by 1"
        ).fetchall()
    ]


def test_members_are_removed_and_added_and_the_latest_decision_wins(conn: psycopg.Connection[Any]) -> None:
    config = load_rating_config(conn)
    _approve(conn, "co-a", "remove_project")
    _approve(conn, "co-b", "add_to_project")
    assert apply_corrections(conn, config) == Applied(removed=1, added=1, replaced=0)
    assert _members(conn) == ["co-b"]
    assert apply_corrections(conn, config) == Applied(0, 0, 0)
    _approve(conn, "co-a", "add_to_project")
    apply_corrections(conn, config)
    assert _members(conn) == ["co-a", "co-b"]


def test_prizes_are_replaced_and_survive_another_crawl(conn: psycopg.Connection[Any]) -> None:
    config = load_rating_config(conn)
    _approve(conn, "co-a", "fix_placement", ["Grand Prize", "Best Use of X"])
    assert apply_corrections(conn, config).replaced == 1
    conn.execute("delete from public.prizes_won where prize_name = 'Grand Prize'")
    assert apply_corrections(conn, config).replaced == 1
    names = conn.execute(
        "select array_agg(prize_name order by prize_name) from public.prizes_won w"
        " join public.projects p on p.id = w.project_id where p.source_id = 'co-p'"
    ).fetchone()
    assert names == (["Best Use of X", "Grand Prize"],)
    assert apply_corrections(conn, config).replaced == 0


def test_an_empty_prize_list_means_the_project_did_not_place(conn: psycopg.Connection[Any]) -> None:
    _approve(conn, "co-a", "fix_placement", [])
    apply_corrections(conn, load_rating_config(conn))
    row = conn.execute(
        "select is_winner, (select count(*) from public.prizes_won w where w.project_id = p.id)"
        " from public.projects p where source_id = 'co-p'"
    ).fetchone()
    assert row == (False, 0)
