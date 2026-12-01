# Health

**Status:** implemented.

**Responsibility:** liveness and readiness endpoints for Docker, Dokploy and uptime monitoring. Owns no data.

| Endpoint                   | Checks                                            | Use for                                               |
| -------------------------- | ------------------------------------------------- | ----------------------------------------------------- |
| `GET /api/v1/health/live`  | Nothing external: the process answers             | Docker `HEALTHCHECK` (restarts)                       |
| `GET /api/v1/health/ready` | PostgreSQL `SELECT 1` and Valkey `PING`, 2 s each | Uptime monitors and load balancers (503 if not ready) |

Neither route is rate limited or authenticated, and responses never include error details: a failure reports only which dependency is `down`.
