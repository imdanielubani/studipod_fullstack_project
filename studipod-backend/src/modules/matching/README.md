# Matching

**Status:** in use by Find partners (webapp), onboarding suggestions and the admin Matching pages.

**Responsibility:** Match scores between candidates, the matching rules, and who may be matched.

## What lives here

| File                           | What it does                                                                                                                                    |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `matching.constants.ts`        | Factor keys, sort options, ratings, the default rules and their allowed ranges.                                                                 |
| `matching-settings.ts`         | Pure rule checks (`checkMatchingSettings`), reading stored rules over the defaults, the weekly allowance window.                                |
| `matching-settings.service.ts` | The rules in force (one `matching_settings` row over the defaults, cached for 30 seconds).                                                      |
| `match-score.ts`               | The pure scorer: six factors (exam, availability, subjects, weak areas, profession, timezone), each 0 to 100, weighted into a score of 0 to 99. |
| `match-reasons.ts`             | The lines on a Discover card and the catalogue lookups the scorer needs.                                                                        |
| `matching-pool.service.ts`     | Who may be shown: finished onboarding, active, email verified, sharing the exam, not blocked either way, not invite only.                       |
| `timezones.ts`                 | UTC offsets and local times from IANA time zones.                                                                                               |

## Discover rules

The filters, facets and orders are pure functions in `src/gateway/partners/discover-filters.ts`:

- **All my exams**: `examId` is optional on `GET /partners/discover`. Without it the pool is everyone eligible for any of the candidate's exams, each person once (`MatchingPoolService.eligible` with every exam id), scored on the shared exam that matches best (`scoreMatch` without an exam). The card's `examId` and `examName` say which exam. The minimum score applies as usual; a candidate without exams gets an empty page. The webapp opens Discover this way with no filters.
- **No admin defaults**: the old `discoverDefaults` rule (start on a matched schedule, a timezone range and "My country") was removed. It is no longer stored, read or returned (the overview's `rules` and the admin settings responses leave it out). Stored rules that still contain it are read without it (`pickSettings` drops unknown keys) and the next save removes it; no migration was needed because the rules are one JSON column. `PUT /admin/matching/settings` and `POST /admin/matching/check` still accept `discoverDefaults` from older dashboards and ignore it (`MatchingSettingsBodyDto`), so they don't fail with "unknown property".

- **Timezone** `same`/`near` compares UTC offsets now with the candidate's own. People without a timezone are left out; a candidate without one has the filter ignored (`viewer.hasTimezone: false` in the overview). Cards show `gmtOffset: null` and an empty `localTime` for people without a timezone, never a made-up GMT+0.
- **Match my schedule** (`matchSchedule`) keeps people sharing at least one exam day and part of the day (`answers['exam-days']`). People with none are left out; a candidate with none has it ignored (`viewer.hasSchedule: false`). Weekly availability isn't stored yet: when it is, add its windows in `scheduleSlots`.
- **Country**: `country` wins over `onlyMyCountry` when both are sent; `onlyMyCountry` is ignored without a home country.
- **Facets**: `facets.languages` and `facets.countries` in the Discover response list the values (on the chosen exam, or all of them) among people passing the schedule, timezone and education filters (before language, country and the search), with counts.
- **Online** follows Messages: only when both people have `show_online_status` on (and active within `onlineWindowMinutes`). Hidden people sort as offline.
- **Most sessions completed** counts each person's completed study sessions (`completedSessionCounts` in `src/modules/bookings/completed-sessions.ts`: an accepted seat they kept, in a session completed or confirmed and past its end), one grouped query; ties go to the better match, then id. Cards and the profile show the same count.

## Who uses it

- `src/gateway/partners/`: Find partners (Discover, profiles, connection requests, My partners, blocks, reports). Tag “Find partners”.
- `src/gateway/onboarding/onboarding-matching.service.ts`: suggested partners when onboarding finishes, with the same scores.
- `src/modules/admin/matching/`: Matching › Configuration (rules and the Match checker), Matching › Activity and the user Matching tab. Tag “Admin matching”.

## Data

`connection_requests`, `partnerships`, `user_blocks`, `user_reports`, `matching_events` and `matching_settings` (migration `20261212120000_matching`). Request notes stay between the two candidates and are never returned to administrators. Reports wait for Moderation with status `OPEN`.

Scores are computed on request from the onboarding answers; nothing is precomputed yet. If the candidate pool grows past a few thousand per exam, move scoring to a background job.

Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
