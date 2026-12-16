# Feedback

**Status:** built (session feedback).

**Responsibility:** Feedback each participant gives on a completed study session, the rules for when it can be given and changed, and the "Rate your session" notice. Reports of inappropriate behaviour go to Moderation (`src/modules/moderation`).

## Model

`session_feedback` (`SessionFeedback`), one row per person per session (`@@unique([sessionId, userId])`):

| Field        | Rule                                                                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `rating`     | Whole number 1 to 5, required.                                                                                                  |
| `tags`       | Optional, at most 5, each once, from `FEEDBACK_TAGS` (6 "what went well", 4 "what could be better"). Stored in the fixed order. |
| `comment`    | Optional plain text, trimmed, at most 1000 characters. Anything that looks like an HTML tag is refused (400). Empty = null.     |
| `studyAgain` | Optional "Would you study with them again?" (null = skipped).                                                                   |
| `reportedAt` | When a "Report a problem" from this feedback was filed into Moderation.                                                         |

## Rules (`feedback-rules.ts`)

- **Who:** someone who took part (accepted, didn't leave, not an upheld no-show) in a session that is completed (or confirmed and past its end), when at least one other person took part. Anyone else gets `unavailable`.
- **When:** from the end until 7 days after it (`closed` afterwards). Once (`feedback.already_given`); changeable with PUT for 24 hours after first giving it (`feedback.edit_closed`).
- **Privacy:** the rating, tags and comment are private to StudiPod. Other participants never see them, nor any aggregate of them. Administrators with `bookings.view` see everything, comments included, on the session in admin Bookings, and an average rating on the user's Sessions tab (ratings others gave on sessions the person took part in).
- **Report a problem:** `report: { userId, reason, details? }` (reasons as in Find partners) files a candidate report through `ModerationCasesService.fileCandidateReport` with source `sessions`, in the same transaction as the feedback. The reported person must be someone else who took part. One report per feedback (`feedback.already_reported`).

## Endpoints

Candidate (`src/gateway/feedback`): `GET`, `POST` and `PUT /v1/sessions/:id/feedback`. Every session in `GET /v1/sessions` and `GET /v1/sessions/:id` carries `feedback: { status: open | given | closed, closesAt, rating } | null` so Sessions history can show "Rate".

Admin (`src/modules/admin/bookings`): `feedback[]` on `GET /v1/admin/bookings/sessions/:id`; `feedbackReceived`, `averageRating` and `feedbackGiven` in the totals of `GET /v1/admin/users/:id/sessions`.

## Notice

`session.feedback` ("Rate your session"), 15 minutes after the end. See the notifications README.

Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
