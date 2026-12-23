"""Print 20 pairs of hackers for the launch checklist's 10-person test, then an answer key.

Half the pairs are ones where the rating and the plain win count disagree, because those are the
only pairs that can tell the two apart. Needs DATABASE_URL; it only reads. The output has real
names in it, so don't commit it.
"""

import os
import random
import sys
from typing import NamedTuple

import psycopg
from psycopg.rows import class_row

PAIRS = 20
TOP = 200
MIN_RANK_GAP = 15


class Hacker(NamedTuple):
    username: str
    name: str
    rank: int
    events: int
    placements: int


QUERY = """
select (select min(source_id) from public.accounts where person_id = p.id) as username,
       p.display_name as name, r.rank, r.events, r.placements
from public.ratings r join public.people p on p.id = r.person_id
where r.rank <= %s and not p.hidden order by r.rank
"""


def disagree(a: Hacker, b: Hacker) -> bool:
    return (a.rank - b.rank) * (b.placements - a.placements) < 0


def pick(hackers: list[Hacker], rng: random.Random) -> list[tuple[Hacker, Hacker]]:
    pool = rng.sample(hackers, len(hackers))
    pairs: list[tuple[Hacker, Hacker]] = []
    for wants_disagreement in (True, False):
        for _ in range(PAIRS // 2):
            pair = next(
                (a, b)
                for i, a in enumerate(pool)
                for b in pool[i + 1 :]
                if abs(a.rank - b.rank) >= MIN_RANK_GAP
                and a.placements != b.placements
                and disagree(a, b) is wants_disagreement
            )
            pairs.append(pair)
            pool = [h for h in pool if h not in pair]
    return rng.sample(pairs, len(pairs))


def main() -> None:
    seed = int(sys.argv[1]) if len(sys.argv) > 1 else 1
    with (
        psycopg.connect(os.environ["DATABASE_URL"]) as conn,
        conn.cursor(row_factory=class_row(Hacker)) as cur,
    ):
        hackers = cur.execute(QUERY, (TOP,)).fetchall()
    pairs = pick(hackers, random.Random(seed))
    print("Who is the stronger hackathon hacker? Answer A or B, or skip if you can't tell.\n")
    for n, (a, b) in enumerate(pairs, 1):
        print(f"{n:>2}. A: {a.name} (devpost.com/{a.username})   B: {b.name} (devpost.com/{b.username})")
    print("\nAnswer key (keep it to yourself)\n pair  rating  wins")
    for n, (a, b) in enumerate(pairs, 1):
        by_rating = "A" if a.rank < b.rank else "B"
        by_wins = "A" if a.placements > b.placements else "B"
        print(f"{n:>5}  {by_rating:>6}  {by_wins:>4}")


if __name__ == "__main__":
    main()
