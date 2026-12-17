# Messages

One-to-one conversations with partners and the chats of the [study groups](groups.md) a
candidate has joined. Routes
`/messages` and `/messages/[conversationId]`, inside the [app shell](app-shell.md). Code in
`src/features/messaging` (`components/` and `lib/`).

**Where the data comes from** (`api/index.ts`, the same switch as Sessions):

- **The API** when `NEXT_PUBLIC_API_URL` is set: `api/http-messages-api.ts`, kept fresh by
  the chat socket (`NEXT_PUBLIC_WS_URL`, see `components/messages-sync.tsx`).
- **The mock API** with `NEXT_PUBLIC_AUTH_MOCK=true` in development
  (`api/mock-messages-api.ts`): the same flows in memory, for the seeded mock account.
- **The sample** otherwise, and for every `?preview=` state: `lib/sample-messages.ts` in
  `lib/messages-store.ts`. Nothing is sent and a reload starts again.

## Layout

| Width                   | Layout                                                              |
| ----------------------- | ------------------------------------------------------------------- |
| Desktop (1024px and up) | One card: the list (360px) beside the conversation                  |
| Tablet                  | The same card with a 300px list                                     |
| Phone                   | The list is the page; a conversation opens full-screen with no tabs |

`/messages` opens the newest conversation on tablet and desktop. The list and the open
conversation scroll on their own; the page doesn't. The frame lives in
`app/(candidate)/messages/layout.tsx`, so the list keeps its filter, search and scroll while
conversations change.

On phones a conversation's top bar has Back, the name and ⋯ (the page header's new
`trailing` slot). A status strip sits under it ("Online · Pharmacology practice today at
19:00"; for a group, "6 members · tap for group info"). The composer is pinned to the
bottom and the thread keeps room for all of it, so a reply or edit bar, a file or more lines
never cover the newest messages. New message floats above the tab bar on the list, with room
under the last conversation so it never covers it.

## The list

New message (+), search, and a filter: All · Unread · Groups · Archived. A "Message
requests" row above the list opens the requests (see below). Unread counts
conversations with unread messages or marked as unread, the same count as the server's
Messages badge (`unreadTotal`). A new partner nobody has written to yet shows "New" in
their row but isn't unread by itself: only unread messages count (the built-in sample, with
no server, also counts a new partner until their conversation is opened). Each filter carries a small badge on every screen (`filterCounts`), hidden at 0
and "99+" past 99: All and Unread show the unread conversations (archived ones left out),
Groups the unread group chats and Archived the unread archived chats (they only notify
there). The badges follow the list as messages arrive and are read.

**Press and hold a row** on a touch screen (phones and tablets, 450 ms, the same hold as a
message) to open the conversation's actions in the centred popup: View profile, Book a
session, Mute, Mark as unread, Archive, Block and Report, or for a group Group info, Mute,
Mark as unread and Archive group. A tap still opens the chat; a hold doesn't (the click the
browser may send after it is swallowed), it never selects text or shows the browser's link
menu, and moving the finger more than 10 px (scrolling) cancels it (`hooks/use-long-press.ts`).
Keyboard and mouse users have the ⋯ in the open conversation. Mark as unread from the open
conversation's ⋯ keeps it unread until it is opened again; only new messages arriving while
it's open are read.

A row shows the avatar with the online dot, the name, the time (blue when
unread), on tablet and desktop the status under the name ("Online", "Last seen 12 min ago"
or "Offline"), the last message ("You: …", "Chidi: …", "Session invitation · Sun 6 Dec, 14:00")
and the unread count or "New". The Archived view explains that archived chats only notify
inside Archived (see the privacy decisions).

