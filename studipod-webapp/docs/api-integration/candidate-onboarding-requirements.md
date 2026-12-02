# Candidate onboarding: requirements for the backend

**Status:** the webapp screens are built (design `11 · Onboarding & Profile Setup`). The
backend modules involved (`candidates`, `profiles`, `examinations`, `subjects`,
`study-preferences`, `availability`, `matching`, `file-storage`) have no candidate
endpoints yet, so the webapp defines the **operations** it needs, not HTTP routes. Code:
`src/features/onboarding/api/contract.ts`. Once the routes exist, an HTTP implementation of
`OnboardingApi` replaces the "unavailable" one in `src/features/onboarding/api/index.ts`.

Until then, production builds report onboarding as unavailable, and development uses the
built-in mock (`NEXT_PUBLIC_AUTH_MOCK=true`, shared with the authentication mock).

## Flow

Welcome → Where you are → Profession → Your exam → Subjects & weak areas → Study style →
Exam days → Visibility → Finding partners → All set (or No matches yet) → optional photo.

- Every step is **saved when the candidate presses Continue**. If saving fails, the answers
  stay on screen with "We couldn’t save this step" and Try again.
- **Required:** location (country, region, timezone) and an exam. A candidate whose exam
  isn't listed can request it and continue without choosing one (`requestedExams`). Every
  other step can be skipped. Skipping marks the step done without an answer.
- **Save & exit** leaves at any time; returning shows "Welcome back" with the saved answers
  and continues at the first unfinished step. "Start again" clears every answer.

## Operations

| Operation          | Input                                  | Success                                  |
| ------------------ | -------------------------------------- | ---------------------------------------- |
| Get progress       | none                                   | `OnboardingProgress`                     |
| Save step          | step id, the step's answer             | `OnboardingProgress`                     |
| Skip step          | step id                                | `OnboardingProgress`                     |
| Restart            | none                                   | `OnboardingProgress` (empty)             |
| Finish             | none                                   | progress and suggested partners (0 to n) |
| List countries     | none                                   | 195 countries (ISO alpha-2, name)        |
| List regions       | country                                | `region` or `state` list with timezones  |
| Search professions | query (empty: popular list)            | professions with group                   |
| Request profession | name                                   | none                                     |
| Education levels   | none                                   | levels with optional hint and short name |
| List exams         | the candidate's countries              | exams per country                        |
| Request exam       | country, exam name, details (optional) | none                                     |
| List languages     | none                                   | languages                                |
| Upload photo       | JPG or PNG, up to 5 MB                 | `OnboardingProgress` (`hasPhoto`)        |

`OnboardingProgress` carries the current step, the completed steps, every saved answer, a
**server-formatted summary per step** for the sidebar ("United Kingdom · London",
"Final FRCA · Sep 2027", "6 subjects · 2 hardest", "15–16 Sep 2027") and the **completion
percentage**.

Photo errors the screens handle: `PHOTO_TOO_LARGE`, `PHOTO_UNSUPPORTED_TYPE`. Other errors
use the standard envelope; no connection and 5xx responses keep the answers on screen.

## Answers

| Step                  | Answer                                                                                                                                 |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Where you are         | countries (1+), home country (required when 2+), region id, IANA timezone                                                              |
| Profession            | profession id, education level id (both optional)                                                                                      |
| Your exam             | up to 2 exams `{ examId, month "YYYY-MM" or null }`; the first is primary; or none, with `requestedExams`, when the exam is not listed |
| Subjects & weak areas | free-text subjects and weak areas (independent lists)                                                                                  |
| Study style           | languages (first is main), session length 30/45/60/90, partner level similar or any                                                    |
| Exam days             | days `{ date, slot morning/afternoon/evening, start, end }`; times are the candidate's own, inside that part of the day                |
| Visibility            | same-exam (default), everyone or invite-only; show profession, level, exam date                                                        |

## Decisions to agree with the backend

1. **Completion weights.** The design shows 0, 10, 40, 55, 65, 75, 85 and 90% after each
   step and 100% with a photo. The mock uses Welcome 10, Location 15, Profession 15, Exam 15,
   Subjects 10, Study style 10, Exam days 10, Visibility 5 and Photo 10. The backend owns
   the real formula; the webapp only displays it.
2. **Catalogues.** Countries, regions (with one or more timezones), professions, education
   levels, exams per country and languages are served by the backend, kept up to date by
   StudiPod. Requests for missing professions and exams go to a review queue.
3. **Summaries.** Step summaries are formatted by the backend in the candidate's language.
4. **Matching.** Finish returns suggested partners (name initial, profession, city,
   availability phrase, match percentage). An empty list shows "No matches yet".
5. **Onboarding status on log in.** The session's candidate carries `onboardingCompleted`.
   Log in (email or Google/Apple) sends candidates to `/onboarding` until it is true, then
   to the requested page or Home. Finishing onboarding must set it to true.
