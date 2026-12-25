# Settings & Help

Where a candidate manages their account, profile, privacy and data, and gets help. Routes
`/settings`, `/settings/<section>`, `/settings/terms/<document>`, `/help`, `/help?q=`,
`/help/topics/<topic>`, `/help/articles/<article>` and `/help/contact`, inside the
[app shell](app-shell.md). Two signed-out pages follow Delete account:
`/account-deletion-scheduled` and `/account-restored`. Code in `src/features/settings`
(`components/`, `lib/sections.ts`, `lib/sample-settings.ts`, `lib/settings-store.ts`,
`lib/help-articles.ts`); copy in `src/i18n/messages/en-GB/settings.json` and `help.json`.

**Mostly UI only.** Most values are sample data kept in memory (`useSettingsStore`): a change
on one page shows on the others, and a reload starts again from the sample. Profile, Profile
photo and Location (see "Profile and Location" below) and Privacy & visibility are the
exceptions: with an API every control on it reads and saves
the server's value, and cookie choices are saved to the account (`PUT /account/preferences/consent`). Personal information,
Password & security, Connected accounts and Download your data always use the account API
(see "Account" below). Elsewhere, saving, unblocking, deleting and contacting support wait a
moment (600ms), then show their toast; nothing is sent. The
name and email start from the signed-in candidate when there is one. A chosen photo or
screenshot only previews in the browser.

## Rules from the design

- Others see your full name ("Shown as “Daniel Ubani”"), as everywhere in the app.
- A new email replaces the old one only after its link is confirmed; until then the field
  says Waiting, with Resend link and Cancel change.
- There is no professional registration number: Personal information is first name, last
  name, email and an optional mobile number.
- Changing category clears the profession, so one from the new category must be chosen.
- Usual session length: 30, 45, 60 or 90 minutes, or Custom (5–180, the onboarding popup).
- The timezone follows the state or region; it can't be chosen by hand. The hint says
  whether the zone has daylight saving.
- Changing the password logs out every other device; this one stays logged in.
- Hiding your online status also hides everyone else's from you.
- Essential cookies are always on; Analytics is off until turned on. The Analytics switch in
  Privacy and in Cookie settings is the same setting, saved to the account when signed in
  and in this browser when signed out; on sign-in the account's choice wins.
- Blocked people aren't told. Each block lets the StudiPod team know so they can check for
  problems (it reaches admin Moderation, never naming who blocked). Unblocking keeps any report,
  and the note of the block, with the team.
- A copy of your data can be asked for once a day. It is usually emailed within minutes and
  the link lasts 7 days.
- Deleting cancels upcoming sessions; data is removed after 30 days, and logging in before
  then keeps the account. Sessions cancelled by the deletion aren't brought back.
- Support replies within 3 working days on Free and 1 on Plus.
- "Take the tour again" opens Home with its intro (`/home?preview=tour`).

## Profile and Location

With an API (http or the dev mock) these read and save the candidate's onboarding answers,
the same query as onboarding and Privacy (`GET /onboarding`, `useOwnProgress` in
`hooks/use-own-profile.ts`); the rules are in `lib/profile-answers.ts`. Nothing on them is
sample data: while the answers load a skeleton shows, and if they can't load, "We couldn’t
load your details" with Try again. The built-in sample (no API) keeps the example values in
memory as before.

| Part                                                | Kept by                                                                                      | Notes                                                                                                                                                                                                                                                                    |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Country, state or region, timezone                  | `PUT /onboarding/steps/location`                                                             | Same rules as onboarding: a catalogue country, one of its regions, one of the region's zones (a region with several, like Florida, offers them; otherwise Auto). The new country is sent first and the others already saved stay, so exams chosen for them stay allowed. |
| Category, profession, educational level             | `PUT /onboarding/steps/profession`                                                           | Category comes from the saved profession; changing it clears the profession.                                                                                                                                                                                             |
| About you                                           | the same answer, `about` (added for Settings)                                                | Plain text up to 300 characters, trimmed; HTML tags and entities are refused here and by the API. Shown on the candidate's Find partners profile.                                                                                                                        |
| Usual session length, study language, partner level | `PUT /onboarding/steps/study-style` (`sessionMinutes`, first of `languages`, `partnerLevel`) | 30, 45, 60, 90 or Custom 5 to 180. Other languages chosen in onboarding stay after the main one. New session starts at this length when the booking rules allow it.                                                                                                      |
| Photo                                               | `PUT /onboarding/photo` (upload, change), `DELETE /onboarding/photo` (remove)                | JPG or PNG up to 5 MB, at least 128 px; the server turns it upright and centre-crops it to a square. It previews while saving and the previous photo comes back if it fails; Remove shows initials at once and puts the photo back if it fails.                          |

