# Splash screen

Design: `09 · Splash Screen` (four desktop and four mobile frames). Code:
`src/features/splash`, rendered by `src/app/page.tsx`.

## When it shows

The splash shows **on every open**, both in a browser tab and in the installed app.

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
