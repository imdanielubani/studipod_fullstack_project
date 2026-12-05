# Home dashboard

What a candidate sees after logging in: their next session, who to practise with, study
groups and their profile. Route `/home`, inside the [app shell](app-shell.md). Code in
`src/features/dashboard`.

**UI only.** Every number, session, partner and group is sample data from
`lib/sample-home.ts`; only the candidate's first name and email-verified flag come from the
session. Nothing is sent anywhere: Connect, Join and Request change the screen only.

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

- **Welcome band**: greeting by time of day, exam countdown, Find a partner and Book a
  session, then this week's four tiles. A new candidate is welcomed instead ("Find a partner
  to book your first practice session") and the tiles read 0 with what's missing ("None
  booked yet", "No practice yet", …).
- **Your next session**: only the next one. Join stays locked until 10 minutes before the
  start, then becomes the primary "Join now" with a countdown. Times use the device clock, so
  they read in the viewer's timezone.
- **Recommended partners**: three cards with "why you match". Connect opens a centred popup
  with an editable message; Send request swaps the button to "Request sent" and
  shows a toast. With no suggestions yet: "No partner suggestions yet" and Browse partners.
- **Profile completion**: ring and the missing item (tablet and desktop).
- **Study groups**: Join for open groups, Request for private ones. With none for the exam
  yet: "No study groups yet" and Browse groups.

## New-candidate intro

The first time a candidate opens Home after onboarding, a welcome popup explains the three things
StudiPod does (find a partner, book sessions, stay in touch) with **Skip for now** and
**Take a quick tour**. The tour lights up Find partners, Sessions and Messages in turn (in
the sidebar, or the tab bar on phones) with a small card beside each: step dots, Skip tour,
Back and Next, then Done. Escape skips.

Skipping or finishing at any point is saved to the account (`homeIntroSeen` on the session's
candidate, set by `POST onboarding/home-intro/seen`), so it shows once per account, not once
per device. It hides at once on this device; the save is retried twice, and if it still fails
the intro shows again next time rather than being lost silently. `?preview=intro` always
shows it and saves nothing; `?preview=tour` replays it over the usual Home (Help & support ›
"Take the tour again"). The welcome is a
centred card on every size, phones included.

## States

All states from the design can be reviewed with `?preview=`:

| Preview   | Shows                                                          |
| --------- | -------------------------------------------------------------- |
| (none)    | Default                                                        |
| `soon`    | Next session starts in 8 minutes: Join now                     |
| `new`     | New candidate: zero tiles, empty next session, six groups      |
| `empty`   | New candidate with no partner suggestions or groups yet        |
| `intro`   | New candidate's first visit: welcome popup and the tour        |
| `tour`    | The usual Home with the intro replayed (nothing is saved)      |
| `error`   | Sessions failed to load: error inside that card with Try again |
| `loading` | Skeletons (also the route's `loading.tsx`)                     |

Email not verified needs no preview: when the session says the email isn't verified, the
shell shows its banner and Book a session is disabled.

## Open questions from the design

- "Replay it any time from Help & support": there is no Help & support page yet, so replay
  isn't wired.

- Weekly session goal is set by the candidate (shown as 4).
- Free-plan video minutes are a placeholder (60).
- The overview mentions a My plans card on phones, but no phone frame shows one; it is left out.
