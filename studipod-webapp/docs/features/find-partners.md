# Find partners & matching

Where a candidate finds study partners preparing for the same exam, connects with them,
manages the partners they have and answers requests. Route `/partners`, inside the
[app shell](app-shell.md). Code in `src/features/matching` (`components/` and
`lib/sample-partners.ts`).

**UI only.** Candidates, partners, requests and match scores are sample data. Connecting,
accepting, declining, removing, blocking and reporting change the screen only and show
their toasts; nothing is sent. A reload starts again from the sample account.

## Rules from the design

- Discover only shows candidates for the chosen exam, and only exams in My exams can be
  chosen. Best match is the default order.
- Sort: Best match, Online now, Most sessions completed, Newest members.
- "Match my onboarding schedule" is on by default.
- The score uses exam, availability overlap, subjects, weak areas, profession and timezone;
  the profile shows each one under "Why you match".
- Requests expire after 7 days. Declining is private, and so are removing and blocking.
- Messaging unlocks once connected. A connected partner's profile shows "Connected since…"
  with Message and Book a session instead of Connect.
- Blocking hides both people from each other and cancels upcoming sessions.
- Free accounts have a weekly request limit (5, an example number until pricing is set).
- Connect stays disabled until the email address is verified.

## Tabs

Discover · My partners · Requests, with counts. The tab is in the URL (`?tab=partners`,
`?tab=requests`; Discover is the default) without a navigation. Arrow keys, Home and End
move between tabs. Phones show the tabs as a segmented control ("Partners · 4").

On phones the tabs, and on Discover the search, the Filters button and the filter chips,
are pinned under the top bar: scrolling the cards never moves them.

## Discover

| Width                   | Filters                                    | Grid      |
| ----------------------- | ------------------------------------------ | --------- |
| Desktop (1280px and up) | Left column, applied as you change them    | 3 columns |
| Tablet                  | "Filters · 3" opens a panel from the right | 2 columns |
| Phone                   | "Filters · 3" opens a full screen; chips   | 1 column  |

The panel keeps a draft until "Show N candidates", so the list doesn't move while
choosing. Filters: exam, onboarding schedule, timezone (Any, ± 2 hours, Same), educational
level, language, country and "Only my country". The search matches names, cities and
subjects; the count line is announced when it changes. Show more adds six cards.

Each card: avatar with the online dot, profession, city and timezone, match and online
pills, why you match, usual times and Connect (then "Requested"). The name opens the
profile.

## Popups

All popups are centred on every screen, phones included (the shared `Dialog`). On phones
the partner actions, the "Sort by" choice and the filter pickers (exam, language, country)
are centred popups too, with a close button, rather than bottom sheets. Focus goes back to
the card or row they came from, or to the tab when the row is gone.

| Popup           | Contents                                                              |
| --------------- | --------------------------------------------------------------------- |
| Profile         | Stats, about, subjects, weak areas, exam-days calendar, compatibility |
| Connect         | Who it goes to, an optional note written for them, what happens next  |
| Request limit   | The weekly allowance, a full meter, what still works, See Plus plans  |
| Partner actions | ⋯ menu on tablet and desktop; a centred popup on phones               |
| Sort by         | Phones: the four orders with a tick on the chosen one                 |
| Remove / Block  | Alert popups; Cancel is focused first                                 |
| Report          | Reason (required), details, "Also block"                              |

## My partners and Requests

My partners: search, count, a row per partner with the next, proposed or last session.
Actions: View profile, Schedule a session (Sessions), Message (Messages), Remove
connection, Block, Report. Empty: "No partners yet" with Discover partners.

Requests: received requests with their note, View profile, Decline and Accept (the new
partner appears at the top of My partners, marked "New partner"); sent requests can be
withdrawn.

## Design states (`?preview=`)

`loading`, `error`, `empty` (no results, with ways to widen the search), `unverified`
(email not verified), `limit` (weekly limit reached) and `no-partners`. Combine with
`?tab=`, for example `/partners?tab=partners&preview=no-partners`.

## Motion

Cards lift on hover and enter in a stagger; tab panels fade in; the tab underline grows;
count badges pop when they change; the compatibility ring draws itself in; the limit
meter grows; the filter panel slides in from the right (from the bottom on phones). All of
it stops or becomes a plain fade with reduced motion.

## Differences from the design

- The phone profile is a tall centred popup (scrolling inside) rather than a separate
  page, so it works like the other popups.
- Sort is a dropdown on phones too (the design shows a sheet).
- On phones the Filters button sits beside the search as a square button with the count
  badge, so the pinned area stays short on small screens. Its spoken label still says
  "Filters, 3 applied".
- Names are shown in full ("Ifeoma Nwosu"), here and everywhere else in the app.
- The connected profile and the requests use the same sample profile shape as Discover.

## Open questions

- The free plan's weekly request limit (5 is an example).
- Whether "Online now" is shown to everyone or only to partners.
- Whether blocking is reported to the admin team.
