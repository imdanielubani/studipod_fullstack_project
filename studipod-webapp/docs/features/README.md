# Feature modules

Each product capability has a folder in `src/features`. Implemented so far: `splash`
([splash screen](splash-screen.md)), `authentication` (sign up, log in, Google/Apple, verify
email, forgot and reset password, log out and delete account dialogs; see
[requirements](../api-integration/candidate-authentication-requirements.md)) and
`onboarding` ([onboarding & profile set-up](onboarding.md)) and `app-shell` (the
[signed-in app frame](app-shell.md)) and `dashboard` ([Home](home-dashboard.md), UI on
sample data) and `examinations` ([My examinations](my-examinations.md) and the
[Exam directory](exam-directory.md), UI on sample data) and `matching`
([Find partners](find-partners.md), UI on sample data) and `messaging`
([Messages](messages.md), UI on sample data) and `groups`
([Study groups](groups.md)) and `settings`
([Settings & Help](settings-help.md), UI on sample data) and `availability`
([Availability](availability.md)) and `notifications` ([Notifications](notifications.md))
and `feedback` ([Session feedback](session-feedback.md)).
The other folders are reserved.

## Module layout

```text
src/features/<feature>/
├── api/          keys.ts (query keys), requests.ts (typed calls), queries.ts (hooks)
├── components/   UI used only by this feature
├── hooks/        feature hooks
├── schemas/      Zod schemas for this feature's forms
├── stores/       Zustand store, only if the feature needs shared client state
├── types.ts      feature types not covered by generated API types
└── index.ts      public surface used by routes and other features
```

Create only the subfolders a feature needs.

## Features and backend modules

| Feature folder   | Covers                                               | Backend module(s)                             | Needs connectivity |
| ---------------- | ---------------------------------------------------- | --------------------------------------------- | ------------------ |
| `authentication` | Sign-in, registration, verification, password reset  | `authentication`, `users`                     | Yes                |
| `onboarding`     | First-run profile, examination and preference set-up | `candidates`, `profiles`, `study-preferences` | Yes                |
| `app-shell`      | Sidebar, top bars, tab bar, menus, banners, states   | Aggregates several modules                    | Partly             |
| `dashboard`      | Overview of upcoming sessions, matches, tasks        | Aggregates several modules                    | Yes                |
| `profile`        | Candidate profile and background                     | `candidates`, `profiles`                      | Yes                |
| `examinations`   | My examinations and the Exam directory               | `examinations`                                | Yes                |
| `subjects`       | Subject management                                   | `subjects`                                    | Yes                |
| `matching`       | Discovery, recommendations, partner requests         | `study-preferences`, `matching`               | Yes                |
| `availability`   | Study days and times (Availability page)             | `availability`                                | Yes                |
| `bookings`       | Study session bookings                               | `bookings`, `scheduling`                      | Yes                |
| `calendar`       | Calendar view of sessions                            | `calendar`                                    | Yes                |
| `messaging`      | Messages: conversations, groups' chats, invitations  | `messaging`                                   | Yes (real time)    |
| `conversations`  | Conversation list and state                          | `conversations`                               | Yes (real time)    |
| `groups`         | Study groups: create, join, invite, roles            | `groups`                                      | Yes (real time)    |
| `video-sessions` | LiveKit practice sessions                            | `video-sessions`                              | Yes (real time)    |
| `feedback`       | Post-session feedback                                | `feedback`                                    | Yes                |
| `notifications`  | In-app inbox, push subscription, reminders           | `notifications`, `push-notifications`         | Yes                |
| `resources`      | Study resources                                      | `resources`, `file-storage`                   | Yes                |
| `subscriptions`  | Plans, checkout, billing portal                      | `subscriptions`, `payments`                   | Yes                |
| `settings`       | Account settings, privacy, data, Help & support      | `users`, `notifications`                      | Yes                |

Backend module names come from `studipod-backend/docs/architecture/backend-architecture.md`.
Endpoints are taken from the backend OpenAPI document when each module ships.

## Definition of done for a feature

1. Endpoints confirmed in the OpenAPI document; types generated (`pnpm api:generate`).
2. Loading, empty, error and success states implemented.
3. Messages added to `src/i18n/messages`.
4. Keyboard and screen-reader checked; axe checks pass.
5. Offline behaviour defined (usually: disabled actions plus a clear notice).
6. Unit and integration tests (80% coverage) and a Playwright journey for critical flows.
