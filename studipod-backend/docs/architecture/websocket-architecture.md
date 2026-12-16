# WebSocket architecture

> **Status:** built. The gateway is `src/websocket.main.ts` (`dist/websocket.main.js`, service `websocket`, port `WS_PORT` 3001). Code lives in [`src/websocket/`](../../src/websocket/README.md).

## Process and routing

- Real-time traffic runs in the **WebSocket gateway** process (`websocket` service, port 3001, `ws.<domain>`), separate from the REST API, so idle sockets do not consume API capacity.
- The gateway is a Nest application context (no HTTP API) with a plain Node HTTP server that serves Socket.IO and `GET /health`.
- Cloudflare proxies WebSockets; Traefik routes `ws.<domain>` to the gateway with sticky cookies so the long-polling fallback works across replicas.
- Clients connect with `io(`${WS_URL}/<namespace>`, { auth: { token }, transports: ['websocket', 'polling'] })`. CORS allows the same origins as the API (`CORS_ALLOWED_ORIGINS`).

## Authentication

1. The client sends its access token in the handshake `auth.token` (never the query string, which ends up in logs).
2. Namespace middleware verifies it exactly like REST: the candidate token (`CandidateSessionService.authenticate`) for `/chat` and `/notifications`, the admin token (`AdminSessionService.authenticate`) for `/admin`. A missing, bad, revoked or idle token gets `connect_error` with `message: 'unauthorized'` and no reason.
3. The socket joins its rooms on connection. Clients never join rooms themselves. The only client-to-server event is `typing` on `/chat` (see Typing).
4. A socket is disconnected 60 seconds after its access token expires. The client refreshes over REST and reconnects with the new token.

## Namespaces, rooms and events

Events are delivery hints: payloads carry ids only and the clients re-sync over REST. Types live in `src/websocket/events/realtime-events.ts`.

| Namespace        | Rooms                                                                                           | Events                                                                                                                                                                                                           |
| ---------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/chat`          | `user:<userId>`                                                                                 | `message:created {conversationId, messageId}`, `message:updated {conversationId, messageId}`, `conversation:updated {conversationId}`, `presence:updated {userId}`, `typing {conversationId}`                    |
| `/notifications` | `user:<userId>`                                                                                 | `notification:created {id, unreadCount}`, `notification:read {unreadCount}`, `notification:deleted {ids, unreadCount}` (ids null = cleared up to a time), `session:updated {sessionId}`, `standing:updated {}`                                                                                |
| `/admin`         | `admin:<adminId>`, `admin:broadcast`, `admin:moderation`, `admin:notifications`, `admin:groups` | `moderation:summary {open}` (to `admin:moderation`), `notifications:failed {deliveryId}` (to `admin:notifications`), `groups:summary {openReports}` (to `admin:groups`, when a group report is sent or resolved) |

- `admin:moderation` holds admins with `moderation.manage` or `moderation.messages`; `admin:notifications` holds admins with `notifications.view`; `admin:groups` holds admins with `groups.view` (each a subset of `admin:broadcast`).
- In a study group's chat `message:created` and `message:updated` go to every member, and `conversation:updated` goes to the members when someone joins, leaves or is removed, roles or the group change, or StudiPod suspends, restores or deletes it. Groups have no typing or online status.
- `message:created` goes to both people; `message:updated` to the sender when the recipient's app received or read it, to the person who deleted a message for themselves, and to both people when a message is edited, deleted for everyone or reacted to; `conversation:updated` for mute, archive, mark unread, read, blocks, messaging restrictions, and a message request accepted (both people) or deleted (only the person who deleted it). A message request's message isn't marked delivered when the recipient is online.

- `presence:updated` goes to everyone the person has a conversation with (not across a message request that hasn't been accepted) when their first `/chat` socket opens or their last one closes, and to them and those people when they change "show online status" or "read receipts" (`PATCH /v1/messages/presence`). Clients reload the conversation list, which carries `partner.presence`.

## Writes go through REST

The API persists to PostgreSQL, then publishes through `RealtimePublisher` (`src/websocket/realtime-publisher.ts`): a Socket.IO server that never listens, attached to the same Valkey adapter. The worker uses the same publisher. Publishing never fails a request: while Valkey is down events are dropped and logged, and the apps fall back to polling.

## Presence

While a candidate has a `/chat` socket, the gateway keeps the Valkey set `<REDIS_KEY_PREFIX>ws:online:<userId>` (socket ids, 90 second TTL refreshed every 30 seconds). The API reads it when a message is stored: if the recipient is connected, the message is marked delivered at once and the sender gets `message:updated`.

Messages shows it as "Online", else "Last seen …" from `users.last_seen_at` (stamped when the first socket opens and the last one closes). It is shown between two people only when both have `users.show_online_status` on (off hides yours and everyone else's from you) and neither blocked the other; otherwise `partner.presence` is null (`MessagePresenceService`, `src/modules/messaging/message-presence.service.ts`).

## Typing

A client sends `typing {conversationId}` on `/chat` while its composer changes (at most every 2 seconds). The gateway drops anything sooner than 2 seconds after the last one for that conversation, checks the sender is in the conversation, that they are partners or accepted a message request, and that neither person blocked the other (cached per socket for a minute), and emits `typing {conversationId}` to the other person's room only. Clients show "… is typing" for 4 quiet seconds, or until the message arrives. Nothing is stored.

## Scaling

- `@socket.io/redis-adapter` on Valkey (key `<REDIS_KEY_PREFIX>socket.io`) broadcasts events across gateway replicas and environments sharing a Valkey never see each other's events.
- Capacity per replica is set by load testing (Artillery Socket.IO engine), not assumed.
