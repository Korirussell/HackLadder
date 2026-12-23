"""Error reports to Sentry, on only when SENTRY_DSN is set."""

from __future__ import annotations

import os

import sentry_sdk


def start_error_reports() -> bool:
    dsn = os.environ.get("SENTRY_DSN")
    if not dsn:
        return False
    sentry_sdk.init(
        dsn=dsn,
        traces_sample_rate=0,
        data_collection={
            "user_info": False,
            "http_bodies": [],
            "database_query_data": False,
            "stack_frame_variables": False,
        },
    )
    return True
