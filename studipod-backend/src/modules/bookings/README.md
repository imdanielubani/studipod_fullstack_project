# Bookings

**Status:** in use by Sessions (webapp), the admin Bookings pages, the Sessions tab of a user’s profile and the admin dashboard.

**Responsibility:** Study sessions between partners: proposing, answering, suggesting another time, withdrawing, cancelling, no-shows and disputes, the booking rules, and reliability (strikes and booking restrictions).

## What lives here

| File                          | What it does                                                                                                                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bookings.constants.ts`       | Wire enums (statuses, phases, visibility, kinds, cancel reasons, timeline kinds), their database mappings, the default rules and their allowed ranges, fixed rules and candidate error codes. |
| `booking-settings.ts`         | Pure rule checks (`checkBookingSettings`, problems as `{ field, issue }`), reading stored rules over the defaults, the public rules the webapp gets, and allowed lengths.                     |
| `booking-settings.service.ts` | The rules in force (one `booking_settings` row over the defaults, cached for 30 seconds).                                                                                                     |
| `booking-settings.dto.ts`     | Validation and Swagger shapes of the rules, shared by the candidate and admin APIs.                                                                                                           |
| `session-rules.ts`            | Pure timing rules: phase, lazy sweep, late cancellation, join and no-show windows, dispute window, strike counting, weekly usage and proposal expiry.                                         |
| `free-times.ts`               | Times partners are all free (see below).                                                                                                                                                      |
| `bookings-store.service.ts`   | Loads sessions with everything the views need, runs the lazy sweep, counts strikes and finds active restrictions.                                                                             |

## Who uses it

- `src/gateway/sessions/`: the candidate API under `/v1/sessions`. Tag “Sessions”.
- `src/modules/admin/bookings/`: Bookings › Sessions, Problems and Booking settings, and `GET /v1/admin/users/:id/sessions`. Tag “Admin bookings”. Reading needs `bookings.view`; every change needs `bookings.manage` (sensitive) and writes an audit entry (`admin.bookings.*`).
- `src/modules/admin/dashboard/`: “Sessions in progress” and “Study sessions” (held in the last 30 days).

## Lifecycle

| Status      | Meaning                                                                                                                                                    |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `proposed`  | Waiting for invitees. Booked proposals lapse after `requestExpiryDays` (never after the start); Practise now invitations after `practiseNowExpirySeconds`. |
| `confirmed` | Accepted. Phase follows the clock: `upcoming`, `inProgress`, `past`.                                                                                       |
| `completed` | Confirmed and over.                                                                                                                                        |
| `cancelled` | Cancelled by a participant (reason, optional message to the others, late or not) or by StudiPod (reason `admin`, never late).                              |
| `declined`  | Every invitee declined.                                                                                                                                    |
| `expired`   | Nobody answered in time.                                                                                                                                   |
| `noShow`    | Fewer than two people turned up.                                                                                                                           |

Withdrawn proposals are kept as `WITHDRAWN` in the database but are never returned by any API.

Nothing runs on a timer. Proposals past their expiry and confirmed sessions past their end are brought up to date (“swept”) whenever sessions are listed or opened.

### Rules worth knowing

- Anyone can suggest another time for a booked session that hasn’t started. The current time stands until someone else accepts the suggestion; declining it keeps the old time.
- Cancelling within `lateCancellationHours` of the start is a late cancellation (one strike). In a group session that still has two people, the person leaves instead of cancelling for everyone.
- A no-show can be marked from `noShowAfterMinutes` after the start until 24 hours after the end. It is one strike. The person marked can dispute it once within 7 days; administrators uphold or reverse it. Reversing it also settles an open dispute and turns a `noShow` session back into a held one.
- Strikes count within `reliability.windowDays`. Candidates with `reliability.flagAfterStrikes` or more appear in Problems › Reliability, where an administrator can restrict booking for up to 90 days.
- A candidate can propose `weeklyBookingLimit` sessions in any rolling 7 days.

## Free times

There is no weekly availability yet. Candidates choose dated exam-day windows in onboarding (`answers['exam-days'].days`, each `{ date, slot, start, end }` in their own `answers.location.timezone`). For the candidate and the chosen partners:

1. Each window is converted to a UTC interval in that candidate’s time zone (clock changes handled), and merged.
2. The intervals are intersected across everyone.
3. Everyone’s confirmed sessions are taken out.
4. What is left is cut into back-to-back slots of the session length starting on a quarter hour, at most 20, from `from` (or now) over `days` (default 14, at most 31).

Someone without a time zone or exam days means no slots. When weekly availability exists, only step 1 needs to change.

## Privacy

- A candidate’s cancellation message goes only to the other participants. It is never returned to administrators.
- Dispute messages are written to StudiPod and are shown to administrators.
- Admin views mask email addresses, as elsewhere in the dashboard.

## Data

`booking_settings`, `study_sessions`, `study_session_participants`, `study_session_events`, `booking_disputes` and `booking_restrictions` (migration `20261212180000_bookings`). The timeline is built from `study_session_events` plus the derived `expired` and `completed` steps. Feedback on finished sessions lives in `session_feedback` (migration `20261216150000_session_feedback`, see the feedback module README); each session view carries the viewer's `feedback` summary, and admin session details list everyone's feedback.

Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
