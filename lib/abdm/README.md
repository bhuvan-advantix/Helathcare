# ABDM database-readiness foundation

The database migrations in `drizzle/0001_abdm_database_foundation.sql` and
`drizzle/0002_abdm_readiness_completion.sql` are additive. They do not alter,
truncate, or delete existing application tables or rows.

Before enabling identifier or audit helpers, configure secrets outside the
database and outside source control:

- `ABDM_IDENTIFIER_ENCRYPTION_KEY`: 32-byte hex or base64 key
- `ABDM_IDENTIFIER_HASH_KEY`: required separate 32-byte hex or base64 key; it must not reuse `ABDM_IDENTIFIER_ENCRYPTION_KEY`
- `ABDM_AUDIT_HMAC_KEY`: 32-byte hex or base64 key

Generate a key with Node:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

`identifier-security.ts` encrypts identifiers with AES-256-GCM and creates a
keyed SHA-256 lookup hash. `consent.ts` fails closed when no active consent
matches the patient, requester, purpose, and date range. `audit.ts` records a
hash-chained event. `secure-export.ts` is the protected export entry point;
future ABDM API routes must use it rather than calling an adapter directly.

These helpers do not claim ABDM certification or implement ABDM gateway APIs.
