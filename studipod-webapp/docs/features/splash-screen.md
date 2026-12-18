# Splash screen

Design: `09 · Splash Screen` (four desktop and four mobile frames). Code:
`src/features/splash`, rendered by `src/app/page.tsx`.

## When it shows

The splash shows **only when the app opens**, both in a browser tab and in the installed app.

It does not show again while the app stays open in that tab or window:

- Moving between pages never reloads the app, so the splash never appears on a page change.
- A reload, or a link typed into the same tab, shows the **app icon** on the same brand-dark
  background while `POST /auth/refresh` restores the session: the icon springs in (80% to
  100%) after an 80ms pause, so a fast restore never flashes, then breathes gently with a
  soft ring spreading behind it until the page is ready. Reduced motion: the icon only
  fades in. The splash still steps in if the connection is slow or missing, so those
  states stay reachable.
- Before the page is interactive, the server cannot tell an open from a reload, so the first
  paint is the shared brand-dark background, and the splash or the icon appears on it.
- A new tab, a new window or a fresh start of the installed app is a new open and shows it.

The tab remembers it has opened with a yes/no flag in sessionStorage
(`studipod.app.launched`, `src/features/splash/lib/launch-memory.ts`). Nothing about the
account is stored there; the session itself stays in the HttpOnly refresh cookie.

- **Installed app.** The manifest `start_url` is `/`, which is the splash route. The
  manifest `background_color` is the same brand dark (`#172554`), so the operating
  system's launch screen hands over to the splash without a colour flash.
- **Browser tab.** Opening `app.studipod.com` lands on `/`, which is the splash.
- **Opening a deep link** (for example a notification or an emailed link to a session):
  the protected layouts' session gate renders the same `SplashView` while the start-up
  silent refresh runs, then shows the requested page, or Log in if there is no session.
  This lands with the session gate (see
  [authentication and session](../authentication/authentication-and-session.md)).

There is no minimum display time: the splash closes as soon as the session check answers.

## States

| State           | Shown when                           | What the candidate can do                           |
| --------------- | ------------------------------------ | --------------------------------------------------- |
| Launch          | Immediately                          | Wait (progress bar)                                 |
| Loading         | No answer after 1.5 seconds          | Wait ("Getting things ready…")                      |
| Slow connection | No answer after **8 seconds**        | Try again; it also keeps retrying in the background |
| Offline         | The device has no network connection | Try again; reloads by itself once back online       |

The 8-second threshold is confirmed. The Slow connection state stands for **network
problems** in general: a slow or unstable connection, or an API that does not respond.
It is not shown for errors with a clear answer, such as a signed-out session, which go
straight to Log in.

## Outcomes

- Signed in: Home, or onboarding while `candidate.onboardingCompleted` is false.
- Signed out or session expired: Log in.

The check is the backend's `POST /auth/refresh` (see
[authentication and session](../authentication/authentication-and-session.md#flows)). Any
clear refusal goes to Log in; only no connection, timeouts, rate limiting and server
errors keep the splash retrying.

## Offline before the page loads

When there is no connection at all, the page itself cannot load. The service worker then
serves `public/offline.html`, which is styled as the Offline state, so starting without a
connection looks the same either way ([PWA architecture](../pwa/pwa-architecture.md)).

## Reviewing the states

In development only, `/?state=launch|loading|slow|offline` pins one state for
comparison with the design. Production builds ignore the query.
