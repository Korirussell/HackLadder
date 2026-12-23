"""`hl rate`: rebuild every rating output from scratch and publish it (§7.6, §8, §8.7).

Reads the admin config and the rated events, replays them, writes the *_next shadow tables,
swaps them in with publish_gold() in one transaction, and refreshes search. Never edits a
rating row by hand: change the inputs (config, corrections) and rerun.
"""

from __future__ import annotations

import hashlib
import json
from collections import defaultdict
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date
from typing import Any

from psycopg.types.json import Jsonb

from hackladder.config import RatingConfig, load_rating_config
from hackladder.db import Connection
from hackladder.rate.corrections import apply_corrections
from hackladder.rate.crews import crews
from hackladder.rate.events import analyze
from hackladder.rate.model import DISPLAY_BASE, Event, Team, prize_bonus, replay, team_rank
from hackladder.rate.published import PARAMETERS, publish
from hackladder.rate.refresh import changed_page_tags
from hackladder.rate.series import Edition, Series, group_editions

# School boards (§8.4): a school's score is the mean of its top SCHOOL_TOP_N hackers' scores,
# padded with SCHOOL_PRIOR_WEIGHT imaginary new hackers (DISPLAY_BASE), so a school appears from
# its first rated hacker but can't top the board on one lucky score (§15 2026-12-16).
SCHOOL_TOP_N = 10
SCHOOL_PRIOR_WEIGHT = 5
# Bump whenever the code changes what a rating run publishes (math, display scale, what gets
# stored), so `hl rate --if-changed` rebuilds once after the deploy instead of skipping because
# the data and config haven't changed. 2: display scale 200, win-odds noise beta, ratings.rank.
# 3: school boards shrink toward a new hacker and count everyone on the live board.
# 4: series grouped by event name.
# 5: the published score (rate/published.py) replaces mu - 3 sigma everywhere it is shown.
# 6: published score and school boards together.
RATING_VERSION = 6


def board_order(
    rep: Any, skill: Mapping[Any, float], hidden: set[Any], *, today: date, inactive_after_months: int
) -> list[Any]:
    """Everyone on the live board, best first (§15 2026-11-04): every hacker with a rated event who
    isn't hidden and competed within the inactivity window. Positions are exact: unrounded
    skill, then the most recent event, then the person id, so equal scores never share a rank."""
    year, month = divmod(today.year * 12 + today.month - 1 - inactive_after_months, 12)
    cutoff = date(year, month + 1, min(today.day, 28))

    def key(p: Any) -> tuple[Any, ...]:
        s = rep.stats[p]
        last = s.last_event_on.toordinal() if s.last_event_on else 0
        return (-skill[p], -last, str(p))

    ladder = [
        p for p, s in rep.stats.items()
        if s.events >= 1 and p not in hidden and (s.last_event_on is None or s.last_event_on >= cutoff)
    ]  # fmt: skip
    return sorted(ladder, key=key)


@dataclass(frozen=True, slots=True)
class RateSummary:
    events: int
    people: int
    ranked: int
    series: int
    crews: int
    noise: float
    # Cache tags of the pages this publish changed; None means refresh every page (rate/refresh.py).
    page_tags: tuple[str, ...] | None = None


def season_of(d: date) -> str:
    """Aug-Jul seasons (§16): 2025-08-01 -> '2025-26'."""
    start = d.year if d.month >= 8 else d.year - 1
    return f"{start}-{str(start + 1)[2:]}"


def load_events(
    conn: Connection, config: RatingConfig
) -> tuple[list[Event], dict[int, tuple[str, str, str]]]:
    """Rated events as model input, plus id -> (slug, url, title) for series and tiers."""
    meta = {
        int(r[0]): (str(r[1]), str(r[2]), str(r[3]))
        for r in conn.execute(
            "select id, slug, url, title from public.hackathons where id = any(%s) and ends_on is not null",
            (sorted(config.rated_hackathon_ids),),
        ).fetchall()
    }
    teams: dict[int, list[Team]] = defaultdict(list)
    rows = conn.execute(
        "select p.hackathon_id, p.source_id, p.is_winner, p.anonymous_members,"
        " coalesce(array_agg(distinct a.person_id) filter (where a.person_id is not null), '{}'),"
        " coalesce(array_agg(distinct w.prize_name) filter (where w.prize_name is not null), '{}')"
        " from public.projects p"
        " left join public.project_members m on m.project_id = p.id"
        " left join public.accounts a on a.id = m.account_id"
        " left join public.prizes_won w on w.project_id = p.id"
        " where p.hackathon_id = any(%s) group by p.id order by p.source_id",
        (list(meta),),
    ).fetchall()
    for hid, key, is_winner, anonymous, people, prizes in rows:
        slug = meta[hid][0]
        tiers = [config.prize_tiers.tier(name, slug) for name in prizes]
        teams[hid].append(
            Team(
                str(key),
                team_rank(tiers, bool(is_winner)),
                tuple(sorted(people)),
                int(anonymous),
                prize_bonus(tiers),
            )
        )
    ends = dict(
        conn.execute("select id, ends_on from public.hackathons where id = any(%s)", (list(meta),)).fetchall()
    )
    events = [Event(hid, ends[hid], tuple(ts)) for hid, ts in teams.items()]
    return events, meta


