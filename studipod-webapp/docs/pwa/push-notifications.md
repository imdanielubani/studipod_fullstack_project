# Push notifications (readiness)

> **Status:** implemented. Settings › Notifications has "Turn on" for push in this browser:
> it asks for permission only after that click, subscribes with the public key from
> `GET /notifications/preferences` and sends the subscription to
> `POST /notifications/push-subscriptions` (`src/features/notifications/lib/web-push.ts`).
> `sw.ts` shows each push (`{ title, body, href, tag? }`, title cut to 50 and body to 120
> characters) and opens its `href` on click, only when it is a path on this site. The worker is
> registered in production builds, and in development only with `pnpm dev:pwa`; plain
> `pnpm dev` reports push as not available in this browser. `pushsubscriptionchange` is not handled in the worker (it holds no access
> token): the Settings page sends this browser's current subscription to the API again on
> every visit instead.
>
> **Asking in the app:** besides Settings, the app shell shows a "Turn on notifications"
> card at the right moment (installed app: first open; browser tab: after the first
> conversation or booked session; never in an iPhone or iPad tab, where the install card
> explains the Home Screen step). Rules, results and snoozing are in [Install and push
> invitations](install.md). The browser's push state is shared through the query cache, so
> Settings, the bell's page and the card always agree.

## Backend side (already planned)

The backend sends browser push with the standard **Web Push protocol and VAPID keys**
(`web-push`), from a `push` queue that removes dead subscriptions on `404`/`410`. Firebase
Cloud Messaging is reserved for future native apps. The VAPID private key exists only in
the backend.

## Webapp flow to implement (notifications feature)

1. **Ask at the right moment.** Request permission only after a user action that explains
   the value (for example "Remind me before my session"), never on page load. Browsers
   (Safari in particular) block prompts that are not triggered by a user gesture.
2. Get the **VAPID public key** from the backend (an endpoint or a public build variable;
   decide with the backend; it is public by design).
3. `registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`.
4. Send the subscription (endpoint and keys) to the backend; it stores it per device.
5. Settings page: list devices, unsubscribe (`subscription.unsubscribe()` + backend delete).

## Service worker handlers to add (`sw.ts`)

- `push`: show a notification from the payload. Payloads contain only a title, a short
  non-sensitive body and a relative URL. **No message content, medical information or
  payment details in push payloads** (they are visible on lock screens).
- `notificationclick`: focus an open client or open the URL; validate that the URL is
  same-origin and relative.
- `pushsubscriptionchange`: re-subscribe and update the backend.

## Platform notes

| Platform                                        | Support                                                         |
| ----------------------------------------------- | --------------------------------------------------------------- |
| Android, Windows, macOS (Chrome, Edge, Firefox) | Supported in the browser and installed app                      |
| macOS Safari 16+                                | Supported                                                       |
| iOS / iPadOS 16.4+                              | Only for apps **added to the Home Screen**; not in a Safari tab |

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

The banner also has its own timing: not in the first 30 seconds on a device, and in a
browser tab only after the first conversation or booked session (from the first open in
the installed app). To see it again after Not now, clear `studipod.prompts.<candidate id>`
in this site's local storage.
