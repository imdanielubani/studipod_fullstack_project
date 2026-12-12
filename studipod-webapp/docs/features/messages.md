# Messages

One-to-one conversations with partners and the groups a candidate has joined. Routes
`/messages` and `/messages/[conversationId]`, inside the [app shell](app-shell.md). Code in
`src/features/messaging` (`components/` and `lib/`).

**UI only.** Conversations, people and invitations are sample data kept in memory
(`lib/messages-store.ts`). Sending, accepting, archiving, muting, deleting, blocking and
reporting change the screen and show their toasts; nothing is sent. Moving between
conversations keeps what was written; a reload starts again from the sample account.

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
bottom. New message floats above the tab bar on the list.

## The list

New message (+), search, and a filter: All · Unread · Groups · Archived. Unread counts
conversations with new messages, marked as unread or with a new partner nobody has
written to. A row shows the avatar with the online dot, the name, the time (blue when
unread), the last message ("You: …", "Chidi: …", "Session invitation · Sun 6 Dec, 14:00")
and the unread count or "New". The Archived view explains that archived chats only notify
inside Archived (see the privacy decisions).

Searching lists matching messages, with the words in bold, then matching conversations.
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

**Composer:** Invite to a session (Sessions), the message box (it grows to five lines),
Send. Enter sends; Shift + Enter starts a new line; up to 2,000 characters. Sent messages
show Delivered, then Seen when the other person is online. Sent while offline, a message
shows "Not sent · 16:44 · Retry".

An archived conversation shows a banner with Unarchive; sending moves it back to All. A
blocked one replaces the composer with "You blocked Sarah Kelly. You can't message each
other." and Unblock.

## Menus and popups

All popups are centred on every screen, phones included (the shared `Dialog`).

| Opened from                | Tablet and desktop | Phones        | Items                                                                            |
| -------------------------- | ------------------ | ------------- | -------------------------------------------------------------------------------- |
| Conversation ⋯             | Menu               | Centred popup | View profile, Book a session, Mute, Mark as unread, Archive, Block, Report       |
| Group ⋯                    | Menu               | Centred popup | Group info, Mute, Mark as unread, Archive group                                  |
| Message ⋯ (hover or focus) | Menu               | —             | Reactions, Reply, Copy, Edit, Report message, Delete for me, Delete for everyone |
| Press and hold a message   | —                  | Centred popup | The message quoted, the reactions, then the same actions                         |

| Popup               | Contents                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------- |
| New message         | Search, partners (the newest marked New partner), groups; Start conversation                 |
| Report this message | The message quoted, a reason (required), details for Something else (required), Also block   |
| Group info          | Members with Moderator and You, description, Mute this group, Leave, Report, View group page |
| View profile        | Find partners' profile, with Book a session (no Message: you're already here)                |
| Block / Report      | Find partners' popups; Block has the red alert badge from this design                        |

Toasts confirm each action. Archive, Delete for me and Block offer Undo or Unblock in the
toast (the shared toast gained an optional action link). Delete for me is saved straight
away; Undo asks the API to show the message again, so closing the tab never loses a delete.

## Live: search, online status and typing

- **Search** asks the API (`GET /messages/search`) once typing pauses for 300 ms: every
  conversation's messages, 2 to 100 characters, 20 at a time with Show more messages.
  Conversations still match by name from the list. Choosing an older match loads older
  pages until it shows, then scrolls to it.
- **Online status**: "Online" or "Last seen …" in the thread header and the dot on the
  avatar, only when both people show theirs (Settings › Privacy & visibility, saved by
  `PATCH /messages/presence`) and neither blocked the other. `presence:updated` on the chat
  socket reloads the list.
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

## Design states (`?preview=`)

`invite` (Chidi's Sunday mock waits for an answer), `failed` (a message sent offline),
`loading` (skeleton rows and bubbles), `error` (Try again, error reference) and `empty` (No
conversations yet, Find partners). The offline banner is the shell's.

## Motion

Rows and members enter in a stagger; new messages rise in (the candidate's pop from the
corner); badges pop when counts change; reaction chips pop in; a quoted message briefly
rings when you jump to it; the reply and edit bar rises in above the composer; the typing dots rise in turn; menus pop from their
⋯; the filter's selected item and the search field ease between states. With reduced motion
all of it becomes a plain fade, and the typing dots stay still.

## Differences from the design

- Names are shown in full ("Sarah Kelly", "Mei Chen"), here and everywhere else in the app.
- Message actions on phones are a centred popup (the design shows a bottom sheet).
- Book a session and Suggest another time go to Sessions, which isn't built yet.

## Open questions

- How long Delivered and Seen take, and whether Seen can be turned off.
- Whether leaving a group needs a confirmation.
- Which file types can be shared in a conversation.
