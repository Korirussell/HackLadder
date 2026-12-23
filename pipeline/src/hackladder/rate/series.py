"""Groups a recurring event's editions: "Cal Hacks 12.0" and "Cal Hacks 4.0" are one series."""

from __future__ import annotations

import re
from collections import Counter, defaultdict
from collections.abc import Hashable, Mapping
from dataclasses import dataclass
from datetime import date

from hackladder.rate.events import series_key

_YEAR = r"(?:19|20)\d{2}"
_ROMAN = r"(?=[ivx])(?:x{0,3})(?:ix|iv|v?i{0,3})"
_SEASON = r"(?:fall|spring|winter|summer|autumn)"
_THEME = re.compile(r"\s*(?::|\s[-\u2013\u2014|]\s).*$")
_LEADING_YEAR = re.compile(rf"^{_YEAR}\s+")
_BRACKETS = re.compile(r"\s*(?:\[[^\]]*\]|\([^)]*\))\s*")
_AFTER_YEAR = re.compile(rf"(?<=\w)\s+{_YEAR}\b.*$")
_SUFFIX = re.compile(r"\s+(?:#|(?:powered|presented|hosted|sponsored) by\b).*$", re.IGNORECASE)
_TRAILING = re.compile(
    rf"(?:\s+{_YEAR}(?:\s*[-\u2013/]\s*\d{{2,4}})?|\s*'\d{{2}}|\s+{_SEASON}|\s+{_ROMAN}|\s*v?\d+(?:\.\d+)?)$"
)
_GENERIC = frozenset(
    {"hack", "hacks", "hackday", "hackathon", "thehackathon", "annualhackathon", "codefest", "datathon"}
    | {"innovationhackathon", "globalhackweek", "localhackday"}
)


@dataclass(frozen=True, slots=True)
class Edition:
    url: str
    title: str
    ends_on: date | None = None


@dataclass(frozen=True, slots=True)
class Series:
    slug: str
    name: str


def _base_title(title: str) -> str:
    """The title without its year, season, number or theme, in its own capitalization."""
    base = title.replace("\u2019", "'").strip()
    for noise in (_BRACKETS, _THEME, _LEADING_YEAR, _SUFFIX, _AFTER_YEAR):
        base = noise.sub(" ", base).strip() or base
    while True:
        cut = _TRAILING.search(base.lower())
        if cut is None or cut.start() == 0:
            return base
        base = base[: cut.start()].rstrip(" -\u2013\u2014,.")


def _hyphenated(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower().replace("+", " plus ")).strip("-")


def _distinctive(key: str) -> bool:
    return len(key) >= 5 and key not in _GENERIC


def _identity(edition: Edition) -> tuple[str, str]:
    base = _base_title(edition.title)
    key = _hyphenated(base).replace("-", "")
    if _distinctive(key):
        return key, base
    return f"url:{series_key(edition.url, edition.title) or _hyphenated(base)}", base


def group_editions[K: Hashable](editions: Mapping[K, Edition]) -> dict[K, Series]:
    """Each event's series. A slug already in use by one of the editions is kept, so links last."""
    groups: dict[str, list[tuple[K, Edition, str]]] = defaultdict(list)
    for event, edition in editions.items():
        key, base = _identity(edition)
        groups[key].append((event, edition, base))

    # An edition whose title doesn't match ("HackGT 6 Into the Rabbit Hole") joins by its address.
    for key in sorted(groups, key=lambda k: (len(groups[k]), k)):
        homes = {series_key(edition.url, edition.title).replace("-", "") for _, edition, _ in groups[key]}
        home = homes.pop() if len(homes) == 1 else ""
        if home != key and _distinctive(home) and len(groups.get(home, ())) >= len(groups[key]):
            groups[home].extend((event, edition, "") for event, edition, _ in groups.pop(key))

    out: dict[K, Series] = {}
    for key, members in sorted(groups.items()):
        newest = max(members, key=lambda m: (m[2] != "", m[1].ends_on or date.min, m[1].url))
        if key.startswith("url:"):
            slug = key.removeprefix("url:")
        else:
            known = Counter(
                old
                for _, edition, _ in members
                if (old := series_key(edition.url, edition.title)).replace("-", "") == key
            )
            slug = min(known, key=lambda s: (-known[s], s)) if known else _hyphenated(newest[2])
        for event, _, _ in members:
            out[event] = Series(slug, newest[2])
    return out
