from __future__ import annotations

from datetime import date

import pytest

from hackladder.rate.series import Edition, group_editions

# Real event names and Devpost subdomains, as they appear on public pages.
SAME = {
    "cal-hacks": [
        ("cal-hacks-13-0", "Cal Hacks 13.0"),
        ("cal-hacks-12-0", "Cal Hacks 12.0"),
        ("cal-hacks-10", "Cal Hacks 10.0"),
        ("calhacks90", "Cal Hacks 9.0"),
        ("cal-hacks-6", "Cal Hacks 6.0"),
        ("calhacks4", "Cal Hacks 4.0"),
        ("cal-hacks2", "Cal Hacks 2.0"),
    ],
    "hackutd": [
        ("hackutd-zeroday", "HackUTD 2026: ZeroDay"),
        ("hackutd-2025", "HackUTD 2025: Lost in the Pages"),
        ("hackutd-ripple", "HackUTD 2024: Ripple Effect"),
        ("hackutd-x", "HackUTD X"),
        ("hackutd2019", "HackUTD 2019"),
        ("hackutd17", "HackUTD 17"),
    ],
    "knight-hacks": [("knight-hacks-ix", "Knight Hacks IX"), ("knighthacksviii", "Knight Hacks VIII")],
    "pennapps": [
        ("pennapps-xx", "PennApps XX"),
        ("pennapps-xviii", "PennApps XVIII"),
        ("pennapps-xvi", "PennApps XVI"),
    ],
    "mhacks": [("mhacks8", "MHacks 8"), ("mhacksx", "MHacks X")],
    "tamuhack": [
        ("thx", "TAMUhack X"),
        ("tamuhack-2025", "TAMUhack 2025"),
        ("tamuhack2019", "TAMUhack 2019"),
    ],
    "hackgt": [
        ("hackgt13", "HackGT 13: Seaside Market"),
        ("hackgt-12", "HackGT 12: Midnight at the Museum"),
        ("hackgt2016", "HackGT 2016"),
        ("hackgt-6", "HackGT 6 Into the Rabbit Hole"),
    ],
    "hackthenorth": [
        ("hackthenorth2026", "Hack the North 2026"),
        ("hackthenorth2016", "Hack the North 2016"),
    ],
    "hackprinceton": [
        ("hackprinceton-fall-26", "HackPrinceton Fall '26"),
        ("hackprinceton-fall17", "HackPrinceton Fall 2017"),
    ],
    "swamphacks": [("swamphacks-iv", "SwampHacks IV"), ("swamphacks-xi", "SwampHacks XI")],
    "hacktx": [("hacktx2025", "HackTX 2025"), ("hacktx19", "HackTX 2019")],
    "hoya-hacks": [
        ("hoya-hacks-2026", "Hoya Hacks 2026 Powered By Cisco"),
        ("hoya-hacks", "Hoya Hacks"),
        ("hoya-hacks-2025", "Hoya Hacks 2025 Presented by Microsoft"),
    ],
    "hackncstate": [
        ("hackncstate2026", "[Invite Only] Hack_NCState 2026"),
        ("hackncstate-2025", "Hack_NCState 2025"),
    ],
    "vandyhacks": [("vandyhacks-xii", "Vandyhacks XII"), ("vandyhacks-xi", "VandyHacks XI")],
}
APART = [
    ("la-hacks-2026", "LA Hacks 2026"),
    ("hackpsu-fall-2024", "HackPSU Fall 2024"),
    ("hack-canada-2026", "Hack Canada 2026"),
    ("hack-western-13", "Hack Western 13"),
    ("shehacks-10", "SheHacks+ 10"),
    ("shehacks-boston", "SheHacks Boston"),
    ("spurhacks", "SpurHacks"),
    ("nexhacks", "NexHacks"),
    ("hackuta7", "HackUTA 7: Enter the Hacker-Verse"),
    ("uofthacks-13", "UofTHacks 13"),
    ("uottahack8", "uOttaHack 8"),
    ("a-hackathon-2025", "Hackathon 2025"),
    ("b-hackathon-2025", "Hackathon 2025"),
]


def _editions(rows: list[tuple[str, str]]) -> dict[object, Edition]:
    return {
        slug: Edition(f"https://{slug}.devpost.com/", title, date(2026 - i, 1, 1))
        for i, (slug, title) in enumerate(rows)
    }


@pytest.fixture(scope="module")
def grouped() -> dict[object, str]:
    rows = [row for group in SAME.values() for row in group] + APART
    editions = {
        slug: Edition(f"https://{slug}.devpost.com/", title, date(2026, 1, 1)) for slug, title in rows
    }
    return {event: series.slug for event, series in group_editions(editions).items()}


@pytest.mark.parametrize("slug", SAME)
def test_editions_of_one_event_share_a_series(slug: str, grouped: dict[object, str]) -> None:
    assert {grouped[event] for event, _ in SAME[slug]} == {slug}


def test_different_events_stay_apart(grouped: dict[object, str]) -> None:
    apart = [grouped[event] for event, _ in APART]
    assert len(set(apart)) == len(APART)
    assert not set(apart) & set(SAME)


def test_the_name_drops_the_number_and_theme() -> None:
    names = {series.name for series in group_editions(_editions(SAME["hackutd"])).values()}
    assert names == {"HackUTD"}
    assert {s.name for s in group_editions(_editions(SAME["cal-hacks"])).values()} == {"Cal Hacks"}


def test_a_new_edition_does_not_move_the_series() -> None:
    before = group_editions(_editions(SAME["knight-hacks"]))
    after = group_editions(_editions([("knight-hacks-x", "Knight Hacks X"), *SAME["knight-hacks"]]))
    assert {s.slug for s in before.values()} == {s.slug for s in after.values()} == {"knight-hacks"}
