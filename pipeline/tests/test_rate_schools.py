"""School boards (§8.4): top-10 mean shrunk toward a new hacker, from one rated member."""

from __future__ import annotations

import pytest

from hackladder.rate.model import DISPLAY_BASE
from hackladder.rate.run import SCHOOL_PRIOR_WEIGHT, SCHOOL_TOP_N, school_board_rows, school_score


def test_one_member_is_shrunk_toward_a_new_hacker() -> None:
    assert school_score([1500]) == pytest.approx((1500 + 5 * DISPLAY_BASE) / 6)


def test_depth_beats_a_lone_star() -> None:
    assert school_score([1300] * 5) > school_score([1500])


def test_only_the_top_ten_count() -> None:
    top = [1400] * SCHOOL_TOP_N
    assert school_score(top + [900] * 20) == school_score(top)
    assert school_score(top) == pytest.approx(
        (1400 * SCHOOL_TOP_N + SCHOOL_PRIOR_WEIGHT * DISPLAY_BASE) / (SCHOOL_TOP_N + SCHOOL_PRIOR_WEIGHT)
    )


def test_a_member_above_a_new_hacker_raises_a_small_school() -> None:
    assert school_score([1200, 1050]) > school_score([1200])


def test_a_member_below_a_new_hacker_lowers_it() -> None:
    # Honest: a weak score pulls a small school down, as it would any average.
    assert school_score([1200, 950]) < school_score([1200])


def test_rows_rank_each_season_separately() -> None:
    rows = school_board_rows(
        {
            (1, "2025-26"): [1500],
            (2, "2025-26"): [1300, 1300, 1300, 1300, 1300],
            (1, "2026-27"): [1100],
            (3, "2026-27"): [],
        }
    )
    by_key = {(school, season): (n, rank) for school, season, _, n, rank in rows}
    assert by_key == {
        (2, "2025-26"): (5, 1),
        (1, "2025-26"): (1, 2),
        (1, "2026-27"): (1, 1),
    }


def test_ties_go_to_more_members_then_lower_id() -> None:
    rows = school_board_rows({(7, "s"): [1000], (5, "s"): [1000], (9, "s"): [1000, 1000]})
    assert [school for school, *_ in sorted(rows, key=lambda r: r[4])] == [9, 5, 7]
