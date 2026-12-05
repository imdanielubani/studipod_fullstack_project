# Exam directory

Where a candidate browses the exams StudiPod lists, opens an exam's details, adds it to My
exams, or requests an exam that isn't listed. Routes `/exams` and `/exams/[examId]`, inside
the [app shell](app-shell.md). Code in `src/features/examinations/components/directory`,
`lib/directory-filters.ts` and `api/`.

## Backend

Everything comes from studipod-backend (Swagger tags "Exam directory" and "My exams"); every
route needs the candidate's access token.

| Route                              | Used for                                               |
| ---------------------------------- | ------------------------------------------------------ |
| `GET /exams/filters`               | Categories, countries, starting category, home country |
| `GET /exams?q=&category=&country=` | The grid (search is accent-insensitive)                |
| `GET /exams/:id`                   | An exam's page; 404 shows Page not found               |
| `POST /me/exams` `{ examId }`      | Add to My exams (at most 5 exams)                      |
| `DELETE /me/exams/:id`             | Remove from My exams (never the last exam)             |
| `POST /catalogue/exams/requests`   | Request an exam, with its category                     |

Exams, their categories (profession groups), exam body, summary, about, what it covers and
usual months are managed in the admin console (Examination management → Exam catalogue).
Hidden exams aren't listed; a candidate who already has one still sees its page. After
adding or removing, the grid, the exam's page, My exams and the onboarding answers refresh.

With `NEXT_PUBLIC_AUTH_MOCK=true` in development, `api/mock-exams-api.ts` stands in (Final
FRCA and FFICM Final in My exams; requesting an exam named "…fail…" fails).

## Rules from the design

- Exams are listed by category: the profession groups set up by admins. The filter starts
  on the category of the candidate's profession, or All categories when it has none.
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

Typing waits 250ms before searching; the previous list stays (dimmed) while the next one
loads. A category or country in the URL that the directory doesn't offer falls back to the
default.

Add to My exams turns the button into the "In My exams" pill, confirms with a toast and
keeps focus in the card (on View details). If it fails (for example, already preparing for
five exams), an alert above the grid says why.

## Exam detail

Back link, the exam with its body and country, three figures, About this exam, What it
covers (syllabus subjects) and Study partners.

- **Not added**: candidates preparing, how many of them are in or near the candidate's
  timezone (UTC offset within one hour of theirs; "—" without a timezone), usual exam
  months ("All year" for all twelve, "Varies" when not stated); Add to My exams in the
  header and in Study partners.
- **In My exams**: candidates preparing, the candidate's exam day and partners; Go to My
  exams, Find partners for the exam, and Remove from My exams (asks first; never for the
  last exam). The exam day is the candidate's next exam day, else their exam month, else
  "Not set yet". Partners read 0 until sessions and matching are connected.
- Sections an admin hasn't filled in are left out; an exam with no About shows its summary.
- "Something wrong with this exam? Tell us" opens Help & support.

## Request an exam

One popup (`components/request-exam-dialog.tsx`) wherever an exam can be requested: here,
My exams and onboarding's exam step. A centred popup on every screen:
Category and Exam name (required, 2–120 characters), plus "Anything else?" on tablet and
desktop. There's no Country field: the request carries the Country filter, or the home
country, without asking. Sending closes it and shows "Request sent".

- **Exam directory**: prefilled from the current Category filter (or the candidate's
  category) and the search; the category is sent with the request, and admins see it when
  adding the exam.
- **My exams**: starts on the candidate's category, with their home country.
- **Onboarding**: sends to the onboarding request endpoint with the home country from
  Step 2. There's no Category, because the profession chosen in Step 1 already
  gives the field and the endpoint takes none. Its description, footnote and toast use
  onboarding's own wording ("Exam request sent"). While sending it shows "Sending…"; if
  sending fails it stays open with "We couldn’t send your request".

## States

| URL             | Shows                                                      |
| --------------- | ---------------------------------------------------------- |
| `/exams`        | The candidate's category; their exams marked "In My exams" |
| `?q=MRC`        | Search results                                             |
| `?q=MRCEM`      | No results, with Request an exam                           |
| `?category=all` | Every category                                             |
| `?country=GB`   | One country                                                |

Loading shows skeletons (the whole page until the filters arrive, then the grid); a failed
load shows Couldn’t load the directory with Try again. Unknown exam ids show the in-shell
Page not found.

## Open questions from the design

- Which countries' exams are listed at launch for each profession?
- Can candidates see the status of their requests (pending, added, declined)?
- Is the number of candidates preparing shown to everyone or only to signed-in users?
- The phone top bar shows a More (···) button with no frame for what it opens; it is left
  out. Phones reach Request an exam from "Can’t find your exam?" under the list and from
  the empty states.
