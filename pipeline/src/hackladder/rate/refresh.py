"""Which cached pages a publish changes (§15 2026-11-18).

Nearly all of the site's ~200k profile, event and school pages are fetched only by crawlers, and
Vercel bills a write for every page regenerated after it's invalidated. So a publish refreshes
only the pages whose own numbers moved, compared before `publish_gold()` swaps the new rows in.
What drifts in between (another hacker's rank shifting yours by one, "of N", tier bands) is put
right by the weekly full refresh (crawl-weekly.yml).
"""

from __future__ import annotations

from hackladder.db import Connection

# More pages than this and a full refresh is simpler (and the web endpoint's limit, MAX_TAGS).
MAX_PAGE_TAGS = 1500

# People whose own rating numbers changed, appeared, or went on or off the board.
_PEOPLE = """
create temp table refresh_people on commit drop as
select coalesce(n.person_id, o.person_id) as person_id
from public.ratings_next n
full join public.ratings o on o.person_id = n.person_id
where n.person_id is null or o.person_id is null
   or (n.score, n.events, n.placements, n.grand_prizes, n.last_event_on, n.provisional, n.rank is null)
      is distinct from
      (o.score, o.events, o.placements, o.grand_prizes, o.last_event_on, o.provisional, o.rank is null)
"""

_TAGS = """
select 'hacker:' || p.slug from refresh_people c join public.people p on p.id = c.person_id
union
-- events whose shown strength moved, or where a changed hacker entered (winners show ratings)
select 'event:' || h.slug
from public.hackathon_strength_next n
full join public.hackathon_strength o on o.hackathon_id = n.hackathon_id
join public.hackathons h on h.id = coalesce(n.hackathon_id, o.hackathon_id)
where (n.field_size, n.elite_count, round(n.field_mean::numeric, 2), round(n.top_field::numeric, 2),
       round(n.win_odds::numeric), round(n.event_rating::numeric, 2), round(n.judging_corr::numeric, 2))
      is distinct from
      (o.field_size, o.elite_count, round(o.field_mean::numeric, 2), round(o.top_field::numeric, 2),
       round(o.win_odds::numeric), round(o.event_rating::numeric, 2), round(o.judging_corr::numeric, 2))
union
select 'event:' || h.slug
from refresh_people c
join public.accounts a on a.person_id = c.person_id
join public.project_members m on m.account_id = a.id
join public.projects pr on pr.id = m.project_id
join public.hackathons h on h.id = pr.hackathon_id
union
-- schools whose rating moved, or with a changed member (school pages list top hackers)
select 'school:' || s.slug
from public.school_ratings_next n
full join public.school_ratings o on o.school_id = n.school_id and o.season = n.season
join public.schools s on s.id = coalesce(n.school_id, o.school_id)
where (round(n.top10_avg::numeric), n.members_rated)
      is distinct from (round(o.top10_avg::numeric), o.members_rated)
union
select 'school:' || s.slug
from refresh_people c join public.people p on p.id = c.person_id join public.schools s on s.id = p.school_id
"""


def changed_page_tags(conn: Connection, limit: int = MAX_PAGE_TAGS) -> list[str] | None:
    """Cache tags of the pages the `*_next` tables change, or None when there are more than
    `limit` (refresh everything). Run before `publish_gold()`, in the same transaction."""
    conn.execute("drop table if exists refresh_people")
    conn.execute(_PEOPLE)
    tags = [r[0] for r in conn.execute(_TAGS + " limit %s", (limit + 1,)).fetchall()]
    return None if len(tags) > limit else sorted(tags)
