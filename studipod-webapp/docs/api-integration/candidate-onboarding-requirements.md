# Candidate onboarding: requirements for the backend

**Status:** connected. studipod-backend serves every operation below
(`src/gateway/onboarding`, Swagger tags "Candidate onboarding" and "Catalogue"). Code:
`src/features/onboarding/api/contract.ts` and `http-onboarding-api.ts`.

Onboarding uses the real API at `NEXT_PUBLIC_API_URL`; there is no built-in mock. The
in-memory onboarding API used by unit tests lives in `tests/support/mocks/onboarding/`.

| Operation             | Route (`<API_URL>/…`)                                                | Auth         |
| --------------------- | -------------------------------------------------------------------- | ------------ |
| Get progress          | `GET onboarding`                                                     | Access token |
| Save step             | `PUT onboarding/steps/{step}` (body: the answer; none for `welcome`) | Access token |
| Skip step             | `POST onboarding/steps/{step}/skip`                                  | Access token |
| Restart               | `POST onboarding/restart`                                            | Access token |
| Finish                | `POST onboarding/finish`                                             | Access token |
| Home intro seen       | `POST onboarding/home-intro/seen` (no body, 204)                     | Access token |
| Upload photo          | `PUT onboarding/photo` (multipart, field `photo`)                    | Access token |
| Remove photo          | `DELETE onboarding/photo` (Settings › Profile photo, no body)        | Access token |
| List countries        | `GET catalogue/countries`                                            | None         |
| List regions          | `GET catalogue/countries/{code}/regions`                             | None         |
| Profession categories | `GET catalogue/profession-categories`                                | None         |
| Search professions    | `GET catalogue/professions?query=&category=`                         | None         |
| Get profession        | `GET catalogue/professions/{id}` (404 when unknown)                  | None         |
| Request profession    | `POST catalogue/professions/requests` (202)                          | Access token |
| Education levels      | `GET catalogue/education-levels`                                     | None         |
| List exams            | `GET catalogue/exams?countries=GB,US`                                | None         |
| Request exam          | `POST catalogue/exams/requests` (202)                                | Access token |
| List languages        | `GET catalogue/languages`                                            | None         |

## Flow

Welcome → Location → Profession → Your exam → Exam days → Subjects & weak areas → Study
style → Visibility → Finding partners → All set (or No matches yet) → optional photo.

- Every step is **saved when the candidate presses Continue**. If saving fails, the answers
  stay on screen with "We couldn’t save this step" and Try again.
- **Required:** location (country, region, timezone) and an exam. A candidate whose exam
  isn't listed can request it and continue without choosing one (`requestedExams`). Every
  other step can be skipped. Skipping marks the step done without an answer. A step after
  one of these can't be saved or skipped until it is answered (`ONBOARDING_INCOMPLETE`,
  `meta.missingSteps`).
- **Save & exit** saves the step on screen when it is complete, then logs out (the app stays closed until onboarding is finished); logging in again shows "Welcome back" with the saved answers
  and continues at the first unfinished step. "Start again" clears every answer.

## Operations

| Operation             | Input                                  | Success                                  |
| --------------------- | -------------------------------------- | ---------------------------------------- |
| Get progress          | none                                   | `OnboardingProgress`                     |
| Save step             | step id, the step's answer             | `OnboardingProgress`                     |
| Skip step             | step id                                | `OnboardingProgress`                     |
| Restart               | none                                   | `OnboardingProgress` (empty)             |
| Finish                | none                                   | progress and suggested partners (0 to n) |
| List countries        | none                                   | 195 countries (ISO alpha-2, name)        |
| List regions          | country                                | `region` or `state` list with timezones  |
| Profession categories | none                                   | categories in order (Medical, Tech, …)   |
| Search professions    | query, category (optional)             | professions with their category          |
| Get profession        | profession id                          | name and category (restores the answer)  |
| Request profession    | name                                   | none                                     |
| Education levels      | none                                   | levels with optional hint and short name |
| List exams            | the candidate's countries              | exams per country                        |
| Request exam          | country, exam name, details (optional) | none                                     |
| List languages        | none                                   | languages                                |
| Upload photo          | JPG or PNG, up to 5 MB                 | `OnboardingProgress` (`hasPhoto`)        |
| Remove photo          | none                                   | `OnboardingProgress` (`hasPhoto` false)  |

