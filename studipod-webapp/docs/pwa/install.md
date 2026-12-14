# Install and push invitations

> **Status:** implemented. Code: `src/features/app-prompts`. The app shell shows at most one
> invitation card at the top of the content: **Install StudiPod** or **Turn on
> notifications**. Settings › Notifications keeps Turn on for push at all times.

## Knowing whether StudiPod is installed

`lib/install-state.ts`:

- **Running installed:** `(display-mode: standalone)` (also `fullscreen`, `minimal-ui` and
  `window-controls-overlay`, since the manifest allows `minimal-ui`), or
  `navigator.standalone === true` (iOS Home Screen apps). `useIsRunningInstalled` follows
  a change of display mode.
- **Platform:** iPhone, iPod and iPad from the user agent, plus iPadOS Safari, which reports
  itself as a Mac: a "Macintosh" with more than one touch point is an iPad (real Macs report
  none). Safari is told apart from Chrome, Firefox, Edge and in-app browsers on iOS by their
  own names in the agent (`CriOS`, `FxiOS`, `EdgiOS` and others). Result: `iosSafari`,
  `iosOther` or `other`.
- **Install prompt (Chromium):** `beforeinstallprompt` is captured as soon as the client code
  loads (`InstallPromptCapture`, mounted in `AppProviders` at the app root, also starts the
  listener at module load) so an early event is never missed. The browser's own mini bar is
  stopped (`preventDefault`) and the event kept in a small store; `appinstalled` clears it.
  `promptInstall()` calls `prompt()` from the Install click and reads `userChoice`; a prompt
  can be shown once, so it is forgotten whatever the answer.

## When each card shows

Both need a signed-in candidate who has **finished onboarding**. Neither shows on the
onboarding pages, in an open conversation (`/messages/<id>`, where the composer needs the
room), on pushed phone pages (Search, Notifications), while a popup (`<dialog open>`) is on
screen, while another shell banner applies (offline, a Moderation notice, verify email,
minutes low), or during the **first 30 seconds of the very first visit** on this device.
At most one shows: **install first** when it applies, push otherwise.

### Install StudiPod

| Where                                        | What shows                                                                    |
| -------------------------------------------- | ----------------------------------------------------------------------------- |
| Already installed (or installed this visit)  | Nothing                                                                       |
| Android or desktop Chromium, prompt captured | "Install StudiPod" with Install (shows the browser's prompt) and Not now      |
| Safari on iPhone or iPad (no prompt event)   | Steps: tap Share, then Add to Home Screen, with the icons; Got it and Not now |
| Any other browser (Firefox, iOS Chrome, …)   | Nothing                                                                       |

Not now, Got it, or closing the browser's install prompt hide it for **30 days**; after the
**second** time it stops for good. Accepting shows "StudiPod is installed".

### Turn on notifications

Shows only when push is set up on the API (`GET /notifications/preferences` says available,
with a public key) and this browser's state is **off** (supported, permission not asked, no
subscription). Never when push is on, blocked, unsupported or not set up, and never in
Settings › Notifications (its own Turn on is there).

- **Installed app:** from the first open.
- **Browser tab:** only after a meaningful moment: a confirmed (or past) session in the
  sessions store, which the shell loads on every page, or a conversation (the Messages store
  if loaded, otherwise one look at `GET /messages/conversations`, made only while it could
  change the answer). Once reached, the moment is remembered, so no further check is needed.
- **iPhone or iPad browser tab:** never (web push needs the Home Screen app there); the
  install card's steps say notifications need it.

Turn on calls `turnOnPush` from the click (browsers need a user gesture for the permission
prompt):

| Result                  | What happens                                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `on`                    | "Notifications are on" toast; the card leaves                                                                                     |
| `blocked`               | The card turns into short help on allowing notifications in the site settings, with a link to Settings › Notifications and Got it |
| `dismissed`             | Treated like Not now                                                                                                              |
| `failed`, `unsupported` | "We couldn’t turn on notifications" toast; the card stays                                                                         |

The browser's push state is shared through the query cache
(`notificationsKeys.browserPush`), so Settings › Notifications and the bell's page update
too; the preferences are loaded again after Turn on.

Not now hides it for **14 days**; after the **third** it stops (Settings › Notifications
still has Turn on).

## What is remembered

`localStorage` key `studipod.prompts.<candidate id>` (per device, nothing personal):
`firstSeenAt`, `momentAt`, and for `push` and `install` a Not now `count` and `lastAt`
timestamp. Stored values are validated when read; broken data starts again.

## Copy

- Install: "Install StudiPod" / "Open StudiPod from your home screen and get notifications."
  / Install, Not now.
- iPhone and iPad: "Add StudiPod to your Home Screen" / "On iPhone and iPad, notifications
  only work once StudiPod is on your Home Screen." / "Tap the Share button in Safari." /
  "Choose Add to Home Screen, then open StudiPod from there." / Got it, Not now.
- Push: "Turn on notifications" / "Get told when a partner messages you or a session is about
  to start." / Turn on, Not now.
- Blocked: "Notifications are blocked" / how to allow them in the site settings /
  Notification settings, Got it.

## Design and accessibility

The card uses the shell banner tokens (`bg-info-bg`, `border-info-subtle`; the blocked help
uses the warning colours) and sits in the shell's banner slot at the top of the content, so
on phones it never floats over the tab bar or the Messages composer. Phones stack the
buttons under the text; from 640px they sit at the end of the row. Each card is a
`role="region"` labelled by its title, never takes focus when it appears (and never
focuses a field), and rises in with `animate-enter` and leaves with `animate-leave`
(160ms); with reduced motion both are plain fades. When the blocked help replaces the card,
focus moves to its Got it button so keyboard users are not left on a removed button.
