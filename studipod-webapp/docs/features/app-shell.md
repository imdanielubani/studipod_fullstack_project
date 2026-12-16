# App shell

Design `04 · Layout Patterns (Desktop, Tablet & Mobile Shell)`. Code: `src/features/app-shell`,
routes under `src/app/(candidate)`. Home inside it lives in
`src/features/dashboard` ([Home dashboard](home-dashboard.md)).

The shell is UI only for now. The signed-in candidate comes from the session store; the
navigation counts, notifications, search results and plan usage are labelled sample data
(`lib/shell-data.ts`, `lib/search.ts`) until those services exist. No endpoints are assumed.

The candidate layout wraps the shell in `SessionGate` (signed in) and `OnboardingRequired`:
until onboarding is finished, every page here leads to onboarding, except Help & support
and the account settings (see [Onboarding](onboarding.md#rules)). Nothing of the shell shows
while it leaves.

## Layout by width

| Width       | Sidebar                                                         | Top                                             | Content padding        |
| ----------- | --------------------------------------------------------------- | ----------------------------------------------- | ---------------------- |
| 1280px+     | 264px, collapses to the 72px rail; the choice is remembered     | 64px top bar: search (⌘K), Messages, bell, user | 8 top, 32 sides/bottom |
| 1024–1279px | Starts on the rail; the rail logo expands it, remembered        | Same                                            | Same                   |
| 768–1023px  | The rail; its logo opens the full sidebar over the page         | Top bar with the avatar only                    | 24                     |
| Below 768px | None: a 64px tab bar (Home, Partners, Sessions, Messages, More) | 56px bar: title, Search, Notifications, avatar  | 16                     |

Content fills the width beside the sidebar, full or rail, and the top bar uses the same
side padding, so search and the avatar line up with the content's edges. On tablet and up the frame is one screen tall and only
the content scrolls beside the sidebar. On phones the page itself scrolls, so the browser
can tuck its address bar away, and the top bar and tab bar are fixed to the screen edges:
they never move, and the tab bar follows the bottom edge as the browser's toolbar slides.
Spacers keep the content clear of both bars. The pages don't rubber-band at their ends.
The sidebar choice
is a layout preference in `localStorage` (`studipod.sidebar`); nothing personal is stored.

Devices:

- Notches and the home indicator: the page pads only the sides (landscape notch); the bars
  and footers that touch the top or bottom edge pad themselves, so full-height layouts
  stay exactly one screen tall.
- A phone on its side (768–1023px wide, under 660px tall): the rail scrolls as a whole, and
  sign-in and onboarding drop the framed tablet card and use the phone header.
- On touch screens text fields use 16px text, so iOS doesn't zoom into a field on tap.

## Pieces

- **Sidebar** (`sidebar.tsx`, `nav-link.tsx`, `upgrade-card.tsx`): Main menu, Study and
  Others groups; counts become pink dots on the rail; the Upgrade card (Free plan only)
  becomes a sparkle button. Rail links show their name in a tooltip.
- **Top bar** (`top-bar.tsx`): the search field opens the palette; Messages links to the
  inbox; the bell opens the notifications panel; the avatar opens the user menu (arrow keys,
  Escape returns focus). Log out opens the existing confirmation.
- **Search palette** (`search-palette.tsx`): ⌘K / Ctrl+K anywhere; combobox with grouped
  results, ↑ ↓ to move, ↵ to open, esc to close. Centred on the screen. Phones use the
  `/search` page instead.
- **Notifications** (`notifications-list.tsx`): All / Unread / Requests tabs, Mark all as
  read, booking requests answered in place. Panel on tablet and up, `/notifications` page
  on phones.
- **Phones** (`mobile-bars.tsx`, `mobile-sheets.tsx`): pushed pages (Search,
  Notifications) swap the tab bar for a Back bar; More and the account menu are bottom
  sheets. Any other page can ask for the Back bar with its own title and Back target through
  `usePhonePageHeader` (`lib/page-header.ts`), keeping the tab bar or not (My examinations
  and the Exam directory keep it, an exam's page in My exams doesn't; the Settings menu and
  Help keep it, each Settings section and Help page doesn't). Popups (`Dialog`) are
  centred cards on every screen; only menus and pickers opt into a bottom sheet on phones
  (`isSheetOnPhone`).
- **Banners** (`shell-banner.tsx`): one at a time, most urgent first: Error › Offline ›
  Verify email › Minutes low. Offline comes from the browser and Verify email from the
  account; Retry refetches data and never reloads the page.
- **Install and push invitations** (`src/features/app-prompts`): under the banners, as
  cards: "Install StudiPod" (the browser's prompt, or the Share › Add to Home Screen
  steps in Safari on iPhone and iPad) and "Turn on notifications". Only after onboarding,
  never on onboarding, an open conversation, pushed phone pages, while a popup is open,
  or offline; otherwise straight away, alongside the banners above, and both together when
  both apply (push first). Not now or the close (X) button hides a card until the app is
  next opened (no limit); accepting Install shows the push card straight away. When the
  browser blocks notifications the card gives steps for that browser. See
  [Install and push invitations](../pwa/install.md).
- **Live notifications** (`NotificationsLive`, beside `NotificationsSync`): a toast for a
  notification that arrives while StudiPod is on screen, the unread number on the app icon,
  and this browser's push subscription sent again on every start. See
  [push notifications](../pwa/push-notifications.md).
- **Page states** (`page-states.tsx`): `loading.tsx` shows skeletons in the content while
  the shell stays; `error.tsx` shows "We couldn’t load this page" with Try again and the
  error reference; any unknown address (including screens not built yet) shows "Page not
  found" inside the shell through `[...missing]`.

## Motion

- Expanding or collapsing the sidebar eases its width over 200ms, so the page slides
  across instead of jumping (only after a toggle, never on page load). Rail labels,
  headings and the Upgrade card fade in when the sidebar expands; links ease
  their colours over 150ms; the rail logo crossfades to the Expand icon with a tooltip.
- Dropdowns fade and grow from 96% out of their top-right corner (150ms).
- The search palette is opened often and from the keyboard, so it appears at once; only
  the scrim fades.
- The tablet drawer and phone sheets slide in on the drawer curve and leave faster.
- The active tab's bar grows in; banners rise in; state cards pop in; skeletons pulse.
- Invitation cards rise in and, when dismissed, fade with a 4px lift (160ms) before they go.
- Pages fade between each other (`PageTransition`); the shell does not move.
- Reduced motion keeps the fades and drops movement and the skeleton pulse.

## Open design questions

- Content width: the notes say a 1200px cap, the frames run wider with the rail. Built to the
  frames: content fills the width (decided with the product owner).
- Notification and user menus: the frames align them differently on desktop and tablet;
  both are aligned to their trigger's right edge.
- The phone Back bar's "⋯" button has no menu designed, so it is left out.
- The design's Messages two-pane layout and Settings layout belong to those screens and
  are built with them.
