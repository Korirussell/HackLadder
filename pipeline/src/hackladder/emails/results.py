"""The "results are in" email: one per person per event, only to claimed hackers who opted in."""

from __future__ import annotations

import html
import os
import time
from dataclasses import dataclass
from urllib.parse import quote

import httpx

from hackladder.db import Connection

SITE = "https://www.hackladder.com"
RESEND = "https://api.resend.com/emails"
RECENT_DAYS = 60
WORTH_SHOWING_RANK_PERCENT = 25
SECONDS_BETWEEN_SENDS = 0.6


@dataclass(frozen=True, slots=True)
class ResultEmail:
    person_id: int
    hackathon_id: int
    to: str
    name: str
    slug: str
    token: str
    event: str
    event_slug: str
    score: int
    gain: int
    placed: bool
    events: int
    rank: int | None
    percentile: float | None


@dataclass(frozen=True, slots=True)
class Sender:
    api_key: str
    address: str


_DUE = """
select p.id, h.id, u.email, p.display_name, p.slug, s.token::text, h.title, h.slug,
       rh.score_after, rh.score_after - rh.score_before,
       exists (select 1 from public.accounts a
               join public.project_members m on m.account_id = a.id
               join public.projects pr on pr.id = m.project_id and pr.hackathon_id = h.id
               join public.prizes_won w on w.project_id = pr.id and w.tier <= 4
               where a.person_id = p.id),
       r.events, r.rank, r.percentile
from public.email_settings s
join public.people p on p.id = s.person_id and not p.hidden
join auth.users u on u.id = p.claimed_by
join public.ratings r on r.person_id = p.id
join public.rating_history rh on rh.person_id = p.id
join public.public_hackathons h on h.id = rh.hackathon_id
where s.results and u.email is not null
  and h.ends_on > current_date - %s
  and not exists (select 1 from public.result_emails e
                  where e.person_id = p.id and e.hackathon_id = h.id)
order by p.id, h.ends_on
"""


def due(conn: Connection) -> list[ResultEmail]:
    return [ResultEmail(*row) for row in conn.execute(_DUE, (RECENT_DAYS,)).fetchall()]


def sender_from_environment() -> Sender | None:
    key, address = os.environ.get("RESEND_API_KEY"), os.environ.get("EMAIL_FROM")
    return Sender(key, address) if key and address else None


def _lines(email: ResultEmail) -> list[str]:
    if not email.placed:
        entered = f"{email.events} rated hackathon{'' if email.events == 1 else 's'}"
        return [f"{email.event} is on your profile. You've now entered {entered}."]
    change = f", up {email.gain:,}" if email.gain > 0 else ""
    lines = [f"You placed at {email.event}. Your rating is {email.score:,}{change}."]
    if email.rank and email.percentile is not None and email.percentile <= WORTH_SHOWING_RANK_PERCENT:
        lines.append(f"You're #{email.rank:,} on the ladder.")
    return lines


def compose(email: ResultEmail) -> dict[str, object]:
    profile = f"{SITE}/h/{quote(email.slug)}"
    recap = f"{SITE}/e/{quote(email.event_slug)}/recap"
    leave = f"{SITE}/unsubscribe?t={email.token}"
    lines = _lines(email)
    text = "\n\n".join(
        [
            f"Hi {email.name},",
            *lines,
            f"See and share your profile: {profile}",
            f"How the event went: {recap}",
            f"You get one email per event because you turned this on. Unsubscribe: {leave}",
        ]
    )
    paragraphs = "".join(f"<p>{html.escape(line)}</p>" for line in lines)
    body = (
        '<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5;max-width:520px">'
        f"<p>Hi {html.escape(email.name)},</p>{paragraphs}"
        f'<p><a href="{profile}">See and share your profile</a><br>'
        f'<a href="{recap}">How the event went</a></p>'
        '<p style="font-size:13px;color:#6C6488">You get one email per event because you turned this on. '
        f'<a href="{leave}">Unsubscribe</a></p></div>'
    )
    return {
        "to": [email.to],
        "subject": f"{email.event} results are in",
        "text": text,
        "html": body,
        "headers": {
            "List-Unsubscribe": f"<{SITE}/api/unsubscribe?t={email.token}>",
            "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
        },
    }


def send(
    conn: Connection, emails: list[ResultEmail], sender: Sender, client: httpx.Client, *, pause: float
) -> int:
    sent = 0
    for email in emails:
        response = client.post(
            RESEND,
            json={"from": sender.address, **compose(email)},
            headers={
                "Authorization": f"Bearer {sender.api_key}",
                "Idempotency-Key": f"results-{email.person_id}-{email.hackathon_id}",
            },
        )
        response.raise_for_status()
        conn.execute(
            "insert into public.result_emails (person_id, hackathon_id, outcome) values (%s, %s, 'sent')"
            " on conflict do nothing",
            (email.person_id, email.hackathon_id),
        )
        conn.commit()
        sent += 1
        time.sleep(pause)
    return sent
