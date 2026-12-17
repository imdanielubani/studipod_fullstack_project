# Home dashboard

What a candidate sees after logging in: their next session, who to practise with, study
groups and their profile. Route `/home`, inside the [app shell](app-shell.md). Code in
`src/features/dashboard`.

## Where the data comes from

With an API (or its development mock, `NEXT_PUBLIC_AUTH_MOCK=true`), every card reads the real
thing through the feature that owns it; nothing on Home is made up. Without one (development
and tests), and for every `?preview=` state, Home shows the built-in sample in
`lib/sample-home.ts`. The sample has no partner suggestions (only real people are ever
suggested), so Recommended partners shows its empty card there. The development mock has
made-up Find partners people, so its card is filled.

| Card or figure          | Source                                                                                                                              |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Exam and countdown      | My exams (`GET /me/exams`): the main exam, its next exam day, else its month, else its name                                         |
| Sessions this week      | Home (`GET /home`, `sessionsThisWeek`): booked sessions starting this week, Monday to Monday in their time zone                     |
| Practice time           | Home (`practiceMinutesThisWeek`): minutes of this week's sessions that have ended and that they joined                              |
| Unread conversations    | Messages (`GET /messages/unread`): the same count as the Messages badge                                                             |
| Upcoming sessions, next | Sessions (`GET /sessions`), through the shared sessions store, as on Sessions and Calendar                                          |
| Recommended partners    | Discover, `recommended`: minimum score or above first, best of the rest fill three; never partners                                  |
| Connect                 | `POST /partners/requests` with the message and any suggested times; the weekly limit and refusals are explained as on Find partners |
| Profile completion      | Home (`profile`): onboarding's percentage and what is missing, in step order then the photo                                         |
| Join (next session)     | Opens `/sessions/<id>` and records the room join (`POST /sessions/{id}/room/join`, real API only), as Sessions does                 |
| Rate your session       | Sessions history, through the shared sessions store: the newest completed session with `feedback.status: 'open'` not put away       |
| Study groups            | Groups Discover with `includeJoined=true`: their own groups for their exams first, then open ones, biggest first                    |
| Join (study group)      | `POST /groups/{id}/join`                                                                                                            |

`GET /home` is the only route made for Home; its shape is in the backend's
`src/gateway/README.md`. Each card loads, fails and retries on its own (skeleton, error with
Try again, empty state), so one slow or broken source never blanks the page. While the
sessions first load, the whole page shows its skeleton.

## Layout

Home lays out by the width it actually gets (a container query on the page), not by the
window, so a collapsed or expanded sidebar is handled for free.

| Content width | Layout                                                                          |
| ------------- | ------------------------------------------------------------------------------- |
| 1000px and up | Two columns: next session and partners (fluid), profile and groups (352px)      |
| 880–999px     | One column; tiles four across, quick actions beside the greeting                |
| Below 880px   | One column; tiles 2×2, quick actions under the greeting (tablet)                |
| Phones        | Short labels, one full-width "Find a partner", partner cards scroll, no profile |

## Cards

- **Welcome band**: greeting by time of day, the exam line ("Final FRCA · 15 Sep 2027 · 276
  days to go"; "Final FRCA · Sep 2027" with only a month; "Preparing for Final FRCA" with
  neither), Find a partner and Book a session, then this week's four tiles: sessions booked,
  practice time ("45 min", "1.5 h"), unread conversations and upcoming sessions. A tile at 0
  says what's missing ("None booked yet", "No practice yet", "All caught up"); one that
  failed to load says so with Try again. A new candidate (no sessions, requests or history
  yet) is welcomed instead ("Find a partner to book your first practice session").
- **Your next session**: only the next one. Join stays locked until 10 minutes before the
  start, then becomes the primary "Join now" with a countdown. Times use the device clock, so
  they read in the viewer's timezone. Join now does exactly what Join does on Sessions: it
  opens the session (`/sessions/<id>`), records the room join with the same call
  (`joinSessionRoom`, `POST /sessions/{id}/room/join`; only with the real API, never waited
  for, so a failure never blocks it) and shows the "Video rooms are on their way" notice.
- **Rate your session**: when the most recent completed session still has feedback open, a
  band under the welcome band asks "How was your session with Rahul Patel?" with the subject,
  the date and when feedback closes, Rate session (its feedback page,
  `/sessions/<id>/feedback`) and an X. One session is asked about at a time, the newest
  such session; the prompt goes once the rating is given (the feedback page updates the
  sessions store) or feedback closes. The X hides that session's prompt on this device
  (`localStorage`, `studipod.home.rateDismissed.<session id>`; nothing personal), and the
  next most recent completed session with feedback still open that wasn't put away is asked
  about instead (it enters afresh); with none left the band goes. Full width at every size: one row on tablet and desktop,
  and on phones the text with the X in the corner and a full-width Rate session below. It
  rises in with the page; reduced motion shows it at once. It reads the shared sessions
  store, so it works the same with the API, the development mock and the sample.
