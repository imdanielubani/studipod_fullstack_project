# Notifications

The bell's list and the `/notifications` page, inside the [app shell](app-shell.md), plus
Settings › Notifications. Code in `src/features/notifications` (`api/`, `hooks/`, `lib/`,
`components/`). Push in the browser is described in
[push notifications](../pwa/push-notifications.md).

**Where the data comes from** (`api/index.ts`, the same switch as Sessions):

- **The API** when `NEXT_PUBLIC_API_URL` is set: `api/http-notifications-api.ts`
  (`/v1/notifications`). Every answer is checked with the zod schemas in that file.
- **The mock API** with `NEXT_PUBLIC_AUTH_MOCK=true` (`api/mock-notifications-api.ts`): an
  in-memory feed of example notifications (one of each kind, with full names), which
  supports mark read, delete and clear all.

## Kinds

The API writes each notification's title, body and link; the app only picks the icon and
the filter from its `type` (`lib/notification-kinds.ts`). An unknown type still shows, with
a plain bell.

| Type                         | Shows                                      | Filters       | Link                                       |
| ---------------------------- | ------------------------------------------ | ------------- | ------------------------------------------ |
| `partner.request-received`   | The person who asked, with a person badge  | All, Requests | `/partners?tab=requests`                   |
| `partner.request-accepted`   | The person who accepted, with a tick badge | All           | `/partners?tab=partners`                   |
| `account.announcement`       | StudiPod's megaphone on the brand tile     | All           | `/notifications`                           |
| `session.feedback`           | A sparkle on a warm tile ("Rate session")  | All, Sessions | `/sessions/<id>/feedback`                  |
| `account.finish-setup`       | A person icon on the reminder tile         | All           | `/onboarding/<step>` (where they left off) |
| `exam.countdown`             | A calendar on the reminder tile            | All, Sessions | `/my-exams/<examId>`                       |
| `exam.tomorrow`              | A calendar on the reminder tile            | All, Sessions | `/my-exams/<examId>`                       |
| `account.availability-nudge` | A clock on the reminder tile               | All, Sessions | `/availability`                            |
| `exam.request-added`         | A tick on the brand tile                   | All, Account  | `/my-exams`                                |
| `exam.request-declined`      | An info icon on a neutral tile             | All, Account  | `/exams`                                   |
| `partner.new-on-exam`        | A people search icon on the brand tile     | All           | `/partners`                                |
| `exam.new-in-directory`      | A book on the brand tile                   | All, Account  | `/exams/<examId>` (one exam) or `/exams`   |
| `account.weekly-summary`     | A sparkle on the brand tile                | All, Account  | `/home`                                    |
| `group.removed`              | A leave icon on a neutral tile             | All, Messages | `/groups`                                  |
| `group.made-moderator`       | The groups icon on the brand tile          | All, Messages | `/groups/<groupId>`                        |
| `group.no-longer-moderator`  | The groups icon on a neutral tile          | All, Messages | `/groups/<groupId>`                        |
| `group.made-owner`           | A sparkle on the brand tile                | All, Messages | `/groups/<groupId>`                        |
| `group.deleted`              | A bin on the danger tile                   | All, Messages | `/groups`                                  |
| `group.member-joined`        | The newest member ("and 2 others")         | All, Messages | `/groups/<groupId>`                        |
| `group.mention`              | The person who mentioned you               | All, Messages | `/messages/<conversationId>`               |
| `message.reaction`           | The latest person to react ("and 1 other") | All, Messages | `/messages/<conversationId>`               |
| `session.partner-waiting`    | Your partner, with a video badge           | All, Sessions | `/sessions/<sessionId>`                    |
| `partner.request-expiring`   | The person who asked, with a clock badge   | All, Requests | `/partners?tab=requests`                   |
| `session.*`, `message.*`     | The person, or the kind's icon             | As before     | From the API                               |
| `group.*`, `moderation.*`    | The person, or the kind's icon             | As before     | From the API                               |

Only a received request and an accepted request notify. Declined, withdrawn and expired
partner requests send nothing: declining is private ([Find partners](find-partners.md)).
Announcements are written by the StudiPod team (title up to 50 characters, body up to 120).

Scheduled reminders and digests come from StudiPod, never a person, so they show an icon
tile: finish setting up (about 24 hours and 3 days after sign-up, until onboarding is done),
the exam countdown (30 and 7 days before the exam month starts, and the day before; only the
month is known, so it counts to the 1st and says "this month"), add your study days (2 and 7
days after onboarding with no study days ahead), the answer to an exam request made with
"Request it", new people preparing for your exam (at most weekly), new exams for your home
country (daily) and the weekly summary (Monday morning, skipped when there is nothing new).
The words and timings are set by the StudiPod team; the mock API has one of each.

## Deleting one notification

