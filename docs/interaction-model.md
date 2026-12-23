# HackLadder interaction model

What a visitor can use on hackladder.com, for anyone reviewing it. Sections 1 to 6 describe only what is live: `main` at commit `a3beab3` (December 9, 2026), with site numbers read on December 23, 2026. Section 7 lists what is built but not merged. Don't count it toward a score of the live product.

When a pull request is merged, move its row from section 7 into the sections above.

## 1. Purpose

HackLadder ranks hackathon hackers, schools, crews and events from public Devpost results. The moment it's built for: someone types their name, finds out they're already ranked, and wants to show people.

| | Live number |
|---|---|
| Hacker profiles | 173,972 |
| Hackers on the active ladder | 53,705 |
| Rated hackathons | 1,203 of 14,050 indexed |
| Profiles with fewer than 3 rated events | 160,711 |
| Schools on the school board | 0 |
| Upcoming events listed | 48 |

Claims, shares and return visits aren't measured. Sign-in was broken from October 20 to December 9, so low claim numbers say little about demand.

## 2. States a profile can be in

| State | How it gets there | What changes |
|---|---|---|
| Not present | Its events were never loaded | "Not here? Add yourself" starts a request |
| Unclaimed | The pipeline created it | Public page with initials and a claim button |
| Claimed | The owner put a code in their Devpost bio | Photo, links, bio, school, theme and layout can be edited |
| Small sample | Fewer than 3 rated events | Ranked, with a "based on N events" chip |
| Inactive | No rated event in 18 months | Leaves the ladder, keeps its page and rating |
| Hidden | The owner hid it or used "Remove me" | The page is gone; teammates' pages say "Hidden hacker" |

## 3. What people can do

| Page | What it does |
|---|---|
| `/` | Search first, then the top 5, the school board and the 3 hardest events |
| Search, ⌘K, `/search` | Up to 8 results as you type, forgiving typos and accents |
| `/hackers` | The ladder, 50 to a page. One filter: school |
| `/h/[slug]` | Rank, tier, rating history, prizes, events, teammates and best crew |
| `/events`, `/e/[slug]`, `/series/[slug]` | How hard each event is to win, who won, and past editions |
| `/schools`, `/s/[slug]` | School boards by season. The board is empty: a school needs 5 claimed, rated hackers |
| `/crews` | Groups who keep teaming up |
| `/upcoming` | Coming MLH events, linked from the footer and the events page. No filters |
| `/how-ratings-work` | The method in plain language, with the math below |
| `/add` | Asks for a missing profile, with a live status page. No account needed |
| `/remove` | Hides a profile, after a code in the Devpost bio. No account needed |
| `/sign-in`, `/claim`, `/me` | Email sign-in, claiming, and editing a claimed profile |
| `/corrections/new` | Reports a mistake. An admin reviews it, and fixes are applied by hand |
| `/admin` | Owner only: events, prize rules, tiers, MLH matches, corrections, change log |

**Claiming** takes an email sign-in, a code pasted into a Devpost bio, and a check. The code works for 48 hours.

**Sharing** opens the rank card as an image in a new tab. There's no copy-link button or share sheet, and an owner's photo shows as a blank box.

**Coming back** has no prompt. No emails exist.

## 4. How the rating works

Every run replays all rated events in date order with OpenSkill's Plackett-Luce model, which rates whole teams against the whole field. Prizes become finishing places, bigger fields count for more, and the number shown is `1000 + 200 × (μ − 3σ)`. In-person MLH events count by default.

Event difficulty is shown as "1 in N", the chance that a team of 90th-percentile hackers takes first. The board's order is a blend: 70% the number of elite entrants, 30% those odds.

**Known weakness:** σ hardly shrinks with experience, so one big win can reach the top of the ladder. The live #1 has 2 rated events. In the project's own simulation, the rating is no better at finding true skill than a plain win rate.

## 5. How it runs

- **Collecting:** Python on GitHub Actions reads public Devpost and MLH pages, one request at a time, at least 1.5 seconds apart. Neither company has given permission.
- **Storing:** Supabase Postgres. Public pages read through functions that leave out hidden people and high-school events.
- **Serving:** Next.js on Vercel. Pages are cached and refreshed when their numbers change.
- **Schedule (UTC):** weekly crawl on Mondays at 06:00, ratings daily at 07:00, event crawl daily at 09:00.
- **Cost:** $20 a month plus usage for Vercel. The database uses about 400 of 500 free MB.
- **Checks:** unit and database tests in CI. No browser tests, error monitoring or accessibility audit.

## 6. Rules it keeps

- High-school events are left out. When in doubt, exclude.
- Only what people already published on Devpost, plus what a verified owner adds.
- Removal needs no reason and no account.
- No LinkedIn data. Recruiter features would only ever show people who claimed their profile and opted in.

## 7. Built, not merged

| Pull request | What it changes for users |
|---|---|
| #22 | Faster pages, Upcoming in the menu, cached previews for link bots |
| #25 | Winners in the right order on event pages, series grouped correctly (674 became 467), clearer labels, daily counts of searches, shares and claims, alerts when a job fails |
| #26 | A new published score that rewards repeated results. The site no longer shows a loss |
| #27 | Share dialog and phone share sheet, photos on cards, claiming through GitHub, results emails, event recaps, head-to-head pages. GitHub and email stay off until they're set up |
| #28 | Removal that hides first and checks after, a draft privacy notice, corrections that apply themselves, a list of likely duplicate accounts, no search indexing for people who never placed |
| Phase 5 | Find yourself on the ladder, filters for established, year and school, upcoming filters and calendar, a school board that opens with the first rated hacker, accessibility fixes, faster search, browser tests |

Phase 5 includes the older pull requests #23 and #24.
