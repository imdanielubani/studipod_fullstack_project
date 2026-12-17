# Matching

**Status:** in use by Find partners (webapp), onboarding suggestions and the admin Matching pages.

**Responsibility:** Match scores between candidates, the matching rules, and who may be matched.

## What lives here

| File                           | What it does                                                                                                                                                           |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `matching.constants.ts`        | Factor keys, sort options, ratings, the default rules and their allowed ranges.                                                                                        |
| `matching-settings.ts`         | Pure rule checks (`checkMatchingSettings`), reading stored rules over the defaults (`weightsFromStored` drops the old profession weight), the weekly allowance window. |
| `matching-settings.service.ts` | The rules in force (one `matching_settings` row over the defaults, cached for 30 seconds).                                                                             |
| `match-score.ts`               | The pure scorer: five factors (exam, availability, subjects, weak areas, timezone), each 0 to 100, weighted into a score of 0 to 99.                                   |
| `match-reasons.ts`             | The lines on a Discover card (the exam line first) and the catalogue lookups the scorer needs.                                                                         |
| `matching-pool.service.ts`     | Who may be shown: finished onboarding, active, email verified, sharing an exam (or a related one), not blocked either way, not invite only.                            |
| `match-explain.ts`             | Pure checks behind `npm run matching:explain`: why one candidate does or doesn't see another in Discover, check by check.                                              |
| `timezones.ts`                 | UTC offsets and local times from IANA time zones.                                                                                                                      |

## Partners are found by exam

Matching is by exam only. The pool is everyone eligible who shares one of the candidate's exams, or prepares for an exam in the same category (`MatchingPoolService.eligible` with `relatedExamIds`), and the score has five factors, all about that exam or about studying together:

| Factor         | Default weight | Scores                                                                                                                                                                                                                                               |
| -------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `exam`         | 25             | Same exam (`EXAM_FACTOR_SCORES`): the candidate's primary exam 100 with the same month, 90 otherwise; another of their exams 90 / 80; +5 for each extra shared exam, at most 100. Related exam (same category): 50 with the same month, 35 otherwise |
| `availability` | 25             | Share of the candidate's exam days and parts of the day they have in common                                                                                                                                                                          |
| `subjects`     | 20             | Share of the candidate's subjects for that exam they have in common                                                                                                                                                                                  |
| `weakAreas`    | 20             | Share of the candidate's weak areas they are strong in                                                                                                                                                                                               |
| `timezone`     | 10             | 100 in the same offset, falling to 10 at more than 4 hours apart                                                                                                                                                                                     |

Missing answers score a neutral 50. For a related exam, subjects and weak areas compare the candidate's subjects for their exam with the other person's for theirs.

## How many exams (December 2026)

Onboarding picks **one** exam (`ONBOARDING_RULES.maxExams`, the exam step's `exams` has at most one); more are added in My exams, up to **1000** (`MAX_MY_EXAMS`, error `MY_EXAMS_LIMIT` with `meta.limit`). Accounts saved when onboarding allowed two keep both: saving the exam step again keeps every exam saved after the first, with its subjects (`checkExam`), so it never drops exams added in My exams either. No migration was needed: the exams are the onboarding JSON answer.

With hundreds of exams everything stays bounded: the pool query reads each candidate's exam list once against two arrays (the viewer's exams and the other exams in their categories) and stops at `POOL_LIMIT`; each person is scored on at most `MAX_CATEGORY_PAIRINGS` (200) related pairs; the admin Match checker returns at most 50 related pairs; the explain CLI names at most 10 exams per line ("and 37 more"); the onboarding summary says "Final FRCA · Sep 2027 · 2 more exams".

## Same exam and related exams

Two exams are related when they are in the same category of the Exam directory (`catalogue_exams.group_id`, a profession group). Exams without a category only match themselves. Today's catalogue puts every medical exam under Health, so Health exams all relate to each other; a finer category list would narrow this without code changes.

