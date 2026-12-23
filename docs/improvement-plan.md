# Improvement plan, December 2026

One pull request per phase. Merge in this order, because each builds on the one before.

| Order | Pull request | What users get |
|---|---|---|
| 1 | `fix/real-404-and-upcoming-nav` | Faster, cheaper pages and Upcoming in the menu |
| 2 | `fix/phase-1-measure-and-correct` | Correct podiums, series and labels; daily counts; failure alerts |
| 3 | Phase 2: scoring | A published score that rewards repeated results |
| 4 | Phase 3: sharing and claiming | Better share cards, GitHub claiming, results email (off until you turn it on) |
| 5 | Phase 4: trust and privacy | Easier removal, a privacy notice, corrections that apply themselves |
| 6 | Phase 5: interface | Ladder filters and jump to me, upcoming filters and calendar, school board, accessibility, browser tests |

Phase 5 includes the school board (#23) and upcoming filters (#24), so close those two without merging them.

## Decisions for Kori

1. **Should the scheduled crawls pause until Devpost answers?** Devpost's terms don't allow automated collection without permission. Pausing stops new results and Add yourself; ratings and pages keep working. Continuing leaves the risk where it is today.
2. **Send the emails** in `docs/outreach/`.
3. **Prize rule** at `/admin/prizes`: a sponsor's 2nd place ("Y Combinator: … 2nd Place") is tier 2 while its 1st place is tier 3. Phase 2 fixes the defaults; add the same rule by hand after merging it.
