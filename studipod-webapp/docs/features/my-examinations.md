# My examinations

The exams a candidate is preparing for. They decide partner matches and what Home shows.
Routes `/my-exams` and `/my-exams/[examId]`, inside the [app shell](app-shell.md). Code in
`src/features/examinations`.

**UI only.** The exams, counts, subjects and sessions are sample data from
`lib/sample-exams.ts` (Final FRCA, and FFICM Final once added). Nothing is sent anywhere:
removing an exam and saving subjects change the screen only.

## Rules from the design

- Exams are added only during onboarding or from the Exam directory (`/exams`). "Browse exam
  directory" goes there; "Request an exam" opens the same request popup as the directory.
- Exam details (name, country, exam day) can't be edited. Candidates can view an exam, edit
  its subjects and weak areas, or remove it.
- The last exam can't be removed: its menu only has View details.
- Removing an exam deletes its subjects and weak areas, not session history.
- Counts only, never ratings or progress scores.

## List

Each exam is a card: name, country, exam day and days to go, then partners, sessions and
weak areas. The first exam is the main one (blue border). More opens a menu under the
button on tablet and desktop (arrow keys move, Escape closes) and a bottom sheet on phones.
Remove exam asks first (popup, or a sheet on phones); after removing, a toast confirms and
focus moves to the page heading. Cancelling returns focus to the More button.

| List width   | Layout                                                                    |
| ------------ | ------------------------------------------------------------------------- |
| 880px and up | One row: book, name and dates, three stats, Open and More                 |
| Tablet       | Stats move under the title                                                |
| Phones       | Stats in a grey box, weak areas as chips, full-width Open, Back bar title |

## Exam detail

Breadcrumb, a header with Book a session (locked until the email is verified), then two
tabs. The tab is in the URL (`?tab=subjects`) and unsaved edits survive switching tabs.

- **Overview**: your preparation (partners, sessions with time practised, weak areas),
  your subjects (sessions and last practised per subject; weak areas badged), upcoming
  sessions for this exam and exam details. From 1000px the last two sit in a 352px column;
  on tablets they sit side by side; phones show subjects with a bar for their share of
  sessions, and a tap opens the editor.
- **Subjects & topics**: the onboarding step 5 editor (blue subjects, rose weak areas) and
  Save changes. Kept subjects keep their session history; new ones start at "Not yet".
  Phones keep Save in a bar stuck to the bottom and hide the tab bar.

## States

All list states from the design can be reviewed with `?preview=`:

| Preview   | Shows                                                        |
| --------- | ------------------------------------------------------------ |
| (none)    | Final FRCA only (the menu has no Remove)                     |
| `added`   | FFICM Final just added: "New" badge and the Exam added toast |
| `error`   | Couldn't load, with Try again and an error reference         |
| `loading` | Skeletons (also the route's `loading.tsx`)                   |

The detail page takes `?preview=loading` for its skeleton. Unknown exam ids show the
in-shell Page not found.

## Open questions from the design

- The phone list top bar shows a More (···) button with no frame for what it opens; it is
  left out.
- On phones, FFICM Final's card shows "Find partners" instead of Open when it has no
  partners; the list keeps Open everywhere until that behaviour is confirmed.
- The phone subject bars have no stated meaning; they show each subject's sessions against
  the most-practised subject (no scores).
- "Request an exam" (and "Request it" on phones) opens the
  [Exam directory's request popup](exam-directory.md#request-an-exam), starting on Medical and
  the home country. Nothing is sent yet; it confirms with "Request sent".
