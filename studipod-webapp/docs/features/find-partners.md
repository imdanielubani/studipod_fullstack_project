# Find partners & matching

Where a candidate finds study partners preparing for the same exam, connects with them,
manages the partners they have and answers requests. Route `/partners`, inside the
[app shell](app-shell.md). Code in `src/features/matching` (`components/`, `api/` and
`lib/`).

**Only real people with the API.** With the API, everything comes from
`GET/POST /partners…`. The development mock (`NEXT_PUBLIC_AUTH_MOCK=true`) has a few
made-up people (`api/mock-partner-people.ts`: five candidates on Final FRCA and Primary FRCA
and one partner, Chidi Obi, who also prepares for MRCP Part 1) so Discover, Home's
Recommended partners and My partners show something believable; it follows the backend's
rules (partners never in Discover, one request per pair, recommendations ordered by the
minimum score, exact before related) and applies the exam, country and search filters. Its
people include related-exam matches (Amara Eze on EDAIC Part I, Grace Adeyemi on EDAIC Part
II, and Hannah Lewis on Primary FRCA when Final FRCA is chosen), plus Daniel Boateng on a
related exam who keeps to his own exam and so never shows (`api/mock-matching.ts`). Zainab
Bello has sent a request (with a note and two suggested times you're both free for), and
Ifeoma, Hannah and Amara have study times (`api/mock-study-times.ts`: yours are Tue and Thu
evenings and Sat morning, London time); Priya keeps hers private. `?preview=empty` shows
every list empty, the way a new account sees them. Builds without an API report Find
partners as unavailable. The unit tests bring their own people in
`tests/unit/features/matching/fixtures/`.

## Rules from the design

- Discover starts with everyone preparing for any of the candidate's exams ("All my exams"),
  with nothing filtered. Each person appears once, scored on the exam they share that
  matches best. The card's first reason names the exams you share ("Also preparing for Final
  FRCA and Primary FRCA", "… and 2 more" beyond two); there is no separate "Matched on" line,
  so the exam is never said twice. A related match keeps its "Related exam" pill and says
  which of your exams it relates to ("Related to your Final FRCA"). One exam from My exams can
  be picked instead. Best match is the default order. Sharing an exam is enough: everyone on
  it is listed whatever their match score, and their profile opens.
- **Related exams (category matching).** After the people on the same exam come people on
  another exam in the same Exam directory category (the exam's profession group); exams with
  no category only match themselves. Exact matches always come first: with an exam chosen,
  people on it, then people on same-category exams; under All my exams each person once, on
  their best match, exact before category. Someone shows as a related match **only if they
  chose "Everyone on StudiPod"**: "Candidates preparing for my exam" (the default) keeps them
  to people on their own exams, and invite only hides them from everyone. The Everyone
  option says so in onboarding and Settings › Privacy.
  - The card (`matchKind`, `theirExamId`/`theirExamName`, `categoryName`) has a blue
    "Related exam" pill and "Related to your Final FRCA" (the viewer's exam, always shown for
    a related match). `reasons[0]` is the exam line from the API ("Also preparing for Final
    FRCA in Sep 2027", or "Preparing for a related exam: Primary FRCA (Anaesthetics)"), then
    at most one more tick, then the usual time (clock).
  - `examId`/`examName` stay the viewer's own exam: requests send it as `examId`, and the
    backend accepts it when the recipient has that exam or one in the same category. The
    Connect note names both exams for a related match; the popup's details line shows their
    exam.
  - The profile's `exam` (header pill) is their matched exam, with "Related exam" beside it.
    Its `exams` items carry `related` (same category as one of yours, not shared):
    related pills are blue and tagged "Related" (read out as "related to one of your exams").
  - Home's Recommended partners show the same pill and note (`HomePartner.matchKind`).
  - Older APIs without these fields read as exact matches on the viewer's exam
    (`http-partners-api.ts`).
- Home's Recommended partners are suggestions: they ask Discover with `recommended=true`.
  The API puts people at or above the minimum score set in Matching › Configuration first
  and fills the page with the best of the rest, so the card is never empty while someone
  shares an exam; it also leaves out people whose request waits in Requests. That minimum
  never hides anyone from Discover itself. Home asks for 12 and shows the first three it can
  suggest (`recommendedPartners` in `dashboard/lib/home-view.ts`), so an older API that
  still returns partners or received requests can't leave the card short. Home and Discover
  use different query keys and caches.
- **One connection per pair, whatever the exam.** Once two people are partners (they
  connected on one exam), neither appears in the other's Discover on any exam, under All
  my exams or in Home's suggestions, and a new request is refused ("You're already
  partners"). A request you sent shows the person as Requested on every exam. Someone who
  sent you a request isn't listed in Discover or on Home at all: they wait in Requests until
  you accept or decline. A second request on another exam is refused ("already a request between
  you"). Requests and acceptances arrive as notifications: Find partners and Home's card
  load again when one does (`usePartnersRealtime`), so a new partner leaves Discover at once
  rather than when the cache goes stale.
- **Partners see each other's exams.** My partners lists every exam a partner prepares for
  under their name, and a partner's profile has "Chidi's exams": the exams you share are
  ticked and in the brand colour (read out as "you both prepare for it"), related ones blue,
  the others neutral. Months follow their "Show my exam date" choice. For someone who isn't
  a partner the API sends the shared and related exams; the profile lists them once there is
  more than the header's one. A long list (someone may have up to 1000 exams) shows 8 pills
  and grows 8 at a time with "Show more".
- People who aren't listed with nothing filtered: accounts with an unverified email or
  unfinished onboarding, people who chose invite only, anyone blocked either way, people
  with no exam in common and no related exam they let everyone see (exams are one per
  country, so the same name in two countries is two exams; an exam typed with "Request
  it" counts once an administrator adds it) and
  partners (they are in My partners). A pending request never hides anyone. To find out
  why for a real pair, run `npm run matching:explain -- <emailA> <emailB>` in the backend
  (see its `src/modules/matching/README.md`). Builds from before Discover started
  unfiltered (Match my schedule, Near timezone and My country on) need a rebuild.
- Sort: Best match, Online now, Most sessions completed (each person's completed study
  sessions), Newest members. Ties go to the better match.
- "Match my schedule" (off until picked): people who share at least one of the candidate's
  study days and times (day and morning, afternoon or evening), as picked in onboarding or
  on the [Availability](availability.md) page. People who picked no study days are left out
  while it is on. Saving on Availability refreshes Find partners.
- **Anyone sharing one exam is listed.** Someone who shares at least one of the candidate's
  exams is a match, whichever it is; filtering by exam X lists everyone on X. The primary
  exam is the onboarding exam (first in My exams, which marks it "Primary exam"; it can't be
  changed). Order (set by the API):
  - **Best match**: more shared exams first, then the primary exam shared, then the score.
  - **Online now**, **Most sessions**, **Newest**: that order first, then the same exam
    order, then the score.
  - Related-exam matches always come after every shared-exam match, whatever the sort.
  - Home and onboarding suggestions: the same exam order, then the minimum score, then the
    score.
  - The development mock orders the same way (`orderMatches` in `api/mock-matching.ts`).
- **Every shared exam is named.** Cards carry `sharedExams` (`{id, name, primary}`, the
  candidate's order) and `sharedCount`, and the exam reason reads "Also preparing for Final
  FRCA and Primary FRCA", or "… Final FRCA, Primary FRCA and 2 more" beyond two. The exam a
  request names (`examId`) is the primary exam when shared, otherwise the best shared one.
  Onboarding's suggestions show the same line (`sharedExamsLine` in
  `matching/lib/shared-exams.ts`). An older API sends none: `sharedExams: []`, `sharedCount:
0`.
- **Online and offline** (the dot, the status, the profile and the "Online now" order)
  follow Messages: they show only when both people share their online status (Settings ›
  Privacy). Discover cards, the profile popup, Home's Recommended partners, My partners and
  both request lists show:
  - online: a filled green dot and "Online";
  - offline: a hollow grey ring and "Last seen 2 min ago" / "Last seen today at 13:00" /
    "Last seen yesterday at 09:15" / "Last seen on Fri" / "Last seen on 4 Nov" (the
    Messages wording, `lastSeenOf` in `lib/presence/presence-status.ts`), or "Offline" when
    the time isn't known;
  - nothing at all when either of them hides it (`presenceVisible: false`).
    The dot is decorative; screen readers hear "Ifeoma Nwosu is offline, last seen today at
    13:00" (never colour alone). "Last seen" text refreshes every minute (`useMinuteNow`) and
    the status itself refreshes with the list. The API sends `isOnline`, `lastSeenAt` (ISO or
    null) and `presenceVisible` on every person; an older API reads as hidden
    (`partnerPresence` in `matching/lib/partner-presence.ts`). Someone who hides theirs is
    never shown online and sorts as offline; turning yours off hides everyone else's from you
    too. The dot fades and pops in; reduced motion shows it at once.
- Matching is by exam. Everyone listed shares at least one exam with the candidate, and the
  score uses exam (and exam month), availability overlap, subjects, weak areas and timezone
  (weights 25, 25, 20, 20 and 10 by default, set in Matching › Configuration). The profile
  shows each one under "Why you match". Profession and educational level are never part of
  the score, the reasons or the filters: they show on cards and profiles only as who someone
  is (when they share them). An older API's `profession` factor is dropped when read.
- Requests expire after 7 days. Declining and removing are private. Blocking is private from
  the other person (they aren't told), but the StudiPod team is let know so they can check for
  problems: each block reaches admin Moderation, never naming who blocked.
- Messaging from Find partners unlocks once connected. A profile shows Message only to a
  partner ("Connected since…", Message and Book a session); anyone else gets Connect,
  Request sent or Reply to request, and no note about messaging.
- Blocking hides both people from each other and cancels upcoming sessions.
- Free accounts have a weekly request limit (5, an example number until pricing is set).
- Connect stays disabled until the email address is verified, and nobody else sees the
  candidate in Discover until then: the banner says so.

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
choosing; N counts the draft with the search and order in use. Filters: exam, Match my
schedule, timezone (Any, ± 2 hours, Same), language and country. The
search matches names, cities and subjects; the count line is announced when it changes.
Show more adds six cards.

- **Starting point and Reset.** Nothing is filtered until the candidate picks a filter:
  exam "All my exams", schedule off, timezone Any, any language and all countries. "Filters · 0" and no chips. There are no admin defaults any more. Reset
  goes back to exactly this and is off while the filters are already there and nothing is
  searched. "All my exams" sends no `examId`.
- **Exam.** "All my exams" first, then each exam in My exams. A chosen exam counts in
  "Filters · N" and shows as a chip on phones; "All my exams" doesn't. With more than 8
  exams (up to 1000) the menu gets a search row and lists at most 50 at a time, with "Type to
  find N more exams" (`LongSelectField`).
- **No exams.** Without any exam in My exams, Discover shows "Add an exam to find partners"
  with Go to My exams, and the filters are turned off with a link to My exams.
- **Country.** One menu: "All countries", then "My country (United Kingdom)" when the
  candidate has a home country, then the other countries. "My country" is sent as
  `country`, never together with `onlyMyCountry`. A chosen country counts in "Filters · N"
  and shows as a chip on phones.
- **Language and Country choices** come from the chosen exam, or all of them (`facets` in the Discover
  response: people passing the schedule and timezone filters, before language,
  country and the search), with how many people each in grey. The chosen value stays in
  the list even when nobody has it right now. Until the first page arrives the overview's
  lists are used.
- **Timezone.** Same and ± N hours compare with the candidate's own offset; people without
  a timezone are left out of both and their cards show no GMT offset. A candidate without
  a timezone sees the range turned off on Any, with "Add your timezone in Settings to use
  this." (link to Settings › Location).
- **No educational level filter.** Discover never filters by educational level or
  profession: `education` is never sent and the overview's retired `educationLevels` is
  ignored.
- **Match my schedule** is turned off for a candidate who picked no study days, with "Add
  your study days in Availability to use this." (link to `/availability`).

When nothing matches, the empty state offers to loosen one thing at a time (clear the
search, other countries, any timezone, any schedule, All my exams) with how many
people each brings back.

Each card: avatar with the status dot, profession, city and timezone (left out when they
gave none), the match pill and their status (Online, Last seen …, Offline, or nothing when
hidden), the exam they matched on (with several exams), why you
match, usual times and Connect (then "Requested"). Connect asks about that exam.

**The whole card opens the profile.** Click or tap anywhere on it, or Enter or Space on the
name. One control does it: the name's button is stretched over the card (`after:absolute
after:inset-0`), so screen readers hear a single "View Ifeoma Nwosu's profile" and there are
no nested buttons. Connect (or Reply) sits above that layer (`relative z-10`) and keeps its
own action. The card shows the focus ring while the name has keyboard focus
(`has-[:focus-visible]`). Home's Recommended partners don't open profiles, so they are
unchanged.

## Popups

All popups are centred on every screen, phones included (the shared `Dialog`). On phones
the partner actions, the "Sort by" choice and the filter pickers (exam, language, country)
are centred popups too, with a close button, rather than bottom sheets. Focus goes back to
the card or row they came from, or to the tab when the row is gone.

| Popup           | Contents                                                                      |
| --------------- | ----------------------------------------------------------------------------- |
| Profile         | See "Profile popup" below                                                     |
| Connect         | Who it goes to, optional suggested times, an optional note, what happens next |
| Request limit   | The weekly allowance, a full meter, what still works, See Plus plans          |
| Partner actions | ⋯ menu on tablet and desktop; a centred popup on phones                       |
| Request actions | The same ⋯ menu on each request (Requests tab)                                |
| Sort by         | Phones: the four orders with a tick on the chosen one                         |
| Remove / Block  | Alert popups; Cancel is focused first                                         |
| Report          | Reason (required), details, "Also block"                                      |

### Profile popup

`components/profile/profile-dialog.tsx`. One popup for Discover, My partners, Requests,
Home and Messages.

- **Header.** A brand gradient band (`bg-brand-glow`) with the close button, the large
  avatar (96px, white ring) with the online dot, then the full name, profession, specialty
  and city, their status (Online / Last seen … / nothing when hidden) and local time.
  Beside it (under it on phones) the compatibility ring with its rating. Under that, the
  exams you both prepare for as highlighted brand pills with a tick ("You both prepare
  for"), or the blue "Related exam" pill for a related match, and "Connected since…" for a
  partner.
- **Section cards**, each with an icon chip: About (person), "Chidi's exams" (book; a
  partner's full list, or more than the shared one), I'm available to study (calendar),
  Subjects, Weak areas, then Why you match (sparkle) and Stats (sessions, attendance,
  reply time, member since, languages, education).
- **Layout.** 1440 and 834: one wide popup (up to 960px) with two columns, the main
  sections on the left and Why you match and Stats in a 300px column. 390: one tall centred
  popup that scrolls inside.
- **Footer** pinned to the bottom (`sticky`), with the main action: Connect, Request sent,
  Reply to request, or Message and Book a session for a partner (Book only when opened from
  your conversation). Non-partners never see Message.
- Motion: the band fades in, the avatar pops, the ring draws itself, the section cards and
  pills enter in a stagger. Reduced motion shows everything at once.

### I'm available to study

The person's study times (`availability` in `GET /partners/candidates/:id`), in the
viewer's time zone (`showTime` in `lib/study-times.ts`):

- "Usual week": a Mon to Sun strip with their days lit, and each lit day's times under it
  ("Tue 18:00 to 21:00"); screen readers hear the times per day.
- "Next times": the next three ("Tue 14 Sept 18:00 to 21:00").
- The month calendar with their days filled (`profile/availability-calendar.tsx`), opening
  on their next study day.
- "Shown in your time. Ifeoma is on London time (GMT+0)." When they gave no time zone the
  times are their own clock ("Shown in Ifeoma's own time.").
- Hidden (they turned off "Show my availability"): "Ifeoma keeps their study times
  private." and nothing else. No times ahead: "Ifeoma hasn't added any study times ahead
  yet." An older API without `availability` falls back to `examDays` (dates only).

"About" is the candidate's "About you" from Settings › Profile (`profession.about` in their
onboarding answers), shown as plain text with its line breaks; the section is left out when
they haven't written one.

## My partners and Requests

My partners: search, count, a row per partner with every exam they prepare for (the shared
ones ticked) and the next, proposed or last session.
Actions: View profile; Schedule a session, which opens a new session with that partner
already invited (`/sessions/new?with=<id>`); Message, which opens your conversation with
them (starting it if there's none yet, with a toast if that fails); Remove connection,
Block, Report. Empty: "No partners yet" with Discover partners.

Requests: received requests with their note and the times they suggested; sent requests
with the times you suggested. Each row has a ⋯ menu, the same component as My partners
(`ActionsMenu` in `my-partners/partner-actions-menu.tsx`; a centred popup on phones):

- received: Accept (the new partner appears at the top of My partners, marked "New
  partner"), Decline, View profile, Block, Report;
- sent: View profile, Withdraw request.

The confirmations, toasts and undo are as before; Block and Report use the same popups as
My partners (blocks are recorded with `source: 'requests'`). Focus goes back to the
request's ⋯, or to the Requests tab when the request is gone.

### Suggested times

In the Connect popup (Discover, Home's Recommended partners, the profile) the sender can
pick up to three of their own study times ("Suggest times", optional). They come from
`GET /partners/candidates/:id/times`: times you're both free come first, marked "You're both
free" (never when the other person keeps their availability private). The request sends
them as `suggestedTimes` (`{date, slot, start, end}`), left out when none are picked. The
recipient sees them on the request in Requests, in their own time zone, with "You're both
free" on the ones that suit both. Times already past are left out. They are not in the
notification or email yet.

## Design states (`?preview=`, development mock only)

`default` has the mock's people. `empty` (nobody, as a new account sees it), `loading`,
`error`, `unverified` (email not verified), `limit` (weekly limit reached), `no-timezone`
and `no-schedule` (those filters turned off) and `no-exams` (the "add an exam" state).
Combine with `?tab=`, for example `/partners?tab=requests&preview=limit`. The old
`no-partners` preview is gone.

## Motion

Cards lift on hover and enter in a stagger; the profile's band fades in and its avatar
pops; tab panels fade in; the tab underline grows;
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
- Names are shown in full (first and last name), here and everywhere else in the app.

## Open questions

- The free plan's weekly request limit (5 is an example).
