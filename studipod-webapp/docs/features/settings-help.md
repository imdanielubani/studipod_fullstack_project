# Settings & Help

Where a candidate manages their account, profile, privacy and data, and gets help. Routes
`/settings`, `/settings/<section>`, `/settings/terms/<document>`, `/help`, `/help?q=`,
`/help/topics/<topic>`, `/help/articles/<article>` and `/help/contact`, inside the
[app shell](app-shell.md). Two signed-out pages follow Delete account:
`/account-deletion-scheduled` and `/account-restored`. Code in `src/features/settings`
(`components/`, `lib/sections.ts`, `lib/sample-settings.ts`, `lib/settings-store.ts`,
`lib/help-articles.ts`); copy in `src/i18n/messages/en-GB/settings.json` and `help.json`.

**Mostly UI only.** Most values are sample data kept in memory (`useSettingsStore`): a change
on one page shows on the others, and a reload starts again from the sample. Privacy &
visibility is the exception (see below): with an API every control on it reads and saves
the server's value, and cookie choices are kept in this browser. Saving, sending links,
connecting accounts, logging out devices, unblocking, requesting data, deleting and
contacting support wait a moment (600ms), then show their toast; nothing is sent. The
name and email start from the signed-in candidate when there is one. A chosen photo or
screenshot only previews in the browser.

## Rules from the design

- Others see your full name ("Shown as “Daniel Ubani”"), as everywhere in the app.
- A new email replaces the old one only after its link is confirmed; until then the field
  says Waiting, with Resend link and Cancel change.
- Changing category clears the profession, so one from the new category must be chosen.
- Usual session length: 30, 45, 60 or 90 minutes, or Custom (5–180, the onboarding popup).
- The timezone follows the state or region; it can't be chosen by hand. The hint says
  whether the zone has daylight saving.
- Changing the password logs out every other device.
- Hiding your online status also hides everyone else's from you.
- Essential cookies are always on; Analytics is off until turned on. The Analytics switch in
  Privacy and in Cookie settings is the same setting, remembered in this browser.
- Blocked people aren't told; unblocking keeps any report with the safety team.
- Export files are emailed within 48 hours and the link lasts 7 days.
- Deleting cancels upcoming sessions; data is removed after 30 days, and logging in before
  then keeps the account. Sessions cancelled by the deletion aren't brought back.
- Support replies within 3 working days on Free and 1 on Plus.
- "Take the tour again" opens Home with its intro (`/home?preview=tour`).

## Privacy & visibility

Every control, where it is kept and where it takes effect. Each change shows at once with
"Saved"; if the server refuses it or can't be reached, the control goes back and a note says
so. While the saved choices load, the controls that wait for them are disabled; if they
can't load, a note offers Try again and those controls stay disabled, so defaults are never
saved over real choices.

| Control                             | Kept by (with an API)                                                                | Takes effect                                                                                                                                                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Who can find you (3 options)        | `PUT /onboarding/steps/visibility` `visibility`; read from `GET /onboarding`         | Only people I invite: hidden from Discover, profiles and suggestions in Find partners (people you already study with still see you). Discover only ever shows people sharing an exam, so the other two read the same today. |
| Profession                          | the same answer, `showProfession`                                                    | Left off your Find partners card and profile, and out of the profession match reason                                                                                                                                        |
| Educational level                   | the same answer, `showEducationLevel`                                                | Left off your profile; you never match someone's education level filter                                                                                                                                                     |
| Exam month, date and year           | the same answer, `showExamDate`                                                      | Your exam date is left off your profile                                                                                                                                                                                     |
| When you're usually free            | the same answer, `showAvailability` (added for Settings)                             | Saved and kept; Find partners doesn't read it yet, so your study days still show on your profile                                                                                                                            |
| When you're online or last seen     | `PATCH /messages/presence` `showOnline`; read from `GET /messages/presence`          | Messages dots and "Last seen" both ways, and Find partners' online dots and Online sort; the people you talk to are told at once (`presence:updated`)                                                                       |
| Who can message you                 | `PATCH /messages/presence` `whoCanMessage`                                           | Who may send you a new message request (requests already sent stay)                                                                                                                                                         |
| Read receipts                       | `PATCH /messages/presence` `readReceipts`                                            | "Seen" both ways in Messages; open chats on both sides load again                                                                                                                                                           |
| Use my activity to improve matching | the visibility answer, `useActivity` (added for Settings)                            | Saved and kept; matching doesn't use activity yet, so there is nothing to switch off today                                                                                                                                  |
| Analytics cookies                   | This browser (`localStorage` `studipod.cookie-choices`), shared with Cookie settings | StudiPod has no analytics yet; the choice is remembered for when it does                                                                                                                                                    |

The descriptions under the switches are the candidate's own details from the server's
onboarding summaries (profession, education level, exam and month, study days), "Not added
yet" when missing. The onboarding Visibility step saves the first four choices; saving it
again keeps the two Settings-only ones. With the built-in sample (no API) everything stays
in memory as before. The dev mock (`NEXT_PUBLIC_AUTH_MOCK=true`) keeps them for the page
session, like the rest of the mock.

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
