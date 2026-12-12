# WebSocket gateway

The Socket.IO gateway process (`src/websocket.main.ts`, `dist/websocket.main.js`, `WS_PORT` 3001) and the publisher the API and worker emit with. See [websocket-architecture.md](../../docs/architecture/websocket-architecture.md).

| Path                                  | Role                                                                                                                                                                                                                      |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `events/realtime-events.ts`           | Namespaces, rooms, event names and payloads (ids only). The webapp and dashboard copy these.                                                                                                                              |
| `gateways/realtime-gateway.server.ts` | The gateway: HTTP server with `GET /health`, Socket.IO with CORS, the Valkey adapter, token checks per namespace, rooms, token expiry and presence. `listen(port)` / `close()` (the e2e test starts it on a random port). |
| `gateways/socket-auth.ts`             | Reads the token from `auth.token`, the `unauthorized` error, the expiry timer (60 seconds after the token expires).                                                                                                       |
| `adapters/redis-adapter.ts`           | The pub and sub Valkey clients of `@socket.io/redis-adapter`; a failed publish is logged and dropped.                                                                                                                     |
| `realtime-publisher.ts`               | `RealtimePublisher` and the global `RealtimeModule`: a Socket.IO server that never listens, attached to the adapter, used by the API and the worker. A no-op in unit tests.                                               |
| `presence.ts`                         | `ws:online:<userId>` sets in Valkey with a TTL heartbeat: the API marks a message delivered at once, and Messages shows "Online" (see `MessagePresenceService`).                                                          |
| `websocket.module.ts`                 | The gateway's Nest application context (config, database, Valkey, token services).                                                                                                                                        |

Clients only listen, except `typing {conversationId}` on `/chat`, which the gateway checks, throttles (2 s) and passes to the other person in that conversation. Every write goes through REST.