- **Who**: people preparing for one of the candidate's exams (`matchKind: exact`), and people preparing for a related exam who chose "Everyone on StudiPod" (`matchKind: category`). "Candidates preparing for my exam" (the default) promises to show someone to their own exam only, so they are never a related match; invite only is never listed. The rule lives in `examPairings` (and in the pool's SQL), so Discover, profiles, requests, onboarding suggestions, the explain CLI and the Match checker agree.
- **Anyone sharing one exam is listed** (December 2026). Someone sharing at least one of the candidate's exams is a match, whichever it is; filtering by exam X lists everyone on X. The **primary exam** is the onboarding exam, first in `answers.exam.exams` (`primaryExamId`); My exams marks it "Primary exam" (`MyExamView.isPrimary`) and there is no way to change it.
- **Once, on the best match**: `scoreMatch` scores the shared exams when there are any, otherwise the related pairs. When the primary exam is shared that pairing is the one used (it scores highest anyway); otherwise the best scoring shared exam. A shared exam always wins over a related one, whatever the scores. `MatchResult.sharedExamIds` lists every shared exam in the candidate's order (primary first) and `primaryShared` says whether the primary is among them.
- **Exam tier** (`compareExamTier`): exact before related, then more shared exams, then the primary exam shared. It decides the order before the score everywhere:
  - Discover, **Best match**: tier, then score, then id. **Online now**, **Most sessions**, **Newest**: that key first, then tier, then score, then id. Related matches always come after every exact one (`exactFirst`), whatever the sort.
  - Home (`recommended=true`, `recommendedFirst`) and onboarding suggestions (`rankSuggestions`): tier, then at or above `minimumScore` before below it, then the order asked for (score for onboarding). So every shared-exam match comes before any related one, and the minimum only orders people within a tier; it never removes anyone.
