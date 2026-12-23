"""The published score: what each result says about a hacker, given who else entered.

A layer over the replay's snapshots that never feeds back into it. Each person has a skill estimate
and an uncertainty, starting at 0 and 1. Every event sets the bar for each prize level from its own
field, so that the expected number of teams above the bar equals the number that got there. A
result then moves the team's members by how surprising it was, and shrinks their uncertainty.
Credit falls with the square root of team size, and fields under 50 teams count for less.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from datetime import date

import numpy as np
from scipy.stats import norm

from hackladder.rate.model import (
    HistoryRow,
    PersonId,
    Snapshot,
    Team,
    field_scale,
)

PRIZE_LEVELS = (1, 2, 4)
RESULT_SHARPNESS = 0.7
SCORE_BASE = 1000
SCORE_PER_SKILL = 250
SEARCH_WIDTH, SEARCH_STEPS = 20.0, 45
LEAST_LIKELY = 1e-12

PARAMETERS = {
    "prize_levels": PRIZE_LEVELS,
    "result_sharpness": RESULT_SHARPNESS,
    "score_base": SCORE_BASE,
    "score_per_skill": SCORE_PER_SKILL,
}


@dataclass
class Published:
    skill: dict[PersonId, float] = field(default_factory=dict)
    uncertainty: dict[PersonId, float] = field(default_factory=dict)
    history: list[HistoryRow] = field(default_factory=list)

    def score(self, person: PersonId) -> int:
        return published_score(self.skill[person])


def published_score(skill: float) -> int:
    return round(SCORE_BASE + SCORE_PER_SKILL * max(0.0, skill))


def _bar(strength: np.ndarray, cleared: int) -> float:
    low, high = -SEARCH_WIDTH, SEARCH_WIDTH
    for _ in range(SEARCH_STEPS):
        middle = (low + high) / 2
        if norm.cdf(strength - middle).sum() > cleared:
            low = middle
        else:
            high = middle
    return (low + high) / 2


def _separating_levels(ranks: np.ndarray) -> list[int]:
    levels: list[int] = []
    cleared_before = 0
    for level in PRIZE_LEVELS:
        cleared = int((ranks <= level).sum())
        if cleared_before < cleared < len(ranks):
            levels.append(level)
            cleared_before = cleared
    return levels


def _surprise(
    strength: np.ndarray, ranks: np.ndarray, levels: Sequence[int]
) -> tuple[np.ndarray, np.ndarray]:
    """First and (negated) second derivative of each result's log likelihood in team strength."""
    n = len(ranks)
    bars = [_bar(strength, int((ranks <= level).sum())) for level in levels]
    above = np.array([np.full(n, -np.inf)] + [strength - bar for bar in bars] + [np.full(n, np.inf)])
    chance, density = norm.cdf(above), norm.pdf(above)
    slope = np.where(np.isfinite(above), above, 0) * density
    reached, teams = np.searchsorted(levels, ranks), np.arange(n)
    likelihood = np.maximum(chance[reached + 1, teams] - chance[reached, teams], LEAST_LIKELY)
    push = (density[reached + 1, teams] - density[reached, teams]) / likelihood
    certainty = push**2 + (slope[reached + 1, teams] - slope[reached, teams]) / likelihood
    return push, np.maximum(certainty, 0)


def _apply(out: Published, teams: Sequence[Team]) -> None:
    ranks = np.array([t.rank for t in teams])
    levels = _separating_levels(ranks)
    if not levels:
        return
    seats = np.array([len(t.members) + t.anonymous for t in teams], dtype=float)
    skill = np.array([sum(out.skill[m] for m in t.members) for t in teams]) / seats
    variance = np.array([sum(out.uncertainty[m] for m in t.members) + t.anonymous for t in teams]) / seats**2
    sharpness = RESULT_SHARPNESS / np.sqrt(1 + RESULT_SHARPNESS**2 * variance)
    push, certainty = _surprise(sharpness * skill, ranks, levels)
    field_weight = min(1.0, field_scale(len(teams)))
    credit = sharpness / np.sqrt(seats)
    push, certainty = push * credit * field_weight, certainty * credit**2 * field_weight
    for i, team in enumerate(teams):
        extra_prizes = 1 + team.bonus * field_weight if push[i] > 0 else 1.0
        for m in team.members:
            before = out.uncertainty[m]
            out.skill[m] += float(before * push[i] * extra_prizes)
            out.uncertainty[m] = float(1 / (1 / before + certainty[i]))


def publish(snapshots: Sequence[Snapshot], ends_on: Mapping[object, date]) -> Published:
    out = Published()
    for snap in snapshots:
        people = [m for t in snap.teams for m in t.members]
        for m in people:
            out.skill.setdefault(m, 0.0)
            out.uncertainty.setdefault(m, 1.0)
        before = {m: out.score(m) for m in people}
        _apply(out, snap.teams)
        out.history += [
            HistoryRow(m, snap.event, ends_on[snap.event], before[m], out.score(m)) for m in people
        ]
    return out
