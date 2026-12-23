from __future__ import annotations

import pytest

from hackladder.errors import start_error_reports


def test_error_reports_stay_off_without_a_dsn(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("SENTRY_DSN", raising=False)
    assert start_error_reports() is False