def _series_ids(conn: Connection, series: dict[int, Series]) -> dict[str, int]:
    """Upsert event_series and point hackathons at them (manual series_overrides win)."""
    ids: dict[str, int] = {}
    for hid, group in series.items():
        if group.slug not in ids:
            row = conn.execute(
                "insert into public.event_series (slug, name) values (%s, %s)"
                " on conflict (slug) do update set name = excluded.name returning id",
                (group.slug, group.name),
            ).fetchone()
            assert row is not None
            ids[group.slug] = int(row[0])
        conn.execute(
            "update public.hackathons h set series_id = coalesce("
            " (select o.series_id from public.series_overrides o where o.hackathon_id = h.id), %s)"
            " where h.id = %s",
            (ids[group.slug], hid),
        )
    return ids


# Everything a rating run reads (§8.7), hashed order-independently. hackathons.series_id is left
# out because the run itself writes it; series_overrides is in instead.
_INPUTS = """
select concat_ws('|',
  (select count(*) || ':' || coalesce(sum(hashtext(id || ':' || hackathon_id || ':' || is_winner
          || ':' || anonymous_members)::bigint), 0) from public.projects),
  (select count(*) || ':' || coalesce(sum(hashtext(project_id || ':' || account_id)::bigint), 0)
     from public.project_members),
  (select count(*) || ':' || coalesce(sum(hashtext(id || ':' || coalesce(person_id, 0))::bigint), 0)
     from public.accounts),
  (select count(*) || ':' || coalesce(sum(hashtext(project_id || ':' || prize_name)::bigint), 0)
     from public.prizes_won),
  (select count(*) || ':' || coalesce(sum(hashtext(
          id || ':' || coalesce(school_id, 0) || ':' || hidden)::bigint), 0)
     from public.people),
  (select count(*) || ':' || coalesce(sum(hashtext(concat_ws(':', id, slug, url, title, ends_on))::bigint), 0)
     from public.hackathons),
  (select count(*) || ':' || coalesce(sum(hashtext(hackathon_id || ':' || series_id)::bigint), 0)
     from public.series_overrides))
"""


def input_fingerprint(conn: Connection, config: RatingConfig) -> str:
    """Changes whenever anything the ratings are built from changes: data, config or the rating
    code itself (RATING_VERSION)."""
    row = conn.execute(_INPUTS).fetchone()
    assert row is not None
    snapshot = json.dumps(config.snapshot(), sort_keys=True, default=str)
    return hashlib.sha256(f"v{RATING_VERSION}#{row[0]}#{snapshot}".encode()).hexdigest()


def last_fingerprint(conn: Connection) -> str | None:
    row = conn.execute(
        "select summary ->> 'fingerprint' from public.pipeline_runs"
        " where job = 'rate' and status = 'succeeded' order by started_at desc limit 1"
    ).fetchone()
    return None if row is None else row[0]


