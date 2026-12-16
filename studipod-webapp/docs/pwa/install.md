# Install and push invitations

> **Status:** implemented. Code: `src/features/app-prompts`. The app shell shows the
> invitation cards at the top of the content as soon as they apply, together when both do:
> **Turn on notifications** and **Install StudiPod**. Settings › Notifications keeps Turn on for push at all times.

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
screen, or while offline. Otherwise they show **straight away**, from the very first open,
alongside the other shell banners (a Moderation notice, verify email, minutes low). When both
apply, both show: push first, then install. Each leaves on its own.

### Install StudiPod

| Where                                        | What shows                                                                    |
| -------------------------------------------- | ----------------------------------------------------------------------------- |
| Already installed (or installed this visit)  | Nothing                                                                       |
| Android or desktop Chromium, prompt captured | "Install StudiPod" with Install (shows the browser's prompt) and Not now      |
| Safari on iPhone or iPad (no prompt event)   | Steps: tap Share, then Add to Home Screen, with the icons; Got it and Not now |
| Any other browser (Firefox, iOS Chrome, …)   | Nothing                                                                       |

Not now, Got it, the close (X) button, or closing the browser's install prompt hide it
**until the app is next opened** (no waiting period, no limit). Accepting shows "StudiPod is
installed", and the **Turn on notifications** card shows straight away in the same visit
(even if Not now put it away earlier in this visit) when push is off here.

### Turn on notifications

Shows only when push is set up on the API (`GET /notifications/preferences` says available,
with a public key) and this browser's state is **off** (supported, permission not asked, no
subscription). Never when push is on, blocked, unsupported or not set up, and never in
Settings › Notifications (its own Turn on is there).

**After signing in where notifications are already allowed** (permission `granted`, but log
out removed the subscription), the app turns push back on by itself, without asking
([push notifications](push-notifications.md#signing-in-again)). The card waits until that
has finished (`isRestoringPush`, from `lib/push-restore.ts`), so it never flashes up first;
it only shows if the silent subscribe failed. With permission not asked yet it shows at once,
as before.

- **Installed app:** from the first open.
- **Browser tab:** from the first open too (no conversation or session needed).
- **Just installed in this tab** (Android, desktop): straight away, in the same visit.
- **iPhone or iPad browser tab:** never (web push needs the Home Screen app there); the
  install card's steps say notifications need it.

Turn on calls `turnOnPush` from the click (browsers need a user gesture for the permission
prompt):

| Result                  | What happens                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `on`                    | "Notifications are on" toast; the card leaves                                                                      |
| `blocked`               | The card turns into help with steps for this browser (below), a link to Settings › Notifications, Got it and close |
| `dismissed`             | Treated like Not now                                                                                               |
| `failed`, `unsupported` | "We couldn’t turn on notifications" toast; the card stays                                                          |

The browser's push state is shared through the query cache
(`notificationsKeys.browserPush`), so Settings › Notifications and the bell's page update
too; the preferences are loaded again after Turn on.

Not now or the close (X) button hide it **until the app is next opened**, however often
(Settings › Notifications still has Turn on).

### Blocked help: steps per browser

`blockedHelpPlatformOf` (`lib/blocked-help.ts`) reads the User-Agent only to pick the steps;
each ends with "Then choose Turn on in Settings › Notifications."

| Browser                               | Steps                                                                                            |
| ------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Android Chrome (tab or installed app) | The icon beside the address › Permissions (installed: press and hold the icon › App info); Allow |
| iPhone and iPad (Home Screen app)     | Settings app › Notifications › StudiPod › Allow Notifications                                    |
| Desktop Chrome and Edge               | The icon beside the address › Site settings; Allow, then reload                                  |
| Firefox                               | The icon beside the address; remove Blocked next to Send notifications, then reload              |
| Safari on Mac                         | Safari › Settings › Websites › Notifications (Dock app: System Settings › Notifications); Allow  |
| Anything else                         | The site settings from the icon beside the address, or the app's settings; Allow                 |

## What is remembered

`sessionStorage` key `studipod.prompts.dismissed.<candidate id>`: `{ push, install }`, true
when put away in this visit. A reload keeps it; a new tab, window or launch of the installed
app starts with nothing put away. Nothing personal is stored, and values are validated when
read. The day-based memory older versions kept in `localStorage`
(`studipod.prompts.<candidate id>`) is removed when read.

## Copy

- Install: "Install StudiPod" / "Open StudiPod from your home screen and get notifications."
  / Install, Not now.
- iPhone and iPad: "Add StudiPod to your Home Screen" / "On iPhone and iPad, notifications
  only work once StudiPod is on your Home Screen." / "Tap the Share button in Safari." /
  "Choose Add to Home Screen, then open StudiPod from there." / Got it, Not now.
- Push: "Turn on notifications" / "Get told when a partner messages you or a session is about
  to start." / Turn on, Not now.
- Blocked: "Notifications are blocked" / "Your browser is blocking notifications from
  StudiPod. To allow them:" / the steps for this browser / Notification settings, Got it.
- Every card has a close (X) button named "Close" (described by the card's title).

## Design and accessibility

The card uses the shell banner tokens (`bg-info-bg`, `border-info-subtle`; the blocked help
uses the warning colours) and sits in the shell's banner slot at the top of the content, so
on phones it never floats over the tab bar or the Messages composer. Phones stack the
buttons under the text; from 640px they sit at the end of the row. Each card is a
`role="region"` labelled by its title, never takes focus when it appears (and never
focuses a field), and rises in with `animate-enter` and leaves with `animate-leave`
(160ms); with reduced motion both are plain fades. When the blocked help replaces the card,
focus moves to its Got it button so keyboard users are not left on a removed button. The
close (X) button sits in the top corner (36px target, focus ring), and the card keeps room for
it at 390, 834 and 1440px.
