"""Approved corrections change the rating run's inputs before anything is rated (§2, §7.4).

Applied on every run, because a later crawl of the same event can bring the old data back.
"""

from __future__ import annotations

from dataclasses import dataclass

from hackladder.config import RatingConfig
from hackladder.db import Connection


@dataclass(frozen=True, slots=True)
class Applied:
    removed: int
    added: int
    replaced: int


def apply_corrections(conn: Connection, config: RatingConfig) -> Applied:
    removed = conn.execute(
        "delete from public.project_members m using public.corrections c, public.accounts a"
        " where c.status = 'approved' and c.kind = 'remove_project' and c.project_id = m.project_id"
        " and a.id = m.account_id and a.person_id = c.person_id"
        " and not exists (select 1 from public.corrections later where later.status = 'approved'"
        "   and later.kind = 'add_to_project' and later.project_id = c.project_id"
        "   and later.person_id = c.person_id and later.reviewed_at > c.reviewed_at)"
    ).rowcount
    added = conn.execute(
        "insert into public.project_members (project_id, account_id)"
        " select c.project_id, (select min(a.id) from public.accounts a where a.person_id = c.person_id)"
        " from public.corrections c where c.status = 'approved' and c.kind = 'add_to_project'"
        " and c.project_id is not null"
        " and exists (select 1 from public.accounts a where a.person_id = c.person_id)"
        " and not exists (select 1 from public.project_members m"
        "   join public.accounts a on a.id = m.account_id"
        "   where m.project_id = c.project_id and a.person_id = c.person_id)"
        " and not exists (select 1 from public.corrections later where later.status = 'approved'"
        "   and later.kind = 'remove_project' and later.project_id = c.project_id"
        "   and later.person_id = c.person_id and later.reviewed_at > c.reviewed_at)"
        " on conflict do nothing"
    ).rowcount
    return Applied(removed, added, _replace_prizes(conn, config))


def _replace_prizes(conn: Connection, config: RatingConfig) -> int:
    rows = conn.execute(
        "select distinct on (c.project_id) c.project_id, h.slug, c.prizes,"
        " array(select w.prize_name from public.prizes_won w where w.project_id = c.project_id order by 1)"
        " from public.corrections c join public.projects p on p.id = c.project_id"
        " join public.hackathons h on h.id = p.hackathon_id"
        " where c.status = 'approved' and c.kind = 'fix_placement' and c.prizes is not null"
        " order by c.project_id, c.reviewed_at desc"
    ).fetchall()
    replaced = 0
    for project, event, prizes, current in rows:
        if sorted(set(prizes)) == sorted(set(current)):
            continue
        conn.execute("delete from public.prizes_won where project_id = %s", (project,))
        for prize in dict.fromkeys(prizes):
            conn.execute(
                "insert into public.prizes_won (project_id, prize_name, tier) values (%s, %s, %s)",
                (project, prize, config.prize_tiers.tier(prize, event)),
            )
        conn.execute("update public.projects set is_winner = %s where id = %s", (bool(prizes), project))
        replaced += 1
    return replaced
