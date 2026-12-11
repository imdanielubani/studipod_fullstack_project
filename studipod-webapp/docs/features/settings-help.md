# Settings & Help

Where a candidate manages their account, profile, privacy and data, and gets help. Routes
`/settings`, `/settings/<section>`, `/settings/terms/<document>`, `/help`, `/help?q=`,
`/help/topics/<topic>`, `/help/articles/<article>` and `/help/contact`, inside the
[app shell](app-shell.md). Two signed-out pages follow Delete account:
`/account-deletion-scheduled` and `/account-restored`. Code in `src/features/settings`
(`components/`, `lib/sections.ts`, `lib/sample-settings.ts`, `lib/settings-store.ts`,
`lib/help-articles.ts`); copy in `src/i18n/messages/en-GB/settings.json` and `help.json`.

**UI only.** Every value is sample data kept in memory (`useSettingsStore`): a change on one
page shows on the others, and a reload starts again from the sample. Saving, sending links,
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
  Privacy and in Cookie settings is the same setting.
- Blocked people aren't told; unblocking keeps any report with the safety team.
- Export files are emailed within 48 hours and the link lasts 7 days.
- Deleting cancels upcoming sessions; data is removed after 30 days, and logging in before
  then keeps the account. Sessions cancelled by the deletion aren't brought back.
- Support replies within 3 working days on Free and 1 on Plus.
- "Take the tour again" opens Home with its intro (`/home?preview=tour`).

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
