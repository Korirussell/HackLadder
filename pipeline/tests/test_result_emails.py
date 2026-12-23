"""Result emails: who gets one, what it says, and that it's sent once. No email leaves the tests."""

from __future__ import annotations

import json
import os
from collections.abc import Iterator
from typing import Any

import httpx
import psycopg
import pytest

from hackladder.emails.results import ResultEmail, Sender, compose, due, send

PLACED = ResultEmail(
    1,
    2,
    "ana@example.com",
    "Ana <Test>",
    "ana",
    "tok",
    "Test Hacks",
    "test-hacks",
    1608,
    75,
    True,
    4,
    7,
    0.02,
)


def test_a_placement_shows_the_climb_and_rank() -> None:
    email = compose(PLACED)
    assert email["subject"] == "Test Hacks results are in"
    assert "Your rating is 1,608, up 75." in str(email["text"])
    assert "#7 on the ladder" in str(email["text"])
    assert "Ana &lt;Test&gt;" in str(email["html"])
    assert "List-Unsubscribe-Post" in dict(email["headers"])  # type: ignore[call-overload]


def test_no_placement_never_mentions_a_rating_loss_or_a_low_rank() -> None:
    newcomer = ResultEmail(
        1, 2, "a@example.com", "Bo", "bo", "tok", "Test Hacks", "t", 1000, -12, False, 1, 48000, 97.0
    )
    text = str(compose(newcomer)["text"])
    assert "entered 1 rated hackathon." in text
    assert not any(hurtful in text for hurtful in ("rating is", "48,000", "12"))


@pytest.fixture
def conn() -> Iterator[psycopg.Connection[Any]]:
    with psycopg.connect(os.environ["DATABASE_URL"]) as c:
        c.execute("insert into auth.users (id, email) values (gen_random_uuid(), 'ana-mail@example.com')")
        c.execute(
            "insert into public.people (slug, display_name, claimed_by, claimed_at)"
            " select 'mail-ana', 'Mail Ana', id, now() from auth.users where email = 'ana-mail@example.com'"
        )
        c.execute("insert into public.people (slug, display_name) values ('mail-unclaimed', 'Mail Nobody')")
        c.execute(
            "insert into public.hackathons (source, source_id, slug, title, url, ends_on) values"
            " ('test', 'm1', 'mail-new', 'Mail New', 'https://example.com/n', current_date - 5),"
            " ('test', 'm2', 'mail-old', 'Mail Old', 'https://example.com/o', current_date - 400)"
        )
        c.execute(
            "insert into public.rating_history select p.id, h.id, h.ends_on, 1000, 1080 from public.people p,"
            " public.hackathons h where p.slug like 'mail-%' and h.slug like 'mail-%'"
        )
        c.execute(
            "insert into public.ratings (person_id, mu, sigma, score, events, placements, grand_prizes,"
            " provisional) select id, 25, 8, 1080, 2, 1, 0, true from public.people where slug like 'mail-%'"
        )
        c.execute(
            "insert into public.email_settings (person_id, results)"
            " select id, true from public.people where slug like 'mail-%'"
        )
        c.commit()
        yield c
        c.rollback()
        c.execute("delete from public.hackathons where slug like 'mail-%'")
        c.execute("delete from public.people where slug like 'mail-%'")
        c.execute("delete from auth.users where email = 'ana-mail@example.com'")
        c.commit()


@pytest.mark.db
@pytest.mark.skipif(not os.environ.get("DATABASE_URL"), reason="needs DATABASE_URL")
def test_each_new_result_is_emailed_once_to_claimed_owners(conn: psycopg.Connection[Any]) -> None:
    waiting = due(conn)
    assert [(e.to, e.event) for e in waiting] == [("ana-mail@example.com", "Mail New")]
    posted: list[dict[str, Any]] = []

    def accept(request: httpx.Request) -> httpx.Response:
        posted.append(json.loads(request.content))
        return httpx.Response(200, json={"id": "x"})

    with httpx.Client(transport=httpx.MockTransport(accept)) as client:
        assert send(conn, waiting, Sender("key", "HackLadder <r@example.com>"), client, pause=0) == 1
    assert posted[0]["to"] == ["ana-mail@example.com"]
    assert due(conn) == []
