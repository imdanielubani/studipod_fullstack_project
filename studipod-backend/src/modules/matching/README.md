# Matching

**Status:** in use by Find partners (webapp), onboarding suggestions and the admin Matching pages.

**Responsibility:** Match scores between candidates, the matching rules, and who may be matched.

## What lives here

| File | What it does |
|---|---|
| `matching.constants.ts` | Factor keys, sort options, ratings, the default rules and their allowed ranges. |
| `matching-settings.ts` | Pure rule checks (`checkMatchingSettings`), reading stored rules over the defaults, the weekly allowance window. |
| `matching-settings.service.ts` | The rules in force (one `matching_settings` row over the defaults, cached for 30 seconds). |
| `match-score.ts` | The pure scorer: six factors (exam, availability, subjects, weak areas, profession, timezone), each 0 to 100, weighted into a score of 0 to 99. |
| `match-reasons.ts` | The lines on a Discover card and the catalogue lookups the scorer needs. |
| `matching-pool.service.ts` | Who may be shown: finished onboarding, active, email verified, sharing the exam, not blocked either way, not invite only. |
| `timezones.ts` | UTC offsets and local times from IANA time zones. |

## Who uses it

- `src/gateway/partners/`: Find partners (Discover, profiles, connection requests, My partners, blocks, reports). Tag “Find partners”.
- `src/gateway/onboarding/onboarding-matching.service.ts`: suggested partners when onboarding finishes, with the same scores.
- `src/modules/admin/matching/`: Matching › Configuration (rules and the Match checker), Matching › Activity and the user Matching tab. Tag “Admin matching”.

## Data

`connection_requests`, `partnerships`, `user_blocks`, `user_reports`, `matching_events` and `matching_settings` (migration `20261212120000_matching`). Request notes stay between the two candidates and are never returned to administrators. Reports wait for Moderation with status `OPEN`.

Scores are computed on request from the onboarding answers; nothing is precomputed yet. If the candidate pool grows past a few thousand per exam, move scoring to a background job.

Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
