"""The published score must beat the score it replaced and the simplest baseline (§8.5).

Two simulated worlds: the original dense one, and a sparse one shaped like the live data. Numbers
are averages over seeds; the full comparison is in CLAUDE.md §15, 2026-12-23.
"""

from __future__ import annotations

from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from functools import cache

import numpy as np
import pytest

from hackladder.rate.events import spearman
from hackladder.rate.model import NON_PLACING, Event, Replay, Team, replay
from hackladder.rate.published import Published, publish, published_score
from hackladder.rate.realistic_world import simulate_sparse
from hackladder.rate.simulation import simulate

SEEDS = range(21, 26)
TOP = 50
ESTABLISHED = 3
STRONG_SHARE = 0.05


@dataclass(frozen=True)
class Contest:
    truth: np.ndarray
    events: np.ndarray
    published: np.ndarray
    replaced: np.ndarray
    placement_rate: np.ndarray

    def agreement(self, score: np.ndarray) -> float:
        established = self.events >= ESTABLISHED
        rho = spearman(score[established].tolist(), self.truth[established].tolist())
        assert rho is not None
        return rho

    def top_precision(self, score: np.ndarray) -> float:
        strong = np.quantile(self.truth, 1 - STRONG_SHARE)
        return float((self.truth[np.argsort(-score)[:TOP]] >= strong).mean())

    def newcomers_on_top(self, score: np.ndarray) -> float:
        return float((self.events[np.argsort(-score)[:TOP]] < ESTABLISHED).mean())


def _publish(events: list[Event]) -> tuple[Replay, Published]:
    rep = replay(events)
    return rep, publish(rep.snapshots, {e.id: e.ends_on for e in events})


def _contest(events: list[Event], skill: dict[str, float]) -> Contest:
    rep, published = _publish(events)
    people = list(rep.stats)
    stats = [rep.stats[p] for p in people]
    return Contest(
        truth=np.array([skill[str(p)] for p in people]),
        events=np.array([s.events for s in stats]),
        published=np.array([published.skill[p] for p in people]),
        replaced=np.array([rep.ratings[p].mu - 3 * rep.ratings[p].sigma for p in people]),
        placement_rate=np.array([(s.placements + 1) / (s.events + 4) for s in stats]),
    )


@cache
def dense() -> list[Contest]:
    return [_contest(w.events, w.skill) for w in map(simulate, SEEDS)]


@cache
def sparse() -> list[Contest]:
    return [_contest(w.events, w.skill) for w in map(simulate_sparse, SEEDS)]


def _mean(contests: list[Contest], measure: Callable[[Contest], float]) -> float:
    return float(np.mean([measure(c) for c in contests]))


WORLDS = pytest.mark.parametrize("world", [dense, sparse])


@WORLDS
def test_beats_the_score_it_replaced(world: Callable[[], list[Contest]]) -> None:
    published = _mean(world(), lambda c: c.agreement(c.published))
    assert published >= _mean(world(), lambda c: c.agreement(c.replaced)) + 0.03


@WORLDS
def test_never_loses_to_the_placement_rate(world: Callable[[], list[Contest]]) -> None:
    published = _mean(world(), lambda c: c.agreement(c.published))
    assert published >= _mean(world(), lambda c: c.agreement(c.placement_rate)) - 0.01


def test_puts_more_strong_hackers_in_the_top_50() -> None:
    published = _mean(sparse(), lambda c: c.top_precision(c.published))
    assert published > _mean(sparse(), lambda c: c.top_precision(c.replaced))


def test_newcomers_take_no_more_of_the_top_than_they_deserve() -> None:
    published = _mean(sparse(), lambda c: c.newcomers_on_top(c.published))
    assert published <= _mean(sparse(), lambda c: c.newcomers_on_top(c.truth))


def test_the_sparse_world_looks_like_the_live_data() -> None:
    assert 0.90 <= _mean(sparse(), lambda c: float((c.events < ESTABLISHED).mean())) <= 0.95


def _event(event_id: str, teams: int, placing: int, name: str, rank: int) -> Event:
    others = [1, *[2] * ((placing - 1) // 3), *[3] * placing][:placing] + [NON_PLACING] * teams
    if rank in others:
        others.remove(rank)
    lineup = [Team(f"{event_id}-0", rank, tuple(f"{name}{i}" for i in range(3)))]
    lineup += [
        Team(f"{event_id}-{t}", others[t], tuple(f"{event_id}-{t}-{i}" for i in range(3)))
        for t in range(1, teams)
    ]
    return Event(event_id, date(2025, 1, 1), tuple(lineup))


def test_small_events_cannot_be_farmed() -> None:
    farmed = [_event(f"small{i}", 11, 6, "farmer", 1) for i in range(10)]
    earned = [_event(f"big{i}", 150, 21, "strong", r) for i, r in enumerate([1, 2, 5, 1, 2, 3, 5, 2, 3, 1])]
    _, published = _publish(farmed + earned)
    assert published.skill["strong0"] > published.skill["farmer0"]


def test_history_ends_at_the_published_score_and_never_shows_less_than_1000() -> None:
    _, published = _publish(simulate_sparse(1, n_events=40).events)
    last = {h.person: h.score_after for h in published.history}
    assert last == {p: published.score(p) for p in published.skill}
    assert min(h.score_after for h in published.history) == published_score(-1) == 1000


def test_an_event_where_everyone_ties_changes_nothing() -> None:
    teams = tuple(Team(f"t{i}", NON_PLACING, (f"p{i}",)) for i in range(5))
    _, published = _publish([Event("e", date(2025, 1, 1), teams)])
    assert set(published.skill.values()) == {0.0}


def test_a_win_beats_a_placement_beats_showing_up() -> None:
    teams = tuple(Team(f"t{r}-{i}", r, (f"p{r}-{i}",)) for r in (1, 2, 4, 5) for i in range(r * 5))
    _, published = _publish([Event("e", date(2025, 1, 1), teams)])
    first, track, tech, entered = (published.skill[f"p{r}-0"] for r in (1, 2, 4, 5))
    assert first > track > tech > 0 > entered


def test_extra_prizes_raise_a_win() -> None:
    teams = [Team("one", 2, ("one",)), Team("three", 2, ("three",), bonus=0.5)]
    teams += [Team(f"t{i}", NON_PLACING, (f"p{i}",)) for i in range(48)]
    _, published = _publish([Event("e", date(2025, 1, 1), tuple(teams))])
    assert published.skill["three"] > published.skill["one"] > 0
