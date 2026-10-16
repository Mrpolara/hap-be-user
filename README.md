# HAP backend

Run commands from `app/hap-be`. The Node version range is declared in
`package.json`. Copy `.env.example` to `.env`, supply provider credentials and
three independent random secrets of at least 32 characters, then install with
`npm ci` and build with `npm run build`.

## Authentication configuration

`JWT_ACCESS_TTL_SECONDS` and `JWT_REFRESH_TTL_SECONDS` are the token lifetime
settings. Remove obsolete `JWT_*_EXPIRES_IN`, `TWILIO_ENV`, and `TWILIO_DEV_OTP`
settings from deployment environments. Sessions expire with their refresh token.
Reusing a rotated refresh token revokes the session, including concurrent reuse.

`STATIC_OTP_ENABLED` defaults to `false` and accepts only literal `true` or
`false`. Production rejects `true`. In development or tests, enabling it skips
Twilio calls and accepts only the last six digits of the normalized E.164 phone.
It retains validation, throttling, suspension checks and session creation.
No universal development OTP is supported. Do not add OTP hints to mobile.

Postgres stores shared rate counters under HMAC keys using
`AUTH_RATE_LIMIT_SECRET`; all replicas must use the same secret. Limits are
60 requests/IP/minute across auth routes, send-OTP 10/IP/hour and
3/phone/15 minutes, and verify-OTP 5/phone/15 minutes. Rejected requests return
429 with `Retry-After`. Redis is not used for these counters.

Set `CORS_ORIGINS` to comma-separated exact browser origins. Empty denies browser
origins. Set `TRUST_PROXY` to the actual trusted proxy IPs/CIDRs when deployed
behind a proxy; the default is `false`. Wildcards and trust-all are rejected.
Swagger is available at `/api/docs` outside production and disabled in production.
All application routes require authentication except OTP send/verify, refresh,
and health routes. Firebase authentication now also requires a HAP bearer token
and a Firebase token with a verified email; its final sign-in design is pending.

Verify-OTP returns `data.user`, `roles`, `isNewUser`, `isOnboarded`, `accessToken`
and `refreshToken`. The legacy `customer` object and customer profile/address/
document routes were removed with approval because the app is unreleased.
Use `GET/PATCH /api/v1/users/me` and `GET/POST /api/v1/users/me/addresses` and
`/api/v1/users/me/documents`. The existing authenticated booking-list route
remains `/api/v1/customers/bookings`; no booking-creation flow is implemented.
Phone response fields are derived from the single stored `phone_e164` value.

## Release migrations

The current migration history is a fresh baseline for an empty database, under
the owner's temporary reset authorization. Do not apply it over the old schema
or treat that permission as permanent once real data exists.

After building, run `npm run migrate` once in the release step before starting
application replicas with `npm run start:prod`. The migration process holds a
Postgres advisory lock on the same connection used by Drizzle, serializing
concurrent release processes. Migration errors return a nonzero exit code.
The script uses `MIGRATION_DATABASE_URL`, falling back to `DATABASE_URL` when
omitted. Keep the migration connection in the release environment only.

Use a migration role with DDL privileges and a separate least-privilege runtime
role. Production grants and deployment configuration have not been verified.
Docker configuration is deferred: the existing Docker startup still runs
migrations and must be coordinated with the release step before deployment.
No production data migration has been performed by the Phase 0 tests.

## Local development database

The local setup uses the existing PostgreSQL 18 service at `127.0.0.1:5432` with
database `hap_development`. The ignored `.env` contains separate `hap_app` and
`hap_migrator` connection settings. Administrator credentials are not used by the
application. The fixture database below remains separate from development data.

User document numbers are encrypted with AES-256-GCM and user-bound associated
data. `DOCUMENT_ENCRYPTION_KEY` must contain 64 hex characters and must be kept
stable and backed up securely; replacing it without re-encrypting existing rows
will make document numbers unreadable. PAN storage is ciphertext-only and no
PAN-writing flow is implemented.

User uploads use the private Firebase Storage bucket named by
`FIREBASE_STORAGE_BUCKET`. The API issues five-minute, create-only signed PUT
URLs. In development and test, generated keys begin with `uat/`; production
keys begin with `users/`. Documents allow JPEG, PNG, or PDF up to 10 MiB;
profile images allow JPEG or PNG up to 5 MiB. Document and profile APIs validate
the caller-owned generated key, object metadata and content signature, then
return five-minute signed read URLs instead of storage keys. Bucket IAM/privacy
has not been verified from this repository and must make the bucket private.

Users have a `deleted_at` marker, and deleted users cannot log in or use existing
sessions. Account-deletion orchestration and object erasure are not implemented.
The selected policy removes ordinary access immediately and erases unneeded KYC
after one calendar year from its last substantive verification/rental use unless
a documented lawful hold applies. Background reads must not extend retention.
Confirm production applicability of this policy before launch.

## Schema review

Run `npm run schema:check` after migration. It prints catalog evidence and checks
legacy-table removal, derived phone/KYC-column removal, role history, normalized
foreign keys, and required constraints/indexes. Review these remaining semantic
items alongside the output; the script does not mathematically prove 3NF:

- Repeating roles, documents, addresses and booking extras have separate rows.
- User phone response formats and onboarding/KYC flags are derived.
- City attributes live in `cities`; role attributes live in `user_roles`.
- Owner profile attributes depend on `user_id`; identity is stored only in users.
- Booking price snapshots describe the historical transaction, not current rates.
- Generated registration normalization is an intentional indexed search key.
- Partial unique indexes preserve rejected/superseded document history and enforce
  one default address/primary vehicle image. Exclusions prevent overlapping holds.

Expired payment holds still require the Phase 5 expiry transition before their
exclusion-constrained interval can be reused. No expiry job is implemented here.

## Local verification

Use a disposable local PostgreSQL database named `hap_phase0_test`. The e2e
suite applies migrations and truncates fixture tables, so never point it at
application data. `TEST_DATABASE_URL` must name that database on localhost or
127.0.0.1. A Unix socket override is restricted to `/tmp`.
The default fixture connection uses user `vaidik`, socket `/tmp`, port `55432`;
set `TEST_DATABASE_URL` for another local installation. External Twilio and
Firebase clients are mocked; SQL, guards, services and HTTP handling are real.

```sh
npm run build
npm run lint
npm test -- --runInBand
npm run test:e2e -- --runInBand
```

The test scripts enable Jest's VM modules for the installed ESM dependencies.
The temporary local server is outside Docker; production Firebase bucket IAM,
proxy topology and database grants require separate verification.
