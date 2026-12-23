# Launch checklist

Work from the top. Don't start a step until the one before it is done.

## 1. Devpost answers

- [ ] Send `docs/outreach/devpost.md`, then `docs/outreach/mlh.md`.
- [ ] Decide whether the scheduled crawls pause until Devpost replies. To pause them, disable **Weekly crawl**, **Crawl events** and **Add a hacker** under GitHub → Actions. Leave **Rate** on: it doesn't contact Devpost, and it applies corrections and removals.
- [ ] Written permission from Devpost is saved somewhere you can find it.
- [ ] If the answer is no, or there's none after two follow-ups a week apart, stop here and follow `docs/outreach/if-devpost-says-no.md`.

## 2. The privacy notice is real

- [ ] A lawyer has answered `docs/privacy/open-questions.md`. Your university may offer students free legal help.
- [ ] `/privacy` is updated and no longer marked as a draft.

## 3. Everything is merged and switched on

- [ ] All pull requests are merged in the order in `docs/improvement-plan.md`, each with its migration applied first.
- [ ] The Rate workflow has run since phase 2 was merged, and `/hackers` shows the new order.
- [ ] `REVALIDATE_SECRET` is set in both Vercel and GitHub Actions, with the same value.
- [ ] `/admin` shows the daily counts, and today's row is filling in.
- [ ] The database is under 450 of its 500 MB (Supabase → Settings → Usage).

## 4. Strong hackers accept the order

The test the launch depends on. It takes about an hour of messages.

- [ ] Find 10 hackers with 5 or more events. Leave out yourself and close teammates.
- [ ] Run `DATABASE_URL=... uv run python scripts/pair_test.py` in `pipeline/`. It prints 20 pairs from the top 200 and an answer key. In half the pairs, the rating and the plain win count disagree.
- [ ] Send each person the 20 pairs, without ranks, ratings or the key. Ask: "Who is the stronger hackathon hacker? A, B, or skip."
- [ ] Leave out skipped answers. Work out how often people agree with the rating, and how often they agree with the win count.

| Result | What to do |
|---|---|
| Rating agrees 70% or more, and beats win count | Launch |
| Rating agrees 70% or more, but win count does as well | Launch, but don't claim the rating beats counting wins |
| Rating agrees under 70% | Don't launch. Ask about the pairs most people disagreed on, and look for a cause before changing any numbers |

Ten people and 20 pairs is a small test. At 70%, the true figure could be about 6 points either way, or more because everyone sees the same pairs.

## 5. Check it by hand

Automated tests can't cover these.

- [ ] Sign in with a school address and claim a real profile.
- [ ] Share a profile from an iPhone and an Android phone.
- [ ] Paste a profile link into Discord, iMessage, LinkedIn and X, and check that each shows the card.
- [ ] Use search, claim and a profile with VoiceOver or NVDA turned on.
- [ ] Open the home page and a profile on a phone over mobile data.
- [ ] Hide a test profile through `/remove`, then check that search no longer finds it.

## 6. Small launch

- [ ] Post in your own school's hackathon group first, then two hackathon Discords. Ask the moderators before posting.
- [ ] Wait a week. In `/admin`, compare profile views with shares and claims.
- [ ] Set the bar now: at least 10 shares or claims for every 100 profile views. The counts include some bots and can't separate people who have placed, so treat the result as a rough guide.
- [ ] Talk to five people with 5 or more events for 15 minutes each. Ask what they did after seeing their rank.

## 7. Wider launch

Only after steps 1 to 6.

- [ ] Set a spend limit in Vercel.
- [ ] Post during a big hackathon weekend, when people are thinking about results.
- [ ] Watch the workflow failure issues, Supabase disk use and Vercel usage every day for the first week.