- Each row has a ⋯ button at its end with **Delete**. With a mouse it shows on hover or
  when the row has keyboard focus (Tab reaches it after the row's link); on touch screens it
  always shows. Tablet and desktop open a small menu; phones open a centred popup.
- On touch screens a **press and hold** on the row opens the same popup, as conversations
  do in Messages (`useLongPress`, 450ms; scrolling cancels it).
- Delete folds the row away at once and shows a toast, "Notification deleted", with
  **Undo**, for about 5 seconds (hovering the toast pauses it). The request
  (`DELETE /v1/notifications/:id`) is only sent when the toast goes: timed out, closed or
  swiped away. Undo unfolds the row where it was, moves focus back to it and sends nothing.
- If the request fails the row comes back with an error toast. A `404
notifications.not_found` (already deleted, perhaps in another tab) counts as deleted.
- Focus moves to the next row (or the one before, or the filters when none is left).
- In the bell panel, **Escape** inside a row's ⋯ menu closes only that menu and puts focus
  back on its ⋯ button; a second Escape closes the panel.
- The waiting deletes live in a small store outside the screens
  (`lib/pending-deletes.ts`), so the bell panel and the page hide the same rows, and the
  delete is still sent after leaving the page.
- **A delete is never lost when the tab goes.** On `pagehide` and on `visibilitychange` to
  hidden (closing the tab, switching away, locking the phone), every delete still in its Undo
  time is sent at once with `fetch(..., { keepalive: true })`, so the request outlives the
  page (`useFlushDeletesOnLeave`, mounted by `NotificationsLive`). It carries the access
  token from memory as every request does; nothing is written to storage. Their Undo toasts
  go, since Undo can't bring them back any more. (The API has no restore, so Undo stays a
  delayed send rather than a delete followed by a restore.)
- **The unread count drops at once.** Deleting an unread notification takes it off the
  bell's count, the Unread tab, the page's summary and the app icon's number straight away
  (`useUnreadCount`: the API's count less unread rows waiting to be deleted). Undo, or a
  failed delete, puts it back.

## Clear all

- **Clear all** sits beside "Mark all as read" in the Notifications page header and in the
  bell panel's header (tablet and desktop; on phones the bell opens the Notifications page).
  Both open the same popup and behave the same; the panel stays open behind the popup and
  shows the empty state afterwards. It is off while there is nothing to clear.
- It opens a popup: "Clear all notifications?", "This removes every notification, read and
  unread. You can’t undo this." with **Cancel** (focused, the safe choice) and a red
  **Clear all**.
- Confirming sends `DELETE /v1/notifications?upTo=<time>`, where the time is the newest
  notification on screen when the popup opened: one that arrives meanwhile is kept. The
  list empties at once and the empty state shows; if the API refuses, the list comes back
  with an error toast. There is no undo.

## Empty state

"You’re all caught up" with "New messages, requests and reminders will show here." under a
bell, on the page and in the panel.

## Other tabs and devices

The `/notifications` socket sends `notification:created`, `notification:read` and
`notification:deleted` (`{ ids, unreadCount }`; `ids` is null after Clear all). A delete
elsewhere removes those rows at once, updates the bell's count and loads the list again.

## While the app is open

- A notification that arrives (`notification:created`) while the tab is visible shows as a
  toast with its title and text and **Open**, which goes to its link
  (`components/notifications-live.tsx`, rules in `lib/popup.ts`). None for a message in the
  conversation already open, or on the Notifications page.
- The unread count is also the number on the installed app's icon (`lib/app-badge.ts`),
  cleared on log out. The service worker sets it from each push too.

Things people do: study group changes (removed, made or no longer a moderator, made the
owner, deleted, and, for owners and moderators, new members), @mentions in group chats,
reactions to your messages, "your partner is waiting" about 2 minutes after a session starts
when your partner is in the room and you aren't, and a reminder the day before a partner
request you haven't answered expires. New members and reactions are grouped: one notice per
group or message each hour, naming the latest person and how many others. Group membership
notices never say who made the change. Joining a session (Join on the session, the Sessions
list or the calendar) tells the API you are in the room (`POST /sessions/:id/room/join`,
`api/room-api.ts` in Sessions; only against the real API, and it never blocks joining). The
mock API has one of each.

## Settings › Notifications

The Push card has **Send a test notification** while push is on in this browser
(`POST /notifications/push-subscriptions/test`); a toast says whether it was sent. See
[push notifications](../pwa/push-notifications.md).

Email and push for each group, in the API's order: Messages (now also mentions and
reactions), **Study groups** (`groups`: invitations, new members, your role, removal and
deletion), Sessions, **Partner requests**
(someone asks to be your partner or accepts your request), Reminders, **News from
StudiPod** (announcements; always shown in the app) and Your account (always sent). Partner
requests and News from StudiPod start with email and push on, and can be changed.

**Updates for you** (`updates`, last): new people on your exam, new exams, the weekly summary
and exam requests. Reminders now also cover finishing set-up, the exam countdown and adding
study days.

## Motion

All motion is short and eases out, and respects reduced motion:

- A deleted row fades and folds its height away (200ms) and unfolds the same way on Undo;
  with reduced motion it goes and comes back at once.
- The ⋯ button fades in on hover or focus (150ms).
- The Clear all popup fades and grows in from 96% and leaves faster; its icon pops in (a
  plain fade with reduced motion).
- The empty state rises in once the last notification has gone.
