# Administration

**Status:** accounts, roles, permissions and the audit log exist (used by administrator authentication). Administrator management screens and endpoints are not built yet.

**Responsibility:** everything the Admin Dashboard needs that candidates must never reach. All routes are served under `/api/v1/admin/*` and require an administrator token plus a permission check (`AdminAuthGuard` + `PermissionsGuard` from the authentication module).

| Submodule         | Responsibility                                                                         |
| ----------------- | -------------------------------------------------------------------------------------- |
| `administrators/` | Administrator accounts (separate from candidate accounts) with resolved access         |
| `roles/`          | Named roles that group permissions (`super-admin` is maintained automatically)         |
| `permissions/`    | Permission catalogue (`<area>.<action>`, matching the dashboard) and its start-up sync |
| `audit-logs/`     | Append-only record of privileged and security-relevant actions                         |

See [authentication-architecture.md](../../../docs/security/authentication-architecture.md) and [security-standards.md](../../../docs/security/security-standards.md#audit-logging).
