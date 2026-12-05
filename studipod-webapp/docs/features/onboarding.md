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

## Step notes

- **Where you are:** one country, from nine tiles or "Other country" (a search of all 195;
  a popup on tablet and desktop, a full screen on phones). A country found by search joins
  the tiles, chosen, with "Country set to …". The region or state then sets the timezone.
- **Profession:** Category first (Medical, Tech, Art, Law, Business & finance, …), then a
  profession from that category with search and "Request it". A saved profession brings
  back its category; a new category clears the profession.
- **Study style:** 30, 45, 60, 90 min or Custom. Custom opens a popup (a sheet on phones)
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
catalogues and keeps answers in memory for the page session. To try the failure states:

- Typing a subject containing "fail" makes saving fail once.
- An exam other than Final FRCA or USMLE Step 2 CK finds no partners.
- Photos over 5 MB are refused.

## Flags

`public/flags` holds a flag for each of the 195 countries:

- **The 22 countries shown in the design:** exported from the design file.
- **The rest:** from the `flag-icons` set (MIT, `public/flags/LICENSE-flag-icons.txt`).

Each is a WebP image of 78px or more across (3× the largest size a flag is shown at, 26×18
including its bleed), about 1 KB each, 176 KB for all 195. They were made from the vector
flags, which are in the git history (before this change), with `sharp`: rendered at 300 dpi,
resized to cover 78×54 and saved as WebP at quality 90. The vectors themselves were up to
181 KB each, because of detailed coats of arms nobody can see at this size.