`OnboardingProgress` also has `photoUrl`, the candidate's own photo (null without one), which
the app shell, Settings and the Settings menu show.

`OnboardingProgress` carries the current step, the completed steps, every saved answer, a
**server-formatted summary per step** for the sidebar ("United Kingdom · London",
"Final FRCA · Sep 2027", "6 subjects · 2 hardest", "15–16 Sep 2027") and the **completion
percentage**.

Photo errors the screens handle: `PHOTO_TOO_LARGE`, `PHOTO_UNSUPPORTED_TYPE`. Other errors
use the standard envelope; no connection and 5xx responses keep the answers on screen.

## Answers

| Step                  | Answer                                                                                                                                                                                                                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where you are         | the one country the candidate lives in (sent as `countries: [code]` and `homeCountry`), region id, IANA timezone                                                                                                                                                                                                                            |
| Profession            | profession id, education level id (both optional); the category is chosen first on screen and comes from the profession. Settings › Profile also sends `about` ("About you": plain text, trimmed, up to 300 characters, HTML tags and entities refused; null clears it). The onboarding step leaves `about` out, which keeps the saved text |
| Your exam             | one exam, the main one, `{ examId, month "YYYY-MM" or null }`; or none, with `requestedExams` (up to 5), when the exam is not listed. Exams added later in My exams (up to 1000) are kept when the step is saved again                                                                                                                      |
| Subjects & weak areas | free-text subjects and weak areas (independent lists)                                                                                                                                                                                                                                                                                       |
| Study style           | languages (first is main), session length 30/45/60/90 or a custom 5 to 180 minutes, partner level similar or any                                                                                                                                                                                                                            |
| Exam days             | days `{ date, slot morning/afternoon/evening, start, end }`; times are the candidate's own, inside that part of the day                                                                                                                                                                                                                     |
| Visibility            | same-exam (default), everyone or invite-only; show profession, level, exam date                                                                                                                                                                                                                                                             |

## Decisions agreed with the backend

1. **Completion weights:** Welcome 10, Location 15, Profession 15, Exam 15, Subjects 10,
   Study style 10, Exam days 10, Visibility 5, photo 10. Skipped steps add nothing.
2. **Catalogues:** served by the backend with the same IDs as the mock. Countries without a
   detailed region list are one region (`all`) with the country's time zone, or a choice of
   zones where it has several. Requests for missing professions and exams are stored for
   review.
3. **Summaries:** formatted by the backend (en-GB), the same wording as the mock.
4. **Matching:** Finish suggests finished, active candidates who share the exam and are
   not invite-only, then people on a related exam (same category) who chose "Everyone on
   StudiPod"; each suggestion has `matchKind` (`exact` or `category`), `examName` (their
   exam) and `categoryName`; first-version score (shared exam 60, same exam month +15, shared
   language +10, an exam day on the same date +10, same country +5, at most 99).
5. **Onboarding status:** Finish sets the account's `onboardingCompleted`; Start again clears
   it. Where you are and Your exam cannot be skipped and Finish requires them
   (`ONBOARDING_INCOMPLETE`, `meta.missingSteps`).
6. **Home intro:** the session's candidate has `homeIntroSeen`. While it is false, Home shows
   the welcome and tour once; skipping or finishing calls Home intro seen, which sets it for
   the account on every device. Repeating it changes nothing and Start again keeps it.
   Accounts that had finished onboarding before the field existed count as seen.

Other errors: `ONBOARDING_INVALID_ANSWER` (422, `details[0]` names the field) for answers
not in the catalogue; `PHOTO_TOO_SMALL` (422) for photos under 128 × 128 pixels.
