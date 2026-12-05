# Exam directory

Where a candidate browses the exams StudiPod lists, opens an exam's details, adds it to My
exams, or requests an exam that isn't listed. Routes `/exams` and `/exams/[examId]`, inside
the [app shell](app-shell.md). Code in `src/features/examinations/components/directory` and
`lib/directory-exams.ts`.

**UI only.** The catalogue, candidate counts and "In My exams" are sample data. Adding,
removing and requesting change the screen only and show their toasts; nothing is sent.
Which exams are in My exams is kept in memory (`lib/my-exam-ids.ts`) so the list and an
exam's page agree; a reload starts again from the sample account (Final FRCA and FFICM
Final).

## Rules from the design

- Exams are listed by category (Medical, Tech, Art, Law, Business & finance). The filter
  starts on the candidate's own field (Medical).
- Candidates can't create or edit exams: they add one to My exams or request a missing one.
- Exams not in My exams can't be used to find partners; the detail page asks to add first.
- Exams already in My exams show "In My exams" instead of Add.
- Remove from My exams is on the detail page; the last exam can't be removed.

## Browse

Search (name, exam body or summary, as you type), Category and Country menus, a notice and
the grid. The search and filters live in the URL (`/exams?q=MRC&category=all&country=GB`;
defaults are left out) without a navigation, so a link or a reload shows the same list.
The count line above the grid is announced when it changes.

| Width (content) | Grid                                                                  |
| --------------- | --------------------------------------------------------------------- |
| 960px and up    | Three columns                                                         |
| 560px and up    | Two columns                                                           |
| Phones          | One column; title in the Back bar; no notice; "Can’t find your exam?" |

Add to My exams turns the button into the "In My exams" pill, confirms with a toast and
keeps focus in the card (on View details).

## Exam detail

Back link, the exam with its body and country, three figures, About this exam, What it
covers (syllabus subjects) and Study partners.

- **Not added**: candidates preparing, how many are in the candidate's timezone, usual exam
  months; Add to My exams in the header and in Study partners.
- **In My exams**: candidates preparing, the candidate's exam day and partners; Go to My
  exams, Find partners for the exam, and Remove from My exams (asks first; never for the
  last exam). An exam added here has no exam day yet ("Not set yet").
- "Something wrong with this exam? Tell us" opens Help & support.

## Request an exam

One popup (`components/request-exam-dialog.tsx`) wherever an exam can be requested: here,
My exams and onboarding's exam step. Popup on tablet and desktop, sheet on phones:
Category and Exam name (required, 2–120 characters), plus "Anything else?" on tablet and
desktop. There's no Country field: the request carries the Country filter, or the home
country, without asking. Sending closes it and shows "Request sent".

- **Exam directory**: prefilled from the current Category filter (or Medical) and the
  search. Nothing is sent yet.
- **My exams**: starts on Medical. Nothing is sent yet.
- **Onboarding**: sends to the onboarding request endpoint with the home country from
  Step 2. There's no Category, because the profession chosen in Step 1 already
  gives the field and the endpoint takes none. Its description, footnote and toast use
  onboarding's own wording ("Exam request sent"). While sending it shows "Sending…"; if
  sending fails it stays open with "We couldn’t send your request".

## States

| Preview / URL                 | Shows                                                     |
| ----------------------------- | --------------------------------------------------------- |
| `/exams`                      | Ten medical exams; Final FRCA and FFICM Final in My exams |
| `?q=MRC`                      | Search results                                            |
| `?q=MRCEM`                    | No results, with Request an exam                          |
| `?category=tech`              | A category with no exams yet, with Request an exam        |
| `?preview=added`              | Primary FRCA just added, with the toast                   |
| `?preview=loading`            | Card skeletons (also the route's `loading.tsx`)           |
| `?preview=error`              | Couldn’t load the directory, with Try again               |
| `/exams/[id]?preview=loading` | Detail skeleton                                           |

Unknown exam ids show the in-shell Page not found.

## Open questions from the design

- Which countries' exams are listed at launch for each profession?
- Can candidates see the status of their requests (pending, added, declined)?
- Is the number of candidates preparing shown to everyone or only to signed-in users?
- The phone top bar shows a More (···) button with no frame for what it opens; it is left
  out. Phones reach Request an exam from "Can’t find your exam?" under the list and from
  the empty states.
- My exams still shows its own sample list; it will follow the directory once both read
  the candidate's exams from the backend.
