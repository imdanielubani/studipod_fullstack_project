# Push notifications

> **Status:** implemented. Settings › Notifications has "Turn on" for push in this browser:
> it asks for permission only after that click, subscribes with the public key from
> `GET /notifications/preferences` and sends the subscription to
> `POST /notifications/push-subscriptions` (`src/features/notifications/lib/web-push.ts`).
> The worker is registered in production builds, and in development only with
> `pnpm dev:pwa`; plain `pnpm dev` reports push as not available in this browser.
>
> **Asking in the app:** besides Settings, the app shell shows a "Turn on notifications"
> card from the first open (installed app and browser tab; never in an iPhone or iPad tab,
> where the install card explains the Home Screen step). Rules and results are in [Install
> and push invitations](install.md). The browser's push state is shared through the query
> cache, so Settings, the bell's page and the card always agree.

## Push follows the sign-in

The API links each subscription to the session that saved it. Ending that session stops
push to that browser: log out, logging out one device or every other device, changing the
password or email, a password reset that logs out everywhere, and an administrator signing
the person out, blocking or closing the account (see the backend's
`src/modules/push-notifications/README.md`).

**Log out** (`useLogOut`, also onboarding's Save & exit) first runs `leaveThisDevice()`
(`lib/leave-device.ts`): the browser drops its subscription (`pushManager.unsubscribe()`)
and `DELETE /notifications/push-subscriptions` removes it while the access token still
works, both at once, and the app icon's number is cleared. It never throws and never waits
more than 3 seconds, so it can't block log out; the API removes it with the session anyway.
After signing in again, push comes back by itself in a browser that allowed StudiPod's
notifications (below); in one that never answered the permission prompt it stays off until
the candidate turns it on.

### Signing in again

Push belongs to **the browser**, not to one candidate. When anyone signs in (password,
Google, Apple, email link, or a restored session when the app opens) in a browser where
`Notification.permission` is `granted`, push is available on the API and the browser has no
subscription (log out removed it), the app subscribes again **without asking** (the browser
already allowed it: there is never a permission prompt) with the API's public key, and sends
it to `POST /notifications/push-subscriptions`, where it is linked to the new session
(`restorePush` in `lib/web-push.ts`, run by `NotificationsLive` as soon as the session
starts).

- So a second candidate who signs in on a shared computer that already allowed StudiPod's
  notifications gets push there too, and **log out removes it again** for each of them.
  Someone who doesn't want push on a shared browser can block StudiPod's notifications in the
  browser's site settings; then nothing is subscribed.
- Permission `default` (never answered): nothing happens and the "Turn on notifications" card
  shows as before. `denied`: nothing happens.
- The card waits until this has finished, so it never flashes up just before push turns
  itself back on (`lib/push-restore.ts`). If the subscribe fails, the card (and Settings)
  offer Turn on as usual.

## Keeping the subscription current

- **Every app start:** `NotificationsLive` (mounted by the app shell) sends this browser's
  current subscription to `POST /notifications/push-subscriptions` 3 seconds after the app
  opens, when permission is granted and a subscription exists, at most every 10 minutes
  (a reload or another tab doesn't send it again). This also links subscriptions saved
  before the API kept the session. It then stores the public key in Cache Storage
  (`studipod-push` › `/__studipod/push-public-key`; public, nothing else) for the worker.
- **`pushsubscriptionchange` in the worker:** when the browser renews or drops the
  subscription, the worker subscribes again with the old subscription's key, or the stored
  one, when the browser didn't give a new subscription. It can't tell the API (it holds no
  token), so it posts `studipod:push-renewed` to open windows, which send it at once, and
  the next app start sends it too.
- **Settings › Notifications** also sends it again on every visit.

## The service worker (`sw.ts`)

Payload, from the API's notification dispatcher: `{ title, body, href, tag, badgeCount?,
actions? }`. The title is cut to 50 and the body to 120 characters; nothing else personal is
in it (it shows on lock screens).

- **`push`:** sets the number on the app icon from `badgeCount` (`setAppBadge`, or
  `clearAppBadge` at 0), then shows the notification, **unless a StudiPod window is focused
  and visible** (`clients.matchAll`): the app shows its own pop-up then, so nobody gets it
  twice. Safari ends subscriptions that receive push without a notification, so in Safari
  (WebKit) it is shown and closed at once instead.
- **Buttons (`actions`):** messages get **Reply** (opens the conversation), a session
  reminder and an open room get **Join** (opens `/sessions/<id>`), partner requests get
  **View**. Only `reply`, `join` and `view` with a path on this site are kept, at most two.
  They only navigate: the worker holds no token and never calls the API.
- **`notificationclick`:** the button's path, else the notification's; only same-site paths
  (`safePath`), anything else opens Notifications. The focused StudiPod window (else any
  open one) is focused and moved there; else a new window opens.

## In the app while it is open

- **Pop-up:** on `notification:created` (realtime, ids only) with the tab visible, the app
  reads the newest 5 notifications, finds the new one and shows a toast with its title and
  text; **Open** goes to its link. None for one already read, a link off this site, a
  message in the conversation already open, or on the Notifications page (it lists it).
- **App icon number:** `setAppBadge` with the unread count (at most 99) whenever the bell's
  count changes (on load, realtime, mark read, delete); cleared at 0 and on log out.

## Send a test notification

Settings › Notifications › Push, while push is on in this browser: **Send a test
notification** calls `POST /notifications/push-subscriptions/test` with this browser's
endpoint ("StudiPod test notification", opens Settings › Notifications; it ignores quiet
hours and rate limits like sign-in). A toast confirms it or explains the failure. When the
API no longer knows this browser, the app sends the subscription again and tries once more.

## Platform notes

| Platform                                        | Support                                                         |
| ----------------------------------------------- | --------------------------------------------------------------- |
| Android, Windows, macOS (Chrome, Edge, Firefox) | Supported in the browser and installed app                      |
| macOS Safari 16+                                | Supported                                                       |
| iOS / iPadOS 16.4+                              | Only for apps **added to the Home Screen**; not in a Safari tab |

Browser limits of the extras:

- **Notification buttons:** Chrome, Edge and Opera on Android and desktop. Safari (macOS,
  iPhone and iPad) and Firefox don't show them; a tap on the notification still opens it.
- **Number on the app icon:** installed apps in Chrome and Edge on desktop; Android
  launchers usually show a dot rather than the number; iPhone and iPad Home Screen apps
  once notifications are allowed (iOS 16.4+). Browser tabs and Firefox have none.
- **Skipping the notification while StudiPod is on screen:** Chrome, Edge and Firefox. In
  Safari it flashes and closes (Safari requires every push to show one).
- **`pushsubscriptionchange`:** Firefox and Chromium fire it; Safari rarely does, so the
  start-up re-send covers it.

In-app notifications (the inbox, delivered over Socket.IO) remain the primary channel; push
is a supplement that candidates opt into.

## Trying push in development

`pnpm dev:pwa` builds `public/sw.js` and starts the development server on port 3100 with
`NEXT_PUBLIC_DEV_SERVICE_WORKER=true`. The app then registers `/sw.js?dev`, which shows
pushes and offers the install and notification banners but never caches code files, so
edits still appear. Plain `pnpm dev` stays without a worker. After editing `sw.ts`, run
`pnpm dev:pwa` again.

Browsers only allow a service worker on `https://` or on `localhost`:

- **This computer:** open `http://localhost:3100`. It works as it is.
- **Phones and tablets:** `http://<computer address>:3100` is not secure, so the browser
  has no service worker and no push there. Open the app through an `https://` address that
  reaches this computer instead, and make the API and realtime addresses https too, or the
  browser blocks them as mixed content.
- **iPhone and iPad:** push only works in the app added to the Home Screen (iOS 16.4 or
  later), also over https.

The banner shows from the first open. After Not now it comes back the next time the app
opens (a new tab or launch); to see it again in the same tab, clear
`studipod.prompts.dismissed.<candidate id>` in this site's session storage.