A save that fails keeps the edits on screen with "We couldn’t save your changes" and Try
again (Profile can send two answers: one already saved stays saved). After a save the
progress is replaced and Home (profile completion) and Find partners load again; a location
change also reloads Sessions (free times follow the timezone), and a photo change Messages.
The photo shows in the top bar, user menu, phone bars and the Settings menu straight away
(`useOwnPhoto`), with the completion from the server.

## Privacy & visibility

Every control, where it is kept and where it takes effect. Each change shows at once with
"Saved"; if the server refuses it or can't be reached, the control goes back and a note says
so. While the saved choices load, the controls that wait for them are disabled; if they
can't load, a note offers Try again and those controls stay disabled, so defaults are never
saved over real choices.

| Control                             | Kept by (with an API)                                                        | Takes effect                                                                                                                                                                                                                |
| ----------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Who can find you (3 options)        | `PUT /onboarding/steps/visibility` `visibility`; read from `GET /onboarding` | Only people I invite: hidden from Discover, profiles and suggestions in Find partners (people you already study with still see you). Discover only ever shows people sharing an exam, so the other two read the same today. |
| Profession                          | the same answer, `showProfession`                                            | Left off your Find partners card and profile, and out of the profession match reason                                                                                                                                        |
| Educational level                   | the same answer, `showEducationLevel`                                        | Left off your profile; you never match someone's education level filter                                                                                                                                                     |
| Exam month, date and year           | the same answer, `showExamDate`                                              | Your exam date is left off your profile                                                                                                                                                                                     |
| When you're usually free            | the same answer, `showAvailability` (added for Settings)                     | Saved and kept; Find partners doesn't read it yet, so your study days still show on your profile                                                                                                                            |
| When you're online or last seen     | `PATCH /messages/presence` `showOnline`; read from `GET /messages/presence`  | Messages dots and "Last seen" both ways, and Find partners' online dots and Online sort; the people you talk to are told at once (`presence:updated`)                                                                       |
| Who can message you                 | `PATCH /messages/presence` `whoCanMessage`                                   | Who may send you a new message request (requests already sent stay)                                                                                                                                                         |
| Read receipts                       | `PATCH /messages/presence` `readReceipts`                                    | "Seen" both ways in Messages; open chats on both sides load again                                                                                                                                                           |
| Use my activity to improve matching | the visibility answer, `useActivity` (added for Settings)                    | Saved and kept; matching doesn't use activity yet, so there is nothing to switch off today                                                                                                                                  |
| Analytics cookies                   | `PUT /account/preferences/consent` `analytics`, shared with Cookie settings  | StudiPod has no analytics yet; the choice is remembered for when it does                                                                                                                                                    |

The descriptions under the switches are the candidate's own details from the server's
onboarding summaries (profession, education level, exam and month, study days), "Not added
yet" when missing. The onboarding Visibility step saves the first four choices; saving it
again keeps the two Settings-only ones. With the built-in sample (no API) everything stays
in memory as before. The dev mock (`NEXT_PUBLIC_AUTH_MOCK=true`) keeps them for the page
session, like the rest of the mock.

## Account