def run_ratings(conn: Connection, *, if_changed: bool = False) -> RateSummary | None:
    """Rebuild and publish everything. With ``if_changed``, do nothing (and return None) when the
    inputs match the last published run: every publish invalidates the whole site's cache and
    rewrites ~160k rows, so a no-op run is pure cost (Vercel ISR writes, Supabase Disk IO)."""
    config = load_rating_config(conn)
    conn.execute("select public.restore_unconfirmed_removals()")
    apply_corrections(conn, config)
    conn.commit()
    fingerprint = input_fingerprint(conn, config)
    if if_changed and fingerprint == last_fingerprint(conn):
        return None
    events, meta = load_events(conn, config)
    rep = replay(events)
    ends = {ev.id: ev.ends_on for ev in events}
    published = publish(rep.snapshots, ends)
    series = group_editions(
        {hid: Edition(url, title, ends.get(hid)) for hid, (_, url, title) in meta.items()}
    )
    event_rows, series_rows, noise = analyze(
        rep, {hid: group.slug for hid, group in series.items()}, published.skill
    )
    series_ids = _series_ids(conn, series)

    for table in (
        "ratings",
        "rating_history",
        "hackathon_strength",
        "series_strength",
        "crews",
        "school_ratings",
    ):
        conn.execute(f"truncate public.{table}_next")

    min_events = config.settings.provisional_min_events
    scores = {p: published.score(p) for p in rep.ratings}
    # Everyone is ranked from their first event; "provisional" (under min_events) is now only a
    # label. School boards count everyone on the live board too, shrunk toward a new hacker (§8.4).
    hidden = {r[0] for r in conn.execute("select id from public.people where hidden").fetchall()}
    ladder = board_order(
        rep,
        published.skill,
        hidden,
        today=date.today(),
        inactive_after_months=config.settings.inactive_after_months,
    )
    rank = {p: i + 1 for i, p in enumerate(ladder)}
    top_percent = {p: 100 * n / len(ladder) for p, n in rank.items()}
    with conn.cursor() as cur:
        cur.executemany(
            "insert into public.ratings_next values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            [
                (p, r.mu, r.sigma, scores[p], s.events, s.placements, s.grand_prizes, s.last_event_on,
                 top_percent.get(p), s.events < min_events, rank.get(p))
                for p, r in rep.ratings.items()
                for s in (rep.stats[p],)
            ],
        )  # fmt: skip
        cur.executemany(
            "insert into public.rating_history_next values (%s, %s, %s, %s, %s)",
            [(h.person, h.event, h.ends_on, h.score_before, h.score_after) for h in published.history],
        )
        cur.executemany(
            "insert into public.hackathon_strength_next values (%s, %s, %s, %s, %s, %s, %s, %s)",
            [(r.event, r.teams, r.field_mean, r.top_field, r.elite, r.win_odds, r.rating, r.judging)
             for r in event_rows],
        )  # fmt: skip
        cur.executemany(
            "insert into public.series_strength_next values (%s, %s, %s, %s)",
            [(series_ids[s.series], s.editions, s.rating, s.best_event) for s in series_rows],
        )
        board = crews(rep.entries)
        cur.executemany(
            "insert into public.crews_next (members, events_together, placements_together,"
            " overperformance, score) values (%s, %s, %s, %s, %s)",
            [(sorted(c.members), c.events, c.placements, c.overperformance, c.score) for c in board],
        )
        cur.executemany(
            "insert into public.school_ratings_next values (%s, %s, %s, %s, %s)",
            _school_rows(conn, rep, scores, ladder),
        )
    run_row = conn.execute("insert into public.pipeline_runs (job) values ('rate') returning id").fetchone()
    assert run_row is not None
    page_tags = changed_page_tags(conn)
    conn.execute("select public.publish_gold()")
    conn.execute(
        "update public.pipeline_runs set finished_at = now(), status = 'succeeded', people_rated = %s,"
        " config_snapshot = %s, summary = %s where id = %s",
        (
            len(rep.ratings),
            Jsonb(config.snapshot()),
            Jsonb(
                {
                    "events": len(rep.snapshots),
                    "noise": noise,
                    "fingerprint": fingerprint,
                    "score": PARAMETERS,
                }
            ),
            run_row[0],
        ),
    )
    conn.execute("select public.find_duplicates()")
    conn.commit()
    conn.execute("refresh materialized view concurrently public.search_index")
    conn.commit()
    return RateSummary(
        len(rep.snapshots),
        len(rep.ratings),
        len(ladder),
        len(series_rows),
        len(board),
        noise,
        None if page_tags is None else tuple(page_tags),
    )


def _school_rows(
    conn: Connection, rep: Any, scores: dict[Any, int], board: list[Any]
) -> list[tuple[Any, ...]]:
    """§8.4: per season, every school with a hacker on the live board who competed that season."""
    school_of = dict(
        conn.execute("select id, school_id from public.people where school_id is not null").fetchall()
    )
    eligible = set(board)
    active: dict[tuple[int, str], set[Any]] = defaultdict(set)
    for h in rep.history:
        if h.person in school_of and h.person in eligible:
            active[(school_of[h.person], season_of(h.ends_on))].add(h.person)
    return school_board_rows({key: [scores[p] for p in people] for key, people in active.items()})


def school_score(member_scores: list[int]) -> float:
    """Mean of the top SCHOOL_TOP_N scores plus SCHOOL_PRIOR_WEIGHT new hackers at DISPLAY_BASE.

    One 1,500 hacker scores (1500 + 5 * 1000) / 6, about 1083; five at 1,300 score 1150, so depth beats a
    lone star, and adding anyone above DISPLAY_BASE to a school with fewer than SCHOOL_TOP_N
    members only raises it."""
    top = sorted(member_scores, reverse=True)[:SCHOOL_TOP_N]
    return (sum(top) + SCHOOL_PRIOR_WEIGHT * DISPLAY_BASE) / (len(top) + SCHOOL_PRIOR_WEIGHT)


def school_board_rows(members: dict[tuple[int, str], list[int]]) -> list[tuple[int, str, float, int, int]]:
    """(school, season, score, members, rank) for every school with a rated member that season.

    Ranks are per season, best score first; ties go to more members, then the lower school id."""
    by_season: dict[str, list[tuple[int, float, int]]] = defaultdict(list)
    for (school, season), member_scores in members.items():
        if member_scores:
            by_season[season].append((school, school_score(member_scores), len(member_scores)))
    rows = []
    for season, entries in by_season.items():
        ordered = sorted(entries, key=lambda e: (-e[1], -e[2], e[0]))
        for rank, (school, score, n) in enumerate(ordered, start=1):
            rows.append((school, season, score, n, rank))
    return rows