- **Order**: Discover lists people on a shared exam before people on a related one (`exactFirst`), on one exam and under All my exams. Discover's exam filter for exam X shows people on X, then people on exams related to X: they are labelled on the card, so the list stays clear. The shared count always counts all the candidate's exams, also under a filter.
- **Cards say why**: `reasons[0]` is the exam line, "Also preparing for Final FRCA" (", in Sep 2027" when the month is the same too), "Also preparing for Final FRCA and Primary FRCA" when they share two, "Also preparing for Final FRCA, Primary FRCA and 2 more" beyond two (`sharedExamsPhrase`, no month), or "Preparing for a related exam: Primary FRCA (Anaesthetics)". Cards carry `matchKind`, `theirExamId`, `theirExamName`, `categoryName`, `sharedExams` (`[{id, name, primary}]`, the candidate's order, empty for a related match) and `sharedCount`; `examId`/`examName` are the exam a connection request names: the candidate's primary exam when shared, otherwise the best shared exam (or the candidate's exam a related match relates to). Profiles and onboarding suggestions carry `sharedExams` and `sharedCount` too. The profile's `exam` is their matched exam, and its `exams` mark `related` ones (non-partners see shared and, when they chose Everyone, related exams). Onboarding suggestions carry `matchKind`, `examName` and `categoryName`.
- **Requests**: `POST /partners/requests` names one of the sender's exams and is accepted when the recipient prepares for it, or for a related exam and chose Everyone (`reachable` with that exam); otherwise `PARTNER_NOT_FOUND`. One connection per pair stays.
- **New people digest** ("new people preparing for your exam"): same exam only. The notice names "your exam", so counting related people would make it wrong; they show in Find partners instead.
- **Matching › Activity**: "without matches" counts people nobody on their exam or a related one reaches the minimum for. The weights add up to 100 and are set in Matching › Configuration.

**Profession is not a factor** (removed December 2026). Until then it was a sixth factor weighted 10 (same profession 100, related 60, different 20, hidden or missing 50), and "Same profession: …" or "Related profession" could show as a reason on Discover cards, Home's Recommended partners and the profile's "Why you match". The freed 10 went to subjects and weak areas (15 to 20 each), which are about the shared exam. Profession and education level are still shown on cards and profiles as who someone is (unless they hide them with "Show my profession" / "Show my education level"), but they never decide who is listed, the score or the reasons. Discover's old education level filter (`education`) is gone too: the query parameter is accepted from older webapps and ignored, and the overview's `options.educationLevels` is always empty (both deprecated in Swagger).

**Rules saved with the old weight** load through `weightsFromStored` in `settingsFromStored`: weights still at the old defaults (25, 25, 15, 15, 10, 10) become the new defaults; any other stored weights have `profession` dropped and the rest scaled back up to 100 with whole numbers (largest remainder), for example 40, 20, 10, 10, 20 (profession), 0 becomes 50, 25, 13, 12, 0. If every weight was on profession the defaults are used. The next admin save stores them without `profession`. No migration was needed: the rules are one JSON row and are read this way everywhere (Find partners, onboarding, the admin page and the Match checker). `PUT /admin/matching/settings` and `POST /admin/matching/check` refuse `weights.profession` with VALIDATION_FAILED (`whitelistValidation`) rather than ignoring it, because the other weights would then no longer add up to 100.

## Discover rules

The filters, facets and orders are pure functions in `src/gateway/partners/discover-filters.ts`:

- **All my exams**: `examId` is optional on `GET /partners/discover`. Without it the pool is everyone eligible for any of the candidate's exams, each person once (`MatchingPoolService.eligible` with every exam id), scored on the shared exam that matches best (`scoreMatch` without an exam). The card's `examId` and `examName` say which exam. A candidate without exams gets an empty page. The webapp opens Discover this way with no filters.
- **Sharing an exam is enough**: Discover lists everyone eligible on the exam whatever their score, and their profile opens (`PartnersDiscoverService.reachable`). Two people who answered only the required onboarding steps score about 51 to 59, but someone who filled in subjects and weak areas scores 0 on those against someone who skipped them, so their score can fall under 40 (asymmetric: the other way round stays neutral at 50).
- **Minimum score = an order for recommendations, never a cut**: `minimumScore` from Matching › Configuration never limits Discover. `GET /partners/discover?recommended=true` (Home › Recommended partners) lists people at or above it first and then everyone else sharing an exam, each part in the order asked for (`recommendedFirst` in `discover-filters.ts`), so Home's three suggestions are never empty while someone shares an exam: when fewer than three reach the minimum, the best of the rest fill the card. Before this, `recommended` dropped everyone under the minimum, and someone who filled in subjects and weak areas often scores under 40 against people who skipped them, so Home showed nobody. Recommendations also leave out people who sent the candidate a request (they wait in Requests). The partners suggested when onboarding finishes (`OnboardingMatchingService.suggest`, ranked by `rankSuggestions`) work the same way: at or above the minimum first, best match first, then the best of the rest fill the three places, so nobody sharing an exam is cut for a low score (before, it dropped everyone under the minimum and could say "No matches yet" while people shared the exam). Matching › Activity's "without matches" counts people nobody on their exam would reach it with. The admin Match checker no longer lists a low score as a reason someone is hidden.
- **One connection per pair, whatever the exam**: a partnership is between two people (`partnerships`, one active row per pair) and a connection request names one exam, but every rule works per pair. A partner never appears in Discover on any exam, under All my exams or in recommendations (`listable` in `partners-discover.service.ts`); `POST /partners/requests` to a partner is refused with `ALREADY_CONNECTED` whichever exam it names. A request the viewer sent shows the person as `requested` on every exam; someone who sent the viewer a pending request is never listed in Discover or recommendations (they wait in Requests). A second request between the two on any exam is refused with `ALREADY_REQUESTED` (also enforced by the `connection_requests_pending_pair_key` unique index). The decline cooldown (`reaskCooldownDays`) and blocks stay per pair too.
- **Partners see each other's exams**: `GET /partners` and the accept response list every exam the partner prepares for in `exams` (main one first, `shared` marking the candidate's own), and the profile (`GET /partners/candidates/:id`) does the same for partners; for anyone else the profile's `exams` holds only the shared ones. Months follow their "Show my exam date" choice; exams the catalogue doesn't know are left out (`examsOf` in `partner-views.ts`).
- **No admin defaults**: the old `discoverDefaults` rule (start on a matched schedule, a timezone range and "My country") was removed. It is no longer stored, read or returned (the overview's `rules` and the admin settings responses leave it out). Stored rules that still contain it are read without it (`pickSettings` drops unknown keys) and the next save removes it; no migration was needed because the rules are one JSON column. `PUT /admin/matching/settings` and `POST /admin/matching/check` still accept `discoverDefaults` from older dashboards and ignore it (`MatchingSettingsBodyDto`), so they don't fail with "unknown property".

- **Timezone** `same`/`near` compares UTC offsets now with the candidate's own. People without a timezone are left out; a candidate without one has the filter ignored (`viewer.hasTimezone: false` in the overview). Cards show `gmtOffset: null` and an empty `localTime` for people without a timezone, never a made-up GMT+0.
- **Match my schedule** (`matchSchedule`) keeps people sharing at least one exam day and part of the day (`answers['exam-days']`). People with none are left out; a candidate with none has it ignored (`viewer.hasSchedule: false`). Weekly availability isn't stored yet: when it is, add its windows in `scheduleSlots`.
- **Country**: `country` wins over `onlyMyCountry` when both are sent; `onlyMyCountry` is ignored without a home country.
- **Facets**: `facets.languages` and `facets.countries` in the Discover response list the values (on the chosen exam, or all of them) among people passing the schedule and timezone filters (before language, country and the search), with counts.
- **Online** follows Messages: only when both people have `show_online_status` on, and they have Messages open (`ChatPresence`) or were active within `onlineWindowMinutes`. Hidden people sort as offline.
- **Presence on every person** (December 2026): cards, profiles, My partners and both request lists carry `isOnline`, `lastSeenAt` (ISO, `users.last_seen_at`, null while online or unknown) and `presenceVisible`. When either person hides their status all three are off and the webapp shows nothing (`presenceView`, `HIDDEN_PRESENCE` in `partner-views.ts`; `PartnersContextService.presences`). Partners see each other's status the same way.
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
4. No exam id in common, and no related exam (same category) they let people find them on: a related exam only counts when they chose "Everyone on StudiPod". Exams are one per country (`catalogue_exams` is unique on country and name), so an administrator can add the same name under two countries: those are different exams to matching, and the tool flags them. Exams typed with "Request it" have no id until an administrator adds them.
5. They are already partners (listed in My partners, not Discover), on any exam.
6. They aren't among the first `POOL_LIMIT` (500) people read for the viewer's exams. The pool reads in `comparePoolRank` order: shared exam before related, more of the viewer's exams shared, the viewer's primary exam, then the newest. Before December 2026 it was only exact first, then newest, so someone on the viewer's primary exam could lose a place to someone newer on another exam. Discover, Home and onboarding pass `excludeTied`, so partners and people with a pending request to the viewer are left out in SQL and never take a place. The exam list is read only when it is a JSON array (`jsonb_typeof`), so one malformed row can't break the query.

A pending request never hides anyone (the card shows Requested or Respond). Filters the viewer picks (schedule, timezone, language, country, search) can still hide people; profession and education level never do. Webapp builds before commit 0010680 opened Discover with Match my schedule, Near timezone and My country on.

## Who uses it

- `src/gateway/partners/`: Find partners (Discover, profiles, connection requests, My partners, blocks, reports). Tag “Find partners”.
- `src/gateway/onboarding/onboarding-matching.service.ts`: suggested partners when onboarding finishes, with the same scores and the same order as Home's Recommended partners.
- `src/cli/matching-explain.ts`: `npm run matching:explain` (above).
- `src/modules/admin/matching/`: Matching › Configuration (rules and the Match checker), Matching › Activity and the user Matching tab. Tag “Admin matching”.

## Data

`connection_requests`, `partnerships`, `user_blocks`, `user_reports`, `matching_events` and `matching_settings` (migration `20261212120000_matching`). Request notes stay between the two candidates and are never returned to administrators. Reports wait for Moderation with status `OPEN`.

Scores are computed on request from the onboarding answers; nothing is precomputed yet. If the candidate pool grows past a few thousand per exam, move scoring to a background job.

Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