Personal information, Password & security, Connected accounts and Download your data read
and save the account through `src/features/settings/api/account` and `hooks/use-account.ts`
(studipod-backend `src/gateway/account`, Swagger tags "Account settings" and "Download your
data"). The dev mock (`NEXT_PUBLIC_AUTH_MOCK=true`) and the built-in sample share an
in-memory account (`mock-account-api.ts`: password Password123, three devices, nothing
connected, a requested file is ready a few seconds later, `/confirm-email?token=sample`
confirms a change). While a page loads it shows the skeleton; if it can't load, a note offers
Try again.

| Control                  | Kept by (with an API)                                                                                      | Notes                                                                                                                                                                                                                                      |
| ------------------------ | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| First and last name      | `GET` / `PATCH /account`                                                                                   | Sign-up rules (1 to 100 characters). The session candidate is updated, so the new name shows across the app at once.                                                                                                                       |
| Mobile number (optional) | `PATCH /account` `mobile`                                                                                  | With a country code, or without one when onboarding has a home country. The hint says texts are coming later. Stored in E.164; empty removes it. Never shown to other candidates; administrators see it masked.                            |
| Change email             | `POST /account/email-change` (new address and password), `…/resend`, `DELETE /account/email-change`        | A single-use link (24 hours) goes to the new address and a notice to the current one. Waiting shows Resend link (once a minute) and Cancel change. Accounts that only log in with Google or Apple are offered a set-a-password link first. |
| The emailed link         | `/confirm-email?token=…` then `POST /account/email-change/confirm`                                         | Works signed in or out; the token leaves the address bar at once. If this browser is still logged in it stays logged in; every other device is logged out.                                                                                 |
| Password                 | `POST /account/password`                                                                                   | Current password, then a new one with the sign-up rules (8 or more characters, a letter, a number, a special character). Without a password, Set a password emails the reset link to the account email.                                    |
| Two-step verification    | In memory (sample)                                                                                         | Not built yet.                                                                                                                                                                                                                             |
| Where you're logged in   | `GET /account/sessions`, `DELETE /account/sessions/{id}`, `POST /account/sessions/sign-out-others`         | Browser and system from the server, the approximate city, "active now" or when it was last active. Never a network address.                                                                                                                |
| Apple and Google         | `GET /account/sign-in-methods`, `POST …/google` or `…/apple` (the same pop-ups as log in), `DELETE …/{id}` | One of each. Connecting emails the owner. Disconnect shows only while another way to log in remains ("Only way to log in" otherwise).                                                                                                      |
| Calendar                 | `GET /calendar/connections`, `POST /calendar/google/connect`, `DELETE /calendar/google`                    | Google Calendar only. Connect leaves for Google and comes back with a toast; connected shows the account and when it last synced, a stopped sync shows Reconnect. Disconnect can keep or remove the sessions already added.                |
| Download your data       | `GET` / `POST /account/data-export`                                                                        | Once a day. Preparing (checked every 10 seconds), ready (Download with a 15-minute link; the emailed one lasts 7 days), failed or expired (ask again). One JSON file, `studipod-data.json`.                                                |

## Layout

| Width                | Settings and Help                                                                                                                                                       |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop and tablet   | Page title and summary, then a 220px menu (200px on tablet) beside the page. `/settings` shows Personal information. Side-by-side fields stack when the page is narrow. |
| Phones (below 768px) | `/settings` is the menu (profile card, grouped rows, Log out) with the tab bar. Each section is a pushed page with Back and no tab bar; forms pin Save to the bottom.   |

Personal information, Location and Contact support drop their card frame on phones, as the
top bar names the page. Help on phones lists "Take the tour again" and the topics as rows;
tablet and desktop show every topic with its articles.

## Popups

All popups are centred cards on every screen, with an × to close: change email, change
password, two-step set-up and turn off, log out a device, log out everywhere else,
disconnect Apple or Google, unblock, cookie settings, custom session length and delete
account. Destructive popups focus Cancel (or Keep…) first. While a request runs the popup
can't be dismissed.

## Previews

`?preview=` on any Settings page (and Help's contact page):

| Value     | Shows                                                                 |
| --------- | --------------------------------------------------------------------- |
| `loading` | The three skeleton blocks                                             |
| `error`   | The first save (or send) fails with its error reference and Try again |
| `empty`   | Blocked users with nobody blocked                                     |
| `ready`   | Download your data with the file ready                                |

## Help articles

Eight articles have their full text from the design (video pause, category and
profession, custom session length, sort and filter, archive chats, online dots, request an
exam, exam categories). The others carry short sample text built only from rules stated
elsewhere in the design, and need final copy. Search matches every word of the query in
titles, summaries and text.

## Legal documents

Only the privacy policy has draft text; the others say the full document will follow. All
show "Legal text to be finalised by StudiPod’s legal adviser."

## Motion

Pages fade between each other while the side menu stays still. Cards and lists rise in one
after another; notes, pills and messages fade in; popups grow from 96%; the profile ring,
status dot and skeletons are the only repeating motion, and reduced motion stops them.
