# Conversations

**Status:** in use by webapp Messages (`src/gateway/messages/`).

**Responsibility:** One-to-one conversation containers and each person's view of them.

| Table                  | What it holds                                                                                                                                                                      |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `conversations`        | One row per pair (`user_a_id < user_b_id`, the same order as partnerships) and when the last message was sent. Every current partner gets one, so new partners appear in the list. |
| `conversation_members` | Each person's own state: read up to (`last_read_at`), marked unread, muted and archived. The other person is never told.                                                           |

`conversation-pair.ts` orders a pair and finds the other person. Group conversations are not
built yet; they wait for a Groups module.