Searching lists matching messages, with the words in bold, then matching conversations
(the Conversations heading only shows when a conversation's name matches).
Choosing a message opens its conversation with that message ringed and scrolled into view.

## A conversation

Messages by day, theirs on the left with an avatar, the candidate's on the right with
Delivered or Seen. Groups name the sender ("Chidi Okafor · Moderator"). "2 new messages"
marks where the unread part started when the conversation was opened. Other items:

- **Session invitation:** the session, its status (Confirmed, Waiting for you, Waiting for
  Rahul, Declined) and its actions: Decline, Accept and Suggest another time; or View
  session and Add to calendar. Accepting adds "You accepted this session · 16:46" and the
  list shows "You accepted · Sun 6 Dec, 14:00".
- **Shared file:** a card that opens Resources.
- **Notes** from StudiPod, such as accepted, blocked and reported.
- **Typing:** "Sarah is typing…".

A new partner with no messages shows who they are, two suggested first messages (they fill
the composer) and Invite to a session.

**Composer:** Invite to a session, attach a photo or PDF, the message box (it grows to five
lines), Send. Enter sends; Shift + Enter starts a new line; up to 2,000 characters. Sent
while offline, a message shows "Not sent · 16:44 · Retry".

The keyboard hint under the box ("Enter to send · Shift + Enter for a new line", and the
reply and edit versions with Esc) is hidden on touch screens, which have no such keys.

**Links:** web addresses in a message are links: `http://` and `https://` addresses, and a
bare `www.` address (it opens over `https://`). They open in a new tab with
`rel="noopener noreferrer"`, underlined (white on your own blue bubbles, blue on theirs),
and long ones still wrap. Any other scheme (`javascript:`, `data:`, `mailto:` and the rest)
stays plain text, and so does punctuation that ends the sentence ("see www.nhs.uk."). The
words are never set as HTML (`lib/message-links.ts`, `LinkedText`). Quotes, search matches,
list previews and deleted or removed messages stay plain text.

**Invite to a session** (the composer, the new partner card, Book a session in ⋯ and the
profile) opens a new session with that person already invited:
`/sessions/new?with=<their id>` (`newSessionHref` in `app-shell/lib/navigation.ts`).

**Ticks:** Sent, then Delivered once the other person's app has loaded it, then Seen once
they open the conversation. Seen only shows while both people have read receipts on (see
Privacy below); otherwise a read message stays at Delivered.

An archived conversation shows a banner with Unarchive; sending moves it back to All. A
blocked one replaces the composer with "You blocked Sarah Kelly. You can't message each
other." and Unblock.

## Message requests

Someone who isn't your partner can send you **one message**, if your "Who can message you"
setting allows it. It waits under Message requests, not in All, with no ticks for the
sender ("Message request sent"). They can't write again, or send files, until you accept.

- **Accept:** the conversation moves to All and both of you can write as normal. Once the
  last request is accepted or deleted, the list goes back to the conversations.
- **Delete:** it disappears for you; the sender isn't told. **Delete and block** blocks them
  too; they still aren't told, and the StudiPod team is let know so they can check for
  problems. A report with **Also block** reaches the team once, not twice.
- Each person can send up to 10 requests a day; the limit says when they can try again.
- Strangers don't see each other's online status while a request waits.
- If both of you opened a conversation, it's accepted straight away.

## Photos and PDFs

The paperclip in the composer attaches **one file per message**,
with an optional caption:

- **JPG, PNG and WebP photos, and PDFs, up to 50 MB.** HEIC isn't accepted (export it as JPG
  first). The type is checked from the file's contents, not its name.
- Photos are re-encoded on the server (which drops their location and camera details)
  and shown as a thumbnail that opens full size; PDFs show as a card with the name and size.
- **Download** (in the full-size photo, and the icon on a PDF card) saves the file under its
  name: the API's `downloadUrl`, a signed link that asks the browser to save rather than
  show. Choosing the rest of a PDF card opens it in a new tab.
- Files are private: they're served through short-lived signed links, only to the two
  people in the conversation (and to Moderation when the message is reported).
- A message request can't carry a file; the composer explains why.
- The list and quotes say "Photo" or the PDF's name when a message has no caption.

## Privacy (Settings › Privacy & visibility)

All three are saved by the API (`GET`/`PATCH /messages/presence`) and take effect at once;
the people you talk to reload their list.

| Setting                         | Default  | Effect                                                                                                                                     |
| ------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| When you're online or last seen | On       | Off hides yours from everyone and theirs from you                                                                                          |
| Read receipts                   | On       | Off: nobody sees Seen on what they sent you, and you don't see Seen on what you send. Unread counts are not affected                       |
| Who can message you             | Everyone | Everyone, Partners and study groups (partners plus anyone who shares a study group with you), or Partners only. Requests already sent stay |

With the sample, these switches stay on the device.

## Menus and popups

All popups are centred on every screen, phones included (the shared `Dialog`).

| Opened from                | Tablet and desktop    | Phones        | Items                                                                            |
| -------------------------- | --------------------- | ------------- | -------------------------------------------------------------------------------- |
| Conversation ⋯             | Menu                  | Centred popup | View profile, Book a session, Mute, Mark as unread, Archive, Block, Report       |
| Group ⋯                    | Menu                  | Centred popup | Group info, Mute, Mark as unread, Archive group                                  |
| Message ⋯ (hover or focus) | Menu                  | —             | Reactions, Reply, Copy, Edit, Report message, Delete for me, Delete for everyone |
| Press and hold a message   | Centred popup (touch) | Centred popup | The message quoted, the reactions, then the same actions                         |
| Press and hold a list row  | Centred popup (touch) | Centred popup | The conversation's or group's ⋯ actions                                          |

