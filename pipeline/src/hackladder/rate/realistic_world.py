"""A sparse synthetic world shaped like the live snapshot of December 2026.

Matched to the snapshot: events per person, team sizes, field sizes, and how many teams place at a
field of a given size. Not observable there, so assumed: how strongly skill goes with coming back,
how much stronger people prefer big events, and how noisy judging is. All people are invented.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

import numpy as np

from hackladder.rate.model import NON_PLACING, Event, Team

EVENTS_PER_PERSON = {1: 0.7777, 2: 0.1475, 3: 0.0446, 4: 0.0162, 5: 0.0070, 6: 0.0032, 7: 0.0017}
LONG_TAIL = (8, 30)
TEAM_SIZES = {1: 0.165, 2: 0.189, 3: 0.244, 4: 0.371, 5: 0.031}
MEDIAN_TEAMS, TEAMS_SPREAD, TEAMS_RANGE = 51.0, 0.76, (9, 500)
PLACING_AT_ONE_TEAM, PLACING_FALLOFF, PLACING_SPREAD = 2.2, 0.54, 0.25
LOWER_TIERS = {2: 0.32, 3: 0.42, 4: 0.26}

SKILL_BRINGS_PEOPLE_BACK = 0.3
STRONG_PEOPLE_PREFER_BIG_EVENTS = 0.35
JUDGING_NOISE = 0.7
SPONSOR_NOISE = 0.7
TEAMMATE_ADVANTAGE = 0.15


@dataclass(frozen=True)
class SparseWorld:
    events: list[Event]
    skill: dict[str, float]


def _shares(table: dict[int, float]) -> tuple[list[int], np.ndarray]:
    weights = np.array(list(table.values()))
    return list(table), weights / weights.sum()


def _event_counts(rng: np.random.Generator, skill: np.ndarray) -> np.ndarray:
    values, shares = _shares({**EVENTS_PER_PERSON, 0: 1 - sum(EVENTS_PER_PERSON.values())})
    counts = rng.choice(values, size=len(skill), p=shares)
    tail = counts == 0
    counts[tail] = np.clip(LONG_TAIL[0] * (1 - rng.random(tail.sum())) ** -0.5, *LONG_TAIL).astype(int)
    keenness = SKILL_BRINGS_PEOPLE_BACK * skill + np.sqrt(1 - SKILL_BRINGS_PEOPLE_BACK**2) * rng.normal(
        size=len(skill)
    )
    by_keenness = np.empty(len(skill), dtype=int)
    by_keenness[np.argsort(keenness)] = np.sort(counts)
    return by_keenness


def _placing_teams(rng: np.random.Generator, teams: int) -> int:
    share = PLACING_AT_ONE_TEAM * teams**-PLACING_FALLOFF * float(np.exp(rng.normal(0, PLACING_SPREAD)))
    return int(np.clip(round(teams * share), 1, teams))


def _finishes(rng: np.random.Generator, quality: np.ndarray) -> np.ndarray:
    judged = quality + rng.normal(0, JUDGING_NOISE, len(quality))
    ranks = np.full(len(quality), NON_PLACING)
    ranks[int(np.argmax(judged))] = 1
    tiers, shares = _shares(LOWER_TIERS)
    handed_out = np.sort(rng.choice(tiers, size=_placing_teams(rng, len(quality)) - 1, p=shares))
    for tier in handed_out:
        noise = rng.normal(0, SPONSOR_NOISE, len(quality)) if tier > 2 else 0
        appeal = np.where(ranks == NON_PLACING, judged + noise, -np.inf)
        ranks[int(np.argmax(appeal))] = tier
    return ranks


def simulate_sparse(seed: int, n_events: int = 300) -> SparseWorld:
    rng = np.random.default_rng(seed)
    teams = np.clip(MEDIAN_TEAMS * np.exp(rng.normal(0, TEAMS_SPREAD, n_events)), *TEAMS_RANGE)
    sizes, size_shares = _shares(TEAM_SIZES)
    seats = teams * float(np.dot(sizes, size_shares))
    mean_events = sum(k * v for k, v in EVENTS_PER_PERSON.items()) + 0.0021 * 14
    n_people = int(seats.sum() / mean_events)
    skill = rng.normal(size=n_people)
    counts = _event_counts(rng, skill)

    bigness = np.log(teams / MEDIAN_TEAMS)
    entrants: list[list[int]] = [[] for _ in range(n_events)]
    for person in range(n_people):
        pull = seats * np.exp(STRONG_PEOPLE_PREFER_BIG_EVENTS * skill[person] * bigness)
        for e in rng.choice(n_events, size=min(counts[person], n_events), replace=False, p=pull / pull.sum()):
            entrants[e].append(person)

    events = []
    day = date(2023, 1, 1)
    for e, people in enumerate(entrants):
        day += timedelta(days=int(rng.integers(1, 6)))
        order = rng.permutation(people)
        lineups: list[np.ndarray] = []
        while len(order):
            k = int(rng.choice(sizes, p=size_shares))
            lineups.append(order[:k])
            order = order[k:]
        if len(lineups) < 2:
            continue
        quality = np.array([skill[m].mean() + TEAMMATE_ADVANTAGE * len(m) for m in lineups])
        ranks = _finishes(rng, quality)
        events.append(
            Event(
                e,
                day,
                tuple(
                    Team(f"s{e}-{i}", int(rank), tuple(f"s{p}" for p in lineup))
                    for i, (rank, lineup) in enumerate(zip(ranks, lineups, strict=True))
                ),
            )
        )
    return SparseWorld(events, {f"s{p}": float(skill[p]) for p in range(n_people)})
