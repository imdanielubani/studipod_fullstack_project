# Messaging

**Status:** in use by webapp Messages (`src/gateway/messages/`, tag "Messages").

**Responsibility:** One-to-one private messages between partners: sending, delivery ticks,
reading, replies, edit, delete for me (with undo) and for everyone, reactions, search, online
status and typing, and the rules on who may write.

## What lives here

| File                          | What it does                                                                                                                                                                                          |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `messaging.constants.ts`      | Conversation filters, delivery statuses, why someone can't write, limits (2000 characters, 30 a minute, page sizes) and error codes (`messages.*`).                                                   |
| `message-presence.service.ts` | Online status and typing: who may see whose status (both share theirs, no block either way), "last seen" stamps, who hears a change, and who hears typing. Used by the API and the WebSocket gateway. |
| `message-rules.ts`            | Pure rules: the tick for a message, who can write (restriction first, then a block or inactive account as "unavailable", then "notConnected"), unread counting and text checks.                       |

## Rules

| Rule                | Value                                                                                                                                                                                                                       |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Who can write       | Connected partners (an active partnership). Former partners stay readable with `canMessage: false` (`notConnected`).                                                                                                        |
| Blocks              | A block either way stops messages both ways. Both people see `unavailable`; the blocked person is never told.                                                                                                               |
| Restriction         | A Moderation "restrict" decision stops sending until it ends (`messages.restricted`, `meta.until`). Reading still works.                                                                                                    |
| Text                | Trimmed, 1 to 2000 characters.                                                                                                                                                                                              |
| Rate                | 30 messages a minute per sender (`messages.rate_limited`, 429, `meta.retryAt`).                                                                                                                                             |
| Ticks               | `sent` when stored, `delivered` when the recipient's app loads the list or the thread, `seen` when they mark the conversation read.                                                                                         |
| Archive             | A new message keeps an archived chat archived. Archived chats don't count on the badge.                                                                                                                                     |
| Delete for me       | Hides the message for that person only (`message_hides`), saved at once. `POST …/messages/:messageId/restore` undoes it.                                                                                                    |
| Search              | `GET /v1/messages/search?q=`: 2 to 100 characters, any case, every conversation the person is in, 20 a page (`before`). Hidden and removed messages are never found.                                                        |
| Online status       | "Online" or "Last seen …" only when both people show theirs (`users.show_online_status`, `GET/PATCH /v1/messages/presence`) and neither blocked the other.                                                                  |
| Typing              | `typing` over Socket.IO on `/chat`, checked and passed to the other person only; nothing stored.                                                                                                                            |
| Replies             | `replyToId` on send: a message of the same conversation that wasn't removed or deleted. Each message carries `replyTo` (the quote, 200 characters at most; its text is null once it is removed or deleted).                 |
| Edit                | `PATCH …/messages/:messageId`: the sender's own message, for 15 minutes, with the same rules as sending. Both people see "Edited". The earlier text goes to `message_edits`.                                                |
| Delete for everyone | `DELETE …/messages/:messageId/everyone`: the sender's own message, for 24 hours, can't be undone. `messages.deleted_at`: the text is null for both people, its reactions go, search and notification previews leave it out. |
| Reactions           | `PUT`/`DELETE …/messages/:messageId/reaction`: one of 👍 ❤️ 😂 😮 😢 🙏 per person per message (`message_reactions`), only while they can still write to each other. Not on removed or deleted messages.                    |
| Changed messages    | Edits, deletes for everyone and reactions send `message:updated` to both people. Error `messages.not_editable` (403): not theirs, removed or deleted, or the time has passed.                                               |
| Removed by StudiPod | `messages.removed_at`: the text is null for everyone.                                                                                                                                                                       |

Tables: `messages`, `message_hides`, `message_edits`, `message_reactions`, and
`user_report_messages` (which messages a report points at). Administrators never see message
text except through Moderation › Private messages (see `src/modules/moderation/README.md`),
which shows a reported message's text even after the sender deleted it for everyone, with its
earlier versions, so a report can't be undone by editing or deleting.

Group chats wait for a Groups module.