- **Recommended partners**: three cards with "why you match" (Discover's reasons: shared
  exam, study days, subjects, weak areas and timezone, never profession; fields a candidate
  hides are left out). Asked with `recommended=true` (12 at a time): people at or
  above the admin minimum score come first and the best of the rest fill the three, so the
  card is empty only when nobody shares an exam. Partners (on any exam) and people whose
  request waits in Requests are never suggested; new requests and acceptances refresh it.
  The development mock has made-up people here. Someone already asked shows "Request sent". Connect opens a
  centred popup with an editable message (up to the note length set on the admin dashboard);
  Send request sends it, swaps the button to "Request sent" and shows a toast. The weekly
  limit opens the same popup as Find partners; an existing request, a recent decline or an
  unverified email are explained in a toast and Connect stays. On a touch screen the popup
  opens without putting the cursor in the message, so the keyboard only appears when they
  tap it. With no suggestions yet (or no exams): "No partner suggestions yet" and Browse
  partners. The suggestions are Discover's unfiltered list over all of the candidate's
  exams; each asks about the exam it matched on (the primary exam when shared). Order:
  every shared-exam match before any related-exam match (same category, people who let
  everyone find them); among shared-exam matches more shared exams first, then the primary
  exam; then the minimum score, then the score. The first reason names every shared exam
  ("Also preparing for Final FRCA and Primary FRCA"). Each card shows the person's status
  next to the match pill, as Find partners does: a filled green dot and "Online", a hollow
  grey ring and "Last seen …" or "Offline", or nothing when either of them hides it
  (`HomePartner.presence`). A related match has a blue "Related exam" pill;
  its first reason names their exam and category, and the Connect note names both exams.
- **Profile completion**: ring, how much is left, and a link to the first missing item
  (tablet and desktop). A missing onboarding step opens that step and returns to setup
  complete; a missing photo opens the photo upload. At 100%: "Your profile is complete."
- **Study groups**: groups for their exams from Groups Discover with `includeJoined=true`. The
  groups they are in come first, invite-only ones included, and offer Open (the group's
  page); then the open groups they could join with Join, each part biggest first (a full
  group says Full). So a group stays listed after joining, also after a reload. A group
  joined here keeps its place (now Open) until the page is left, then moves up with their
  others. Four rows (six for a new candidate). With none for the exam yet: "No study groups
  yet" and Browse groups. Groups › Discover is unchanged: only open groups they aren't in.

## New-candidate intro

Home only opens once onboarding is finished (it is required; see
[Onboarding](onboarding.md#rules)), so it has no "finish setting up" prompt.

The first time a candidate opens Home after onboarding, a welcome popup explains the three things
StudiPod does (find a partner, book sessions, stay in touch) with **Skip for now** and
**Take a quick tour**. The tour lights up Find partners, Sessions and Messages in turn (in
the sidebar, or the tab bar on phones) with a small card beside each: step dots, Skip tour,
Back and Next, then Done. Escape skips.

Skipping or finishing at any point is saved to the account (`homeIntroSeen` on the session's
candidate, set by `POST onboarding/home-intro/seen`), so it shows once per account, not once
per device. It hides at once on this device; the save is retried twice, and if it still fails
the intro shows again next time rather than being lost silently. `?preview=intro` always
shows it and saves nothing. Help & support › "Take the tour again" opens `/home?preview=tour`,
which replays it over the usual Home and saves nothing either. The welcome is a centred card
on every size, phones included.

## States

All states from the design can be reviewed with `?preview=` (on the sample data, whatever
the API):

| Preview   | Shows                                                            |
| --------- | ---------------------------------------------------------------- |
| (none)    | Default                                                          |
| `soon`    | Next session starts in 8 minutes: Join now                       |
| `new`     | New candidate: zero tiles, empty next session, six groups        |
| `empty`   | New candidate with no groups yet (no partner suggestions either) |
| `intro`   | New candidate's first visit: welcome popup and the tour          |
| `tour`    | The usual Home with the intro replayed (nothing is saved)        |
| `error`   | Sessions failed to load: error inside that card with Try again   |
| `loading` | Skeletons (also the route's `loading.tsx`)                       |
| `rate`    | "How was your session with Rahul Patel?" (X hides it, not saved) |

Email not verified needs no preview: when the session says the email isn't verified, the
shell shows its banner and Book a session is disabled.

## Decisions

- No weekly session goal. Nothing stores one and there is no screen to set it, so the
  Sessions tile reads "Booked this week" rather than "goal 4".
- No video minutes. The backend doesn't count them yet, so the sidebar's plan card leaves the
  meter out and the "minutes low" banner never shows, except on the built-in sample.
- Unread counts conversations, like the Messages badge, not single messages.

## Open questions from the design

- The overview mentions a My plans card on phones, but no phone frame shows one; it is left out.
