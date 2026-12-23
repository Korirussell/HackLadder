"""Whether the scheduled crawl is really working, not just running."""

from __future__ import annotations

from datetime import date, timedelta

from hackladder.db import Connection

WEEKLY_JOBS = ("crawl list --incremental", "mlh crawl", "mlh match")
STALE_AFTER = timedelta(days=8)
SEASON_MONTHS = frozenset({9, 10, 11, 2, 3, 4})


def crawl_problems(conn: Connection, today: date) -> list[str]:
    since = today - STALE_AFTER
    succeeded = {
        row[0]
        for row in conn.execute(
            "select distinct job from public.pipeline_runs"
            " where job = any(%s) and status = 'succeeded' and started_at >= %s",
            (list(WEEKLY_JOBS), since),
        )
    }
    found = [f"`{job}` hasn't succeeded since {since}" for job in WEEKLY_JOBS if job not in succeeded]
    if today.month in SEASON_MONTHS:
        row = conn.execute(
            "select count(*) from public.crawl_checkpoints where job like 'event:%%' and updated_at >= %s",
            (since,),
        ).fetchone()
        if row is None or row[0] == 0:
            found.append(f"no event has been loaded since {since}, in the middle of the season")
    return found
