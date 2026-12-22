# Security controls and operational requirements

Implemented code controls include bcrypt password verification, signed
admin/lab/staff cookies using `NEXTAUTH_SECRET`, process-local login throttling,
fail-closed middleware authorization, and an AES-256-GCM backup encryption
utility.

Required deployment configuration:

- Prefer `ADMIN_PASSWORD_HASH` over the legacy `ADMIN_PASSWORD` variable.
- Keep `NEXTAUTH_SECRET` at least 32 characters and rotate it through the
  deployment secret manager.
- Configure `ABDM_IDENTIFIER_ENCRYPTION_KEY`, `ABDM_IDENTIFIER_HASH_KEY`, and
  `ABDM_AUDIT_HMAC_KEY` before using those ABDM services.
- Configure `BACKUP_ENCRYPTION_KEY` before sharing or storing a backup.
- Never commit `.env`, key material, unencrypted database exports, or backup
  archives to source control.

The rate limiter is process-local. A shared Redis/Turso-backed limiter is
required when multiple application instances are deployed. Audit logging still
needs to be integrated into every sensitive read/write/export path before a
production security review.