| Popup               | Contents                                                                                                                            |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| New message         | Search, every partner (the newest marked New partner, including ones you haven't written to), groups; Start conversation            |
| Report this message | The message quoted, a reason (required), details for Something else (required), Also block                                          |
| Group info          | Members with Moderator and You, description, Mute this group, Leave (asks first), Report group (not for the owner), View group page |
| Report group        | A reason (required), details for Something else (required, up to 500), Also leave this group                                        |
| View profile        | Find partners' profile, with Book a session (no Message: you're already here)                                                       |
| Block / Report      | Find partners' popups; Block has the red alert badge from this design                                                               |

**Why a send or change failed** (the toast's words): `messages.rate_limited` and the
server's general `RATE_LIMITED` (too many requests of any kind) both say "You're sending
messages quickly" (with the time to retry when the API gives one; for edits, deletes and
reactions "You're making changes quickly"); `messages.not_found` says the conversation or
message isn't available any more; `VALIDATION_FAILED` says it couldn't be sent as it is;
`PAYLOAD_TOO_LARGE` (only a file can make a message that big) says the file is too large,
like `messages.file_too_large`. Anything else says to check the connection.

Toasts confirm each action. Archive, Delete for me and Block offer Undo or Unblock in the
toast (the shared toast gained an optional action link). Delete for me is saved straight
away; Undo asks the API to show the message again, so closing the tab never loses a delete.

## Live: study group chats

