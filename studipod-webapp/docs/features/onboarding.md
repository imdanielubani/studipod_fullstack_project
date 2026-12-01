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
