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
| `match-explain.ts`             | Pure checks behind `npm run matching:explain`: why one candidate does or doesn't see another in Discover, check by check.                       |
| `timezones.ts`                 | UTC offsets and local times from IANA time zones.                                                                                               |

## Discover rules

The filters, facets and orders are pure functions in `src/gateway/partners/discover-filters.ts`:

- **All my exams**: `examId` is optional on `GET /partners/discover`. Without it the pool is everyone eligible for any of the candidate's exams, each person once (`MatchingPoolService.eligible` with every exam id), scored on the shared exam that matches best (`scoreMatch` without an exam). The card's `examId` and `examName` say which exam. A candidate without exams gets an empty page. The webapp opens Discover this way with no filters.
- **Sharing an exam is enough**: Discover lists everyone eligible on the exam whatever their score, and their profile opens (`PartnersDiscoverService.reachable`). Two people who answered only the required onboarding steps score about 51 to 59, but someone who filled in subjects and weak areas scores 0 on those against someone who skipped them, so their score can fall under 40 (asymmetric: the other way round stays neutral at 50).
- **Minimum score = an order for recommendations, never a cut**: `minimumScore` from Matching › Configuration never limits Discover. `GET /partners/discover?recommended=true` (Home › Recommended partners) lists people at or above it first and then everyone else sharing an exam, each part in the order asked for (`recommendedFirst` in `discover-filters.ts`), so Home's three suggestions are never empty while someone shares an exam: when fewer than three reach the minimum, the best of the rest fill the card. Before this, `recommended` dropped everyone under the minimum, and someone who filled in subjects and weak areas often scores under 40 against people who skipped them, so Home showed nobody. Recommendations also leave out people who sent the candidate a request (they wait in Requests). The partners suggested when onboarding finishes (`OnboardingMatchingService.suggest`) still keep only scores at or above the minimum, and Matching › Activity's "without matches" counts people nobody on their exam would reach it with. The admin Match checker no longer lists a low score as a reason someone is hidden.
- **One connection per pair, whatever the exam**: a partnership is between two people (`partnerships`, one active row per pair) and a connection request names one exam, but every rule works per pair. A partner never appears in Discover on any exam, under All my exams or in recommendations (`listable` in `partners-discover.service.ts`); `POST /partners/requests` to a partner is refused with `ALREADY_CONNECTED` whichever exam it names. A pending request either way shows the person as `requested` or `received` on every exam, and a second request between the two on any exam is refused with `ALREADY_REQUESTED` (also enforced by the `connection_requests_pending_pair_key` unique index). The decline cooldown (`reaskCooldownDays`) and blocks stay per pair too.
- **Partners see each other's exams**: `GET /partners` and the accept response list every exam the partner prepares for in `exams` (main one first, `shared` marking the candidate's own), and the profile (`GET /partners/candidates/:id`) does the same for partners; for anyone else the profile's `exams` holds only the shared ones. Months follow their "Show my exam date" choice; exams the catalogue doesn't know are left out (`examsOf` in `partner-views.ts`).
- **No admin defaults**: the old `discoverDefaults` rule (start on a matched schedule, a timezone range and "My country") was removed. It is no longer stored, read or returned (the overview's `rules` and the admin settings responses leave it out). Stored rules that still contain it are read without it (`pickSettings` drops unknown keys) and the next save removes it; no migration was needed because the rules are one JSON column. `PUT /admin/matching/settings` and `POST /admin/matching/check` still accept `discoverDefaults` from older dashboards and ignore it (`MatchingSettingsBodyDto`), so they don't fail with "unknown property".

- **Timezone** `same`/`near` compares UTC offsets now with the candidate's own. People without a timezone are left out; a candidate without one has the filter ignored (`viewer.hasTimezone: false` in the overview). Cards show `gmtOffset: null` and an empty `localTime` for people without a timezone, never a made-up GMT+0.
- **Match my schedule** (`matchSchedule`) keeps people sharing at least one exam day and part of the day (`answers['exam-days']`). People with none are left out; a candidate with none has it ignored (`viewer.hasSchedule: false`). Weekly availability isn't stored yet: when it is, add its windows in `scheduleSlots`.
- **Country**: `country` wins over `onlyMyCountry` when both are sent; `onlyMyCountry` is ignored without a home country.
- **Facets**: `facets.languages` and `facets.countries` in the Discover response list the values (on the chosen exam, or all of them) among people passing the schedule, timezone and education filters (before language, country and the search), with counts.
- **Online** follows Messages: only when both people have `show_online_status` on (and active within `onlineWindowMinutes`). Hidden people sort as offline.
- **Most sessions completed** counts each person's completed study sessions (`completedSessionCounts` in `src/modules/bookings/completed-sessions.ts`: an accepted seat they kept, in a session completed or confirmed and past its end), one grouped query; ties go to the better match, then id. Cards and the profile show the same count.

## Why two people on the same exam miss each other

Run the read-only diagnosis with the database up (after `pnpm build`):

```bash
npm run matching:explain -- amara.okafor@example.com kwame.mensah@example.com
```

For each direction it prints every check in the order Discover applies them, the score factor by factor, and `Answer: visible` or `Answer: hidden: <first reason>`. It never prints tokens or request notes. Reasons someone is hidden with nothing filtered:

1. The account doesn't exist, isn't `ACTIVE`, the email isn't verified (onboarding can finish without it, and unverified people are never shown) or onboarding isn't finished.
2. They chose invite only.
3. Either blocked the other.
4. No exam id in common. Exams are one per country (`catalogue_exams` is unique on country and name), so an administrator can add the same name under two countries: those are different exams to matching, and the tool flags them. Exams typed with "Request it" have no id until an administrator adds them.
5. They are already partners (listed in My partners, not Discover), on any exam.
6. They aren't among the newest `POOL_LIMIT` (500) people on the viewer's exams.

A pending request never hides anyone (the card shows Requested or Respond). Filters the viewer picks (schedule, timezone, level, language, country, search) can still hide people. Webapp builds before commit 0010680 opened Discover with Match my schedule, Near timezone and My country on.

## Who uses it

- `src/gateway/partners/`: Find partners (Discover, profiles, connection requests, My partners, blocks, reports). Tag “Find partners”.
- `src/gateway/onboarding/onboarding-matching.service.ts`: suggested partners when onboarding finishes, with the same scores.
- `src/cli/matching-explain.ts`: `npm run matching:explain` (above).
- `src/modules/admin/matching/`: Matching › Configuration (rules and the Match checker), Matching › Activity and the user Matching tab. Tag “Admin matching”.

## Data

`connection_requests`, `partnerships`, `user_blocks`, `user_reports`, `matching_events` and `matching_settings` (migration `20261212120000_matching`). Request notes stay between the two candidates and are never returned to administrators. Reports wait for Moderation with status `OPEN`.

Scores are computed on request from the onboarding answers; nothing is precomputed yet. If the candidate pool grows past a few thousand per exam, move scoring to a background job.

Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
