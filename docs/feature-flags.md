# Feature flags

No active feature flags. Mandatory functionality must always be available. Use simple environment booleans for implemented optional features; parse explicitly, default optional features off, test both settings when introduced.

| Candidate (not configured) | Introduce only when |
|---|---|
| ENABLE_OAUTH_MCP | Optional OAuth integration exists; if required by brief/client it becomes mandatory |
| ENABLE_VOICE_ORDERING | Voice implementation is usable |
| ENABLE_REORDER | Reorder flow is usable |
| ENABLE_PAYMENT_TEST_MODE | Test payment flow is implemented |

Other stretch candidates include durable memory, connector page and extra automated tests. Mandatory reliability takes precedence. Add name, default, owner, purpose, removal condition, environment example and test coverage to this document with each actual flag. No flag platform or flags for unimplemented features.
