# My examinations

The exams a candidate is preparing for. They decide partner matches and what Home shows.
Routes `/my-exams` and `/my-exams/[examId]`, inside the [app shell](app-shell.md). Code in
`src/features/examinations`.

## Backend

My exams is the candidate's onboarding exam answer, read and changed through
studipod-backend (Swagger tag "My exams"):

| Route                        | Used for                                          |
| ---------------------------- | ------------------------------------------------- |
| `GET /me/exams`              | The list and each exam's page (first = main exam) |
| `DELETE /me/exams/:id`       | Remove exam; returns the list                     |
| `PUT /me/exams/:id/subjects` | Save subjects and weak areas; returns the exam    |

- Up to 1000 exams (`MAX_MY_EXAMS`; the API answers `MY_EXAMS_LIMIT` with `meta.limit`
  1000: "You can prepare for up to 1,000 exams. Remove one in My exams to add another.").
  Onboarding takes the main exam only; the rest are added here from the Exam directory.
  The last one can't be removed.
- Removing the main exam makes the next one the main exam; its subjects become the
  onboarding subjects answer, and the old exam days are cleared.
- The main exam's subjects are the onboarding subjects answer; each other exam keeps its
  own, and saving the onboarding exam step again keeps them.
- Partners, sessions and upcoming sessions read 0 / none until sessions and matching are
  connected.

With `NEXT_PUBLIC_AUTH_MOCK=true` in development, `api/mock-exams-api.ts` stands in; a
subject containing "fail" makes saving fail.

## Rules from the design

- The main exam is chosen during onboarding; more are added from the Exam directory (`/exams`). "Browse exam
  directory" goes there; "Request an exam" opens the same request popup as the directory.
- Exam details (name, country, exam day) can't be edited. Candidates can view an exam, edit
  its subjects and weak areas, or remove it.
- The last exam can't be removed: its menu only has View details.
- Removing an exam deletes its subjects and weak areas, not session history.
- Counts only, never ratings or progress scores.

## List

Each exam is a card: name, country, exam day and days to go (the next exam day; or "Sitting
in" the onboarding month; or "Exam date not set"), then partners, sessions and weak areas.
Exams added from the directory since the page loaded show a "New" badge. The first exam is the main one (blue border). More opens a menu under the
button on tablet and desktop (arrow keys move, Escape closes) and a bottom sheet on phones.
Remove exam asks first (a centred popup), which waits while removing and says why if it
fails; after removing, a toast confirms and focus moves to the page heading. Cancelling returns focus to the More button.

A long list is never rendered whole: 20 cards, then "Show more" adds 20. With more than 8
exams a search field above the list narrows them by name ("Showing 20 of 312"; "None of your
exams match …" when nothing does).

| List width   | Layout                                                                    |
| ------------ | ------------------------------------------------------------------------- |
| 880px and up | One row: book, name and dates, three stats, Open and More                 |
| Tablet       | Stats move under the title                                                |
| Phones       | Stats in a grey box, weak areas as chips, full-width Open, Back bar title |

## Exam detail

Breadcrumb, a header with Book a session (locked until the email is verified), then two
tabs. The tab is in the URL (`?tab=subjects`) and unsaved edits survive switching tabs.

- **Overview**: your preparation (partners, sessions, weak areas), your subjects (sessions
  and last practised per subject; weak areas badged), upcoming sessions for this exam and
  exam details (country, exam body, exam day). From 1000px the last two sit in a 352px column;
  on tablets they sit side by side; phones show subjects with a bar for their share of
  sessions, and a tap opens the editor.
- **Subjects & topics**: the onboarding step 5 editor (blue subjects, rose weak areas) and
  Save changes, which waits while saving and keeps the edits with an alert if it fails.
  Phones keep Save in a bar stuck to the bottom and hide the tab bar.

## States

Loading shows skeletons (also the routes' `loading.tsx`). A failed load shows Couldn't load
with Try again and the request's error reference. Exams the candidate isn't preparing for
show the in-shell Page not found.

## Open questions from the design

- The phone list top bar shows a More (···) button with no frame for what it opens; it is
  left out.
- On phones, FFICM Final's card shows "Find partners" instead of Open when it has no
  partners; the list keeps Open everywhere until that behaviour is confirmed.
- The phone subject bars have no stated meaning; they will show each subject's sessions
  against the most-practised subject (no scores) once sessions are connected.
- "Request an exam" (and "Request it" on phones) opens the
  [Exam directory's request popup](exam-directory.md#request-an-exam), starting on the
  candidate's category, and sends the request.
