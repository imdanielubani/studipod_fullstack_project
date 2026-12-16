# Session feedback

After a completed session each candidate can rate it, privately. Route
`/sessions/[sessionId]/feedback`, inside the [app shell](app-shell.md) (on phones it opens
full-screen over Sessions, with Back). Code in `src/features/feedback` (`api/`, `hooks/`,
`lib/`, `components/`).

**Where the data comes from** (`api/index.ts`, the same switch as Sessions):

- **The API** when `NEXT_PUBLIC_API_URL` is set: `api/http-feedback-api.ts`. Every answer is
  checked with the zod schema in that file.
- **The mock API** with `NEXT_PUBLIC_AUTH_MOCK=true` (`api/mock-feedback-api.ts`), over the
  mock Sessions API. Given feedback lives in `lib/feedback-ledger.ts`, which the mock Sessions
  API reads too, so a rating shows in History. Seeded: "h1" open, "h2" rated two hours ago
  (still editable), older sessions closed.
- **The sample** (development and tests without an API, `lib/sample-feedback.ts`): the
  sample History rows, with "h1" open and "h2" already rated. It answers instantly.
- **A production build without an API URL** fails every call (`feedback.service_unavailable`).

## API

| Call                             | Answer              | Notes                                    |
| -------------------------------- | ------------------- | ---------------------------------------- |
| `GET /v1/sessions/:id/feedback`  | 200 `FeedbackState` | Status, partners, what was given, limits |
| `POST /v1/sessions/:id/feedback` | 201 `FeedbackState` | Gives it (once)                          |
| `PUT /v1/sessions/:id/feedback`  | 200 `FeedbackState` | Changes it, within 24 hours              |

`FeedbackInput`: `rating` 1 to 5 (required), `tags` (up to 5, different), `comment` (plain
text, up to 1000, no HTML tags), `studyAgain` (true, false or null) and an optional
`report` (`userId` of someone who took part, `reason`, `details` up to 500). A report goes to
the StudiPod moderation team, the same as reporting from Find partners; only one per
feedback (`feedback.already_reported`).

Session objects (`GET /v1/sessions`, `GET /v1/sessions/:id`) carry
`feedback: { status: 'open' | 'given' | 'closed', closesAt, rating } | null`. It's optional,
so older answers still parse; History maps `closesAt` to a label ("Mon 30 Nov").

## Rules (from the backend)

| Rule      | Value                                                                 |
| --------- | --------------------------------------------------------------------- |
| Who       | Candidates in a completed session that someone else also took part in |
| Window    | 7 days from the session's end (`closed` after, `feedback.closed`)     |
| How often | Once (`feedback.already_given`); PUT changes it                       |
| Changes   | For 24 hours after it's first given (`feedback.edit_closed`)          |
| Privacy   | The rating, tags and comment are only for the StudiPod team           |
| Tags      | 6 "What went well", 4 "What could be better"; up to 5                 |

## The page

- **Who and what:** the others who took part (avatars, full names), the session's title,
  date and time.
- **Overall rating** (required): five stars as a native radio group (arrow keys, "4 stars,
  Very good"), with Poor, Fair, Good, Very good and Excellent.
- **What stood out** (optional): toggle chips in two groups; once 5 are chosen the others
  wait.
- **Would you study with them again?** Yes, No or Skip (a segmented control). With one
  partner the question uses their first name.
- **Anything else?** A private comment with a character count and the note "Only the
  StudiPod team sees this. Your partner never sees your rating or comment."
- **Report a problem:** collapsed by default. Opened: who (when more than one person took
  part), the reason (Find partners' words), optional details, and the confidentiality note.

States: a skeleton while loading; an error card with Try again (and the reference); not
found; unavailable; closed ("Feedback for this session closed on Wed 25 Nov"); given (read
only, with Edit feedback and "You can change it until ..." while `canEdit`); and after
sending, "Thanks for your feedback" with Back to Sessions and See your feedback.

Mistakes show before sending; the API's `VALIDATION_FAILED` field errors show under the
same fields. `feedback.already_given`, `closed`, `edit_closed`, `unavailable` and
`already_reported` explain themselves and load the page again. Nothing takes focus when the
page opens; after a refused send, focus moves to the first field to fix, but never into a
text field on a touch screen (`focusWithoutKeyboard`).

Sending replaces the page's copy, updates the History row at once (`setFeedback` in the
sessions store) and refreshes every `['sessions']` query.

## Elsewhere

- **History:** completed rows with open feedback show **Rate** (and "Closes Mon 30 Nov");
  rated rows show small stars and "You rated 4 of 5".
- **Session detail:** a completed session's page (it has left Upcoming) shows "How did it
  go?" with Rate session while feedback is open.
- **Notifications:** `session.feedback` ("Rate your session", "How was your session with
  ...?"), in-app and push, links to the page ([Notifications](notifications.md)).

## Motion

Cards rise in (`animate-enter`), the chosen star and chip ticks pop (`animate-pop`), the
report section unfolds, and messages fade in. Every animation is off with reduced motion.