Group chats come from the API like any conversation (`kind: "group"`, `group` with its name,
initials, member count, your role and whether it is suspended; `partner` is null). Each
message carries its `sender` with their role now, so the chat names them ("Chidi Okafor ·
Moderator") and the list previews "Chidi: …". Your own group messages only ever show Sent
(no delivered or seen), and there is no typing or online status in groups. Photos and PDFs
can be sent like in one-to-one chats; session invitations can't.

- **Suspended:** `cantMessageReason: "groupSuspended"` replaces the composer with "This group
  is suspended. Members can read but not write."
- **Group info:** the members and their roles from the Groups API, who runs it, Mute, Leave
  group, Report group and View group page (`/groups/<id>`).
  - **Leave group** asks first, the same popup as the group's page ("Leave Final FRCA, Sep
    2027?"). An owner with other members is told to hand it on first, and so is
    `groups.owner_must_transfer` from the API.
  - **Report group** (members who aren't the owner) opens the same popup as the group's page
    and sends `POST /groups/<id>/report`; see [Study groups](groups.md). With Also leave this
    group ticked, the chat goes from Messages once the report is sent. Reporting one member's
    message still works too, and sends its `messageIds`.
- **Blocked people:** a group message from someone you blocked (`senderBlockedByYou`) shows
  collapsed as "You blocked Olivia Grant. Show message". Show reveals it while the
  conversation stays open; while collapsed it has no menu, reactions or reply. The list
  previews such a last message as "Message from someone you blocked", and search leaves these
  messages out. Older APIs without the field read as not blocked. The mock and the sample
  show one from Olivia Grant in Final FRCA, Sep 2027 (the mock's Night shift revision also
  ends with one, for the list preview).
- **Groups filter:** All · Unread · Groups · Archived, live too.
- Joining, leaving and role changes on the Groups pages refresh Messages straight away.

### Mentions

In a group chat, typing `@` lists the group's members (not you) above the message box, by
full name with their avatar, owner and moderators first. Letters after the `@` narrow it to
members whose first or last name starts with them (any case), six at most; an `@` inside a
word, like an email address, doesn't open it.

- **Picking:** Arrow Up and Down move through the list, Enter or Tab picks, Esc closes it
  (Esc doesn't also cancel a reply while the list is open). A click or tap picks too. The
  name being typed becomes `@Full Name ` and the caret goes after the space. Picking never
  moves focus, so a touch screen's keyboard stays as it was.
- **Sending:** `POST /v1/messages/conversations/:id/messages` gets `mentions`, the ids of the
  people picked whose `@Full Name` is still in the text (at most 10). Delete part of a name
  and that person isn't named. The API keeps a mention only for current members (never the
  sender) whose `@Full Name` is in the text, not followed by a letter or digit; one-to-one
  chats ignore it. Captions on photos and PDFs and edits don't add mentions; an edit keeps
  the mentions whose names are still written.
- **Reading:** every message has `mentions` (`userId`, `name`, `isMe`; empty one-to-one and
  once removed or deleted). Each `@Full Name` in the bubble is bold in the link colour, and
  yours sits on a soft brand tint. Links in the same message still work, and screen readers
  read the words as written.
- **Notifications:** a mention sends that person a "mentioned you" notification, even when
  they muted the group.
- **Accessibility:** the message box is a combobox (`aria-expanded`, `aria-controls`,
  `aria-activedescendant`) over a listbox of options with `aria-selected`.
- **Mock and sample:** the mock's Final FRCA, Sep 2027 chat has one message that mentions
  you and one that mentions James Mitchell; it keeps mentions with the same rule as the API.
  The sample's group suggests its members too.

## Live: search, online status and typing

- **Search** asks the API (`GET /messages/search`) once typing pauses for 300 ms: every
  conversation's messages, 2 to 100 characters, 20 at a time with Show more messages.
  Conversations still match by name from the list. Choosing an older match loads older
  pages until it shows, then scrolls to it.
- **Online status**: "Online", "Last seen …" or "Offline" (shared but never seen) in the
  thread header and the dot on the avatar (filled green online, a hollow grey ring offline,
  so it never relies on colour alone; `PresenceAvatar`), only when both people show theirs
  (Settings › Privacy & visibility, saved by `PATCH /messages/presence`) and neither blocked
  the other. The dot shows at every size: list rows, search matches, New message, the
  thread header on tablet and desktop, and beside "Online" or "Last seen …" in the phone
  status strip. Blocking someone hides it at once in all three data sources; group chats
  have none. `presence:updated` on the chat
  socket reloads the list.
- **Offline and last seen** (December 2026): list rows say "Online", "Last seen …" or
  "Offline" in their label for screen readers and, on tablet and desktop, visibly under the
  name; phone rows stay compact (the dot plus the label). New message lists the same status
  before what someone does and where. When the status is hidden (by them or by you) or one
  of you blocked the other there is no dot and no words at all, not even "Offline". The
  words come from one shared helper (`src/lib/presence/presence-status.ts`, `lastSeenOf`,
  `presenceText`, `presenceLabel`), so Messages and Find partners read the same. "Last seen"
  is worked out from the time (`Person.lastSeenMs`) and refreshes every minute on one shared
  tick (`useMinuteNow`), which re-renders only the rows and header showing a status.
- **Typing**: the composer sends `typing` over the chat socket at most every 2 seconds;
  "… is typing" shows for 4 quiet seconds or until their message arrives.

## Live: replies, edits, deletes for everyone and reactions

- **Reply** puts the message above the composer (X or Escape drops it). The sent message
  quotes it; choosing the quote scrolls to the original, loading older pages if needed.
- **Edit** (your own messages, for 15 minutes) puts the text in the composer with Save; Escape
  gives back what you were writing. Both people see "Edited".
- **Delete for everyone** (your own messages, for 24 hours) asks first and can't be undone.
  Both people see "This message was deleted." (you see "You deleted this message."), and
  quotes of it lose their words. Reported messages stay readable to Moderation.
- **Reactions**: one per person per message from 👍 ❤️ 😂 😮 😢 🙏, at the top of the
  message menu; the chips under a message add yours or take it back.
- Each change shows at once and stays until the API answers; a refusal puts the message back
  and says why. `message:updated` brings the other person's changes.
- **Older pages stay fresh**: when a thread loads again (a chat event, focus, reconnect), it
  reloads every page back to the oldest message on screen (100 at a time, at most 20 asks),
  so edits, deletes, reactions and ticks on older messages show too.
- Edit, Delete for everyone, Reply and reactions only show where they would work: never on
  removed or deleted messages, and not while you can't write to the person.

## The on-screen keyboard

On touch screens (`(pointer: coarse), (hover: none)`) a text field only takes focus when it
is tapped: opening a chat, Reply, Edit, a starter message or a chosen file never focus the
composer, and popups (New message, reports) focus themselves rather than their search or
details field. After Send the box keeps focus if it had it (Send doesn't take focus when
pressed), so the keyboard stays up while writing. With a mouse and keyboard the composer
still takes focus after Reply, Edit and Send.

## Design states (`?preview=`)

`invite` (Chidi's Sunday mock waits for an answer), `failed` (a message sent offline),
`loading` (skeleton rows and bubbles), `error` (Try again, error reference) and `empty` (No
conversations yet, Find partners). The offline banner is the shell's.

## Motion

Rows and members enter in a stagger; online dots fade in and ease between green and the hollow grey ring (no transition with reduced motion);
filter badges pop when their count changes; a held row's actions pop in like any popup; new messages rise in (the candidate's pop from the
corner); badges pop when counts change; reaction chips pop in; a quoted message briefly
rings when you jump to it; the reply and edit bar rises in above the composer; the @mention list rises in above the message box and its highlight eases between people; the typing dots rise in turn; a message from someone you blocked rises in when you choose Show message; the report popup's details field rises in; menus pop from their
⋯; the filter's selected item and the search field ease between states. With reduced motion
all of it becomes a plain fade, the typing dots stay still, and jumping to a new message,
a quote or a search match scrolls without easing.

## Differences from the design

- Names are shown in full ("Sarah Kelly", "Mei Chen"), here and everywhere else in the app.
- Message actions on phones are a centred popup (the design shows a bottom sheet).
