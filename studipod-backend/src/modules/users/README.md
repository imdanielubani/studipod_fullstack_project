# Users

**Status:** account deactivation rules and the erase job (account-deactivation.ts, account-erasure.service.ts).

**Responsibility:** The core account record shared by every actor: identity, email, status (active, suspended, blocked, deactivated), and account lifecycle.

**Will own:** User accounts. Exposes lookup helpers to other modules and never exposes password hashes.

Follow the module conventions in [backend-architecture.md](../../../docs/architecture/backend-architecture.md#module-conventions).
