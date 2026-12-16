# Onboarding & profile set-up

Design `11 · Onboarding & Profile Setup`. Code: `src/features/onboarding`, routes under
`src/app/onboarding`. Backend contract: [requirements](../api-integration/candidate-onboarding-requirements.md).

## Routes

| Route                          | Screen                                                  |
| ------------------------------ | ------------------------------------------------------- |
| `/onboarding`                  | Entry: Welcome on a first visit, Welcome back otherwise |
| `/onboarding/<step>`           | One of the eight steps (`lib/steps.ts`)                 |
| `/onboarding/finding-partners` | Matching in progress                                    |
| `/onboarding/all-set`          | Matches (or No matches yet) and the optional photo      |

## Layout

`OnboardingShell` (the route layout) persists across steps:

- **Desktop (1024px+):** a 360px brand sidebar with the step tracker and profile
  completion, and the step under "Step X of 8".
- **Tablet:** a brand band on top of the card.
- **Phones:** a full-width band with the actions pinned to the bottom.

Every step renders inside `StepFrame`: title, content, Back, Skip and the primary button,
with "Saving…" and "Try again".

The steps, in order: Welcome, Location, Profession, Your exam, Study days ("When are you
available to study?", route `/onboarding/exam-days`), Subjects & weak areas, Study style,
Visibility. Study days follows the exam it belongs to.

## Rules

- **Onboarding is required:** until `candidate.onboardingCompleted` is true, every page
  under the app shell (`src/app/(candidate)`) leads to `/onboarding`, which resumes
  where the candidate stopped (Welcome on a first visit, Welcome back otherwise). That holds
  however the page is opened: a typed URL, a bookmark, an email link or Back.
  `OnboardingRequired` (in the candidate layout, inside `SessionGate`) shows nothing while
  it leaves, uses `router.replace` so Back doesn't loop, and remembers the page they wanted
  (`lib/return-path.ts`, this tab only, with the candidate's id). Log in with `?next=`
  remembers it the same way. Once Finding your study partners marks onboarding finished
  (`markOnboardingCompleted`), the app opens with no reload, and All set's action (and
  Skip) reads Continue and goes to that page when it is a safe path (`safeNextPath`),
  otherwise Home.
- **Open during onboarding** (`isOpenDuringOnboarding` in `lib/required-onboarding.ts`):
  Help & support (`/help` and below) and the account settings: `/settings` itself,
  Personal information, Security, Connected accounts, Account standing, Your data, Delete
  account (delete or deactivate) and Terms & privacy. Outside the shell, `(auth)` pages
  (Verify email included) and onboarding are never affected. Logging out is always there:
  from the avatar menu on those pages, and from Save & exit.
- **Email verified note (Welcome):** a first visit to Welcome opens with a small success
  note, "Your email … is verified", plus "Signed in with Google" or "Signed in with
  Apple" when the candidate just used one. Shown only for a verified email, only on
  Welcome and only until Welcome is done or the note is dismissed (remembered on the
  device by candidate id). The session doesn't say how the candidate signed in, so
  `useSso` passes the provider to `setSession`; the session store keeps it for this tab
  (sessionStorage, with the candidate id) so a reload still knows, and forgets it when the
  session ends.
- **Required steps:** Location and Your exam (marked "Required"). Opening any later step
  before they're answered, by its address or otherwise, goes to the first one missing
  (`blockingStep` in `lib/steps.ts`). Finding partners does the same.
- **After set-up:** the steps send a finished candidate to All set, except a step opened
  from there with `?from=setup` to change one answer.
- **Nothing is chosen for the candidate:** no country, study language, session length or
  partner level is preselected; the profile only holds answers they gave. Continue asks
  for what is missing; Skip leaves the step for later.
- **Study days:** Continue with no days asks "Skip study days?", the same as Skip.
- **Save & exit:** saves the open step when it is complete enough to save (each step
  registers its answer with `useExitDraft`), then logs out ("Save & log out"): the app
  stays closed until set-up is finished, and logging in again resumes where they stopped.
  If that save fails, the popup offers Try again or Log out without saving; if logging out
  fails, it says why. The Home welcome popup waits until set-up is finished.
- **Start again (Welcome back):** a link under the saved summary, not the Back button,
  and it asks before clearing every answer.

## Step notes

- **Location:** one country, from nine tiles or "Other country" (a search of all 195;
  a popup on tablet and desktop, a full screen on phones). A country found by search joins
  the tiles, chosen, with "Country set to …". The region or state then sets the timezone.
- **Profession:** Category first (Medical, Tech, Art, Law, Business & finance, …), then a
  profession from that category with search. "Can't find your profession? Request it"
  under the fields opens a request popup (also offered when a search finds nothing). A
  saved profession brings back its category; a new category clears the profession.
- **Your exam:** one exam, the main one (the API takes at most one). The exams listed for
  the candidate's countries open with a search row and at most 50 at a time ("Type to find
  N more exams"); a search with no result offers "Request it" with the typed name, as does
  "Can't find your exam? Request it" under the fields. Then an optional month. More exams
  are added later in My exams (up to 1000). An account that already has more keeps them:
  the step shows and saves only the main one ("Your other 2 exams are in My exams…"), and
  the backend keeps the others when the step is saved again.
- **Study style:** a study language (up to three), then 30, 45, 60, 90 min or Custom. Custom opens a centred popup
  for 5 to 180 whole minutes; once set, "Custom: 75 minutes · Change" shows under the
  control. Cancelling a first custom length keeps the previous length.

## Motion

- **Steps:** Continue slides the next step in from the right, Back from the left (React
  view transitions with `nav-forward` / `nav-back`). The shell and the action bar stay
  still.
- **Shell:** the tracker, step bars and completion bar ease to their new values.
- **Content:** each step's parts rise in 40ms apart.
- **Reduced motion:** keeps the fades and drops the movement.

The tokens and utilities are described in `src/app/globals.css` (motion section).

## Development mock

With `NEXT_PUBLIC_AUTH_MOCK=true` the mock in `api/mock-onboarding-api.ts` serves the
catalogues and keeps answers in memory for the page session, so reloading the page starts
again from Location (the step guard sends you there). To try the failure states:

- Typing a subject containing "fail" makes saving fail once.
- An exam other than Final FRCA or USMLE Step 2 CK finds no partners. Final FRCA also
  suggests Hannah Lewis on Primary FRCA, a related exam: "All set" then says "…preparing for
  Final FRCA or a related exam…" and her row reads "Related exam: Primary FRCA
  (Anaesthetics)" (`matchKind`, `examName`, `categoryName` on each suggestion; an older API
  reads as exact).
- Saving more than one exam (or more than 5 requested ones) is refused, like the API.
- Photos over 5 MB are refused.
- The seeded account (daniel.ubani@nhs.net / Password123, or Google, which signs in the same
  account) has onboarding still to do: any app page leads to onboarding, and Google shows
  "Signed in with Google" on Welcome.

## Flags

`public/flags` holds a flag for each of the 195 countries:

- **The 22 countries shown in the design:** exported from the design file.
- **The rest:** from the `flag-icons` set (MIT, `public/flags/LICENSE-flag-icons.txt`).

Each is a WebP image of 78px or more across (3× the largest size a flag is shown at, 26×18
including its bleed), about 1 KB each, 176 KB for all 195. They were made from the vector
flags, which are in the git history (before this change), with `sharp`: rendered at 300 dpi,
resized to cover 78×54 and saved as WebP at quality 90. The vectors themselves were up to
181 KB each, because of detailed coats of arms nobody can see at this size.
