# HAP backend

Run commands from `app/hap-be`. The Node version range is declared in
`package.json`. Copy `.env.example` to `.env`, supply provider credentials and
three independent random secrets of at least 32 characters, then install with
`npm ci` and build with `npm run build`.

## Engineering standards

These rules apply to every file touched in the rebuild. `src/health` is the
worked example of the comment shape. Product routes under `/api/v1` use the
envelope below. Health probes stay on the Terminus JSON contract because they
are outside that prefix and are called without a JWT.

### Comments

Intentional documentation uses only this block:

```ts
/*
 * Why this exists / what invariant it protects.
 * Side effects, auth expectations, money/state rules when relevant.
 */
```

Do not use `//` for design notes. Do not add JSDoc `@param` walls unless a
Swagger DTO already needs decorators. Put a block on each module, controller
(route group and auth), service public method, repository method that encodes
a SQL invariant, product-rule schema table or enum, job, script, webhook,
money or status transition, and every `FUTURE(HAP-commission)` site. Also
comment race conditions, locks, idempotency, PII handling, transaction
boundaries, and raw SQL. Do not restate the next line, leave commented-out
code, or keep a comment that no longer matches the code.

### Layering

Controller, then service, then repository. Controllers validate input, call
one service method, and return `apiSuccess`. Services own rules and open
multi-write transactions through `DatabaseTransaction`. Repositories run SQL
and do not throw Nest HTTP exceptions. Guards enforce authz and load roles
from the database.

### Envelope and exceptions

Success: `{ success: true, message, data }` from `apiSuccess` in
`src/common/http/api-envelope.ts`.

Error: `{ success: false, message, code, data? }` from
`AllExceptionsFilter` only. `code` is always set. Expected failures throw
`NotFoundError`, `ConflictError`, or `ValidationError` (and the existing
integrity exceptions). Do not `throw new Error` for an expected domain case.
DTO validation stays HTTP 422. Service `ValidationError` is HTTP 400.

### Review checklist

- The diff does not put business rules or queries in a controller.
- A multi-write path uses one service transaction, and the repository takes
  that handle.
- Expected failures are domain errors, and the error body includes `code`.
- New intent comments use the `/* */` block above.
- Money snapshots and payout math include `FUTURE(HAP-commission)` and do not
  invent a commission rate.
- No new `any`, no secrets in logs, no dead module or dependency.

### FUTURE(HAP-commission)

`platform_settings.commission_bps` and `bookings.commission_bps_snapshot` are
reserved and unused. Owner payout v1 does not deduct a platform share. When
product sets a rate, deduct it at payout calculation, treat Razorpay fees as
absorbed in that commission, and snapshot the basis points at payment capture.
Do not invent a rate.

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
3/phone/15 minutes, verify-OTP 5/phone/15 minutes, and discovery
60 requests/IP/minute. Rejected requests return 429 with `Retry-After`.
Redis is not used. OTP delivery is SMS only.

`PROMETHEUS_ENABLED` accepts only literal `true` or `false` and defaults to
`false`. The process binds the Prometheus exporter on `PROMETHEUS_PORT`
(default 9464) only when the setting is `true`.

Set `CORS_ORIGINS` to comma-separated exact browser origins. Empty denies browser
origins. Set `TRUST_PROXY` to the actual trusted proxy IPs/CIDRs when deployed
behind a proxy; the default is `false`. Wildcards and trust-all are rejected.
Swagger is available at `/api/docs` outside production and disabled in production.
All application routes require authentication except OTP send/verify, refresh,
health, public vehicle discovery (`GET /api/v1/vehicles` and
`GET /api/v1/vehicles/:id`), the location catalog
(`GET /api/v1/locations/countries`, `.../states`, and `.../cities`), and
`POST /api/v1/payments/razorpay/webhook`.
`POST /api/v1/locations/cities` requires a bearer token. It accepts
`countryCode`, `stateCode`, and `city` from that catalog and returns the
stored `cities.id` used by vehicle create. `GET /api/v1/admin/documents`
lists KYC documents for `platform_admin` (pending and under review when
`status` is omitted) with search, whitelist sort, filters, and pagination.
`GET /api/v1/admin/vehicles` lists vehicles for `platform_admin` and
`sub_admin` (pending verification when `status` is omitted) under the same
list contract. `GET /api/v1/admin/disputes` lists disputes for
`platform_admin` and `sub_admin` (open when `status` is omitted) with the
same contract. Phase 2 adds document verification history, owner
`verification_status` patch, reviews inbox list, audit log viewer, read-only
erasure report, and `master_features` catalog CRUD (no pricing). See
[`docs/admin-list-contract.md`](docs/admin-list-contract.md),
[`docs/admin-ui-handoff.md`](docs/admin-ui-handoff.md), and
[`docs/admin-ops.md`](docs/admin-ops.md).
The webhook is public and accepts a body only after the Razorpay signature
matches the raw bytes and `RAZORPAY_WEBHOOK_SECRET`. A bearer token on discovery is optional. When it
is valid, each vehicle includes `isFavorite`. Anonymous responses include
`rating` and `ratingCount` and omit favorite fields. An invalid bearer token
is rejected. Public `latitude` and `longitude` are rounded half away from zero
to 2 decimal places (a 0.01 degree grid, about 1.1 km). Owner and admin vehicle
reads keep the stored `numeric(9,6)` coordinates. `distanceKm` still uses
`earth_distance` on the stored point. A date filter hides a vehicle when a
booking or availability block overlaps that window under the same half-open
`tstzrange` rule as `bookings_no_overlap`. `pending_payment` keeps the vehicle
occupied until its status changes. `payment_deadline_at` and `hold_expires_at`
do not free it. Signed image URLs address the existing object key
`owners/{ownerId}/vehicles/{vehicleId}/images/{object}`. The JSON body does
not return `ownerId`. That key layout stays because owner uploads check the
prefix. Firebase authentication now also requires a HAP bearer token
and a Firebase token with a verified email; its final sign-in design is pending.

Verify-OTP returns `data.user`, `roles`, `isNewUser`, `isOnboarded`, `accessToken`
and `refreshToken`. The legacy `customer` object and customer profile/address/
document routes were removed with approval because the app is unreleased.
Use `GET/PATCH /api/v1/users/me` and `GET/POST /api/v1/users/me/addresses` and
`/api/v1/users/me/documents`. Customer favorites:
`GET/POST /api/v1/favorites` and `DELETE /api/v1/favorites/:vehicleId`. Reviews:
`POST/PATCH /api/v1/bookings/:bookingId/review` (create after completion; edit
only; no customer delete). `GET /api/v1/admin/reviews` lists the moderation
inbox; `POST /api/v1/admin/reviews/:id/hide` soft-hides a review for
`platform_admin` and `sub_admin`. Hidden rows stay stored and leave the public
rating aggregate. `sort=rating_desc` is optional on discovery.
The authenticated booking-list alias remains
`/api/v1/customers/bookings`; canonical booking routes live under `/api/v1/bookings`.
Phone response fields are derived from the single stored `phone_e164` value.

## Release migrations

The current migration history is a fresh baseline for an empty database, under
the owner's temporary reset authorization. Do not apply it over the old schema
or treat that permission as permanent once real data exists.

After building, run migrations once in the release step before starting
application replicas. The migration process holds
`pg_advisory_lock(hashtextextended('hap-be:migrations', 0))` on the same
connection used by Drizzle. Migration errors return a nonzero exit code.
The script uses `MIGRATION_DATABASE_URL`, falling back to `DATABASE_URL` when
omitted. Keep the migration connection in the release environment only.

```sh
npm run build
npm run migrate
npm run start:prod
```

The production image does not migrate on boot. Build the release target and
run it as a one-shot job:

```sh
docker build --target release -t hap-be-release .
docker run --rm --env-file .env hap-be-release
docker build --target production -t hap-be .
```

The default Docker target is `production` and its command is
`node dist/src/main.js`.

Use a migration role with DDL privileges and a separate least-privilege runtime
role. `npm run migrate` grants that runtime role (`DATABASE_URL` username)
`USAGE` on `public` and `SELECT`, `INSERT`, `UPDATE`, `DELETE` on every table
it owns, plus sequence usage. It does not grant DDL. `npm run schema:check`
connects as the runtime role, so it fails with `permission denied for table
users` until that grant has run. No production database has been reset.
`earthdistance` is not a trusted
extension. `CREATE EXTENSION IF NOT EXISTS earthdistance` succeeds for
`hap_migrator` only after a superuser has created it in that database.
Dropping `public` drops the extension. Do not drop it unless a superuser
can create it again:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS cube;
CREATE EXTENSION IF NOT EXISTS earthdistance;
```

`hap_phase0_test` on `127.0.0.1` was rebuilt from `drizzle/0000_baseline.sql`
while keeping `earthdistance`. `hap_development` can be migrated after a
superuser has created `earthdistance` there. Then:

```sh
npm run build
npm run migrate
```

## Local development database

The local setup uses the existing PostgreSQL 18 service at `127.0.0.1:5432` with
database `hap_development`. The ignored `.env` contains separate `hap_app` and
`hap_migrator` connection settings. Administrator credentials are not used by the
application. The fixture database below remains separate from development data.

User document numbers are encrypted with AES-256-GCM and user-bound associated
data. Vehicle document numbers use the same token, bound to the vehicle id.
API responses mask every digit of `documentNumber` and do not return
ciphertext. A vehicle number written before encryption is masked as legacy
plaintext and is not returned in full. `DOCUMENT_ENCRYPTION_KEY` must contain
64 hex characters and must be kept stable and backed up securely; replacing it
without re-encrypting existing rows will make document numbers unreadable.

Required vehicle documents are `platform_settings.required_vehicle_document_types`
for private vehicles and `required_commercial_vehicle_document_types` when
`commercial_use` is true. Defaults are `rc`, `insurance`, `puc`, plus
`commercial_permit` for commercial vehicles. Submit and admin approval read
those arrays. Changing them does not rewrite vehicles already reviewed.

User uploads use the private Firebase Storage bucket named by
`FIREBASE_STORAGE_BUCKET`. The API issues five-minute, create-only signed PUT
URLs. In development and test, generated keys begin with `uat/`; production
keys begin with `users/`. Documents allow JPEG, PNG, or PDF up to 10 MiB;
profile images allow JPEG or PNG up to 5 MiB. Document and profile APIs validate
the caller-owned generated key, object metadata and content signature, then
return five-minute signed read URLs instead of storage keys. Bucket IAM/privacy
has not been verified from this repository and must make the bucket private.

`DELETE /api/v1/users/me` sets `users.deleted_at` and revokes every session in
one transaction. Deleted users cannot verify OTP (403) or use an existing
access token (401). The phone row stays, so the same number cannot open a
second account while the soft-deleted row exists.

KYC retention is `platform_settings.kyc_retention_years` (default 1 calendar
year). `account_erasure_policy_confirmed` defaults to false. The erasure stub
(`npm run erasure:accounts`) reads both columns and does not delete ciphertext,
storage objects, or rows. It does not run a destructive erasure until that flag
is true, and this Phase 1 stub still does not erase after the flag is set.
Eligibility requires a soft-deleted user, an empty `users.lawful_hold_reason`,
and a configured number of calendar years after the later of the last document
`verified_at` and the last `active` or `completed` booking `end_time`. If
neither substantive use exists, the clock starts at `deleted_at`. Profile and
document reads do not write those anchors. Confirm production applicability
before setting `account_erasure_policy_confirmed`.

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

`POST /api/v1/bookings` creates `pending_owner_approval` and writes no payment.
The quote uses the daily rate. `GET /api/v1/bookings` and
`GET /api/v1/customers/bookings` return the same view: `startAt`, `endAt`, and
a vehicle summary without owner id or precise coordinates. `amountCharged` is
`0.00` until a capture.
`POST /api/v1/owners/bookings/:id/approve` moves that request to `pending_payment`
and copies `platform_settings.payment_deadline_minutes` onto `payment_deadline_at`.
Approve, reject, and unpaid cancel do not charge the customer.

`POST /api/v1/bookings/:id/payment-orders` is allowed only for the customer who
owns a `pending_payment` booking whose deadline has not passed. The body has no
amount. The order is the stored `total_amount` (rental + tax + deposit) in
paise. `RAZORPAY_KEY_ID` is returned for checkout. `RAZORPAY_KEY_SECRET` is not.
The same booking keeps one order. Capture happens only from
`payment.captured` after the signature check, and only when the webhook amount
matches that total. `amountCharged` then becomes the captured total.
`POST /api/v1/bookings/:id/check-in` moves `confirmed` to `active` at or after
the start. `POST /api/v1/owners/bookings/:id/complete` moves `active` to
`completed`. `vehicleOk: true` records owner acceptance.

Cancelling `confirmed` before the start refunds
`rental + tax - floor(rental * cancellation_fee_bps / 10000)` and the full
deposit as a separate refund. The basis points are the booking snapshot.
`0` refunds all rental and tax. Changing `platform_settings` later does not
change that snapshot. `active` and later statuses cannot be cancelled.

`npm run jobs:no-show` moves `confirmed` bookings whose start has passed and
which were never checked in to `no_show`. It does not refund rental or deposit
and it does not expire unpaid bookings. `npm run jobs:release-deposits`
refunds a held deposit after `completed` when the owner accepted the vehicle,
or when the booking's dispute-window snapshot has elapsed and no dispute is
`open`. A resolved dispute with a null or zero withhold, including a row
resolved with no amounts, refunds the full deposit. A positive withhold
refunds only the remainder and is not added to the owner payout. It does not
refund a `no_show` deposit and it does not take a cancellation fee from the
deposit.

`POST /api/v1/owners/bookings/:id/disputes` lets the vehicle owner open one
dispute after `completed` while that booking's dispute window is still open.
The booking row is locked in that transaction. An open dispute blocks deposit
release and payout creation. A customer receives 403. A second dispute or a
closed window is rejected. The booking stays `completed`.

`POST /api/v1/admin/disputes/:id/resolve` is limited to `platform_admin` and
`sub_admin` loaded from the database. It records the resolution and optional
deposit withhold and rental adjustment.

`npm run jobs:create-payouts` creates one pending payout and one payout item
when the booking is `completed`, `completed_at` plus
`dispute_window_days_snapshot` has elapsed, and no dispute is open.
`vehicle_accepted_at` does not make a payout eligible. The amount is the
rental snapshot minus a resolved payout adjustment. Commission is not
deducted and Razorpay fees are not charged to the owner.
`FUTURE(HAP-commission)` marks that calculation. `commission_bps` stays unused.

Run the expiry command about once a minute outside the API process:

```sh
npm run expire:booking-holds
```

`pending_payment` becomes `expired` when `payment_deadline_at` has passed.
`pending_owner_approval` becomes `expired` when its age passes
`platform_settings.owner_approval_deadline_minutes` (default 1440, 24 hours).
Changing that setting changes which open requests the next run expires.
The command does not read `hold_expires_at` and does not call a payment provider.

### Ops job schedule (bootstrap)

Schedule from the host (cron/systemd). Cadence and one-time seeds are
documented in [`docs/admin-ops.md`](docs/admin-ops.md):

| Script | Cadence |
|---|---|
| `npm run expire:booking-holds` | ~1 minute |
| `npm run jobs:no-show` | 5–15 minutes |
| `npm run jobs:release-deposits` | 5–15 minutes |
| `npm run jobs:create-payouts` | 5–15 minutes |
| `npm run seed:india-tax-rule` | once per database |
| `npm run seed:admin` | first platform_admin bootstrap |
| `npm run seed:master-features` | once per database when catalog empty |

## Local verification

Use a disposable local PostgreSQL database named `hap_phase0_test`. The e2e
suite applies migrations and truncates fixture tables, so never point it at
application data. `TEST_DATABASE_URL` must name that database on localhost or
127.0.0.1. A Unix socket override is restricted to `/tmp`.
The default fixture connection uses user `vaidik`, socket `/tmp`, port `55432`;
set `TEST_DATABASE_URL` for another local installation. External Twilio and
Firebase clients are mocked; SQL, guards, services and HTTP handling are real.

Later phases are accepted only when this gate is green on
`hap_phase0_test`. This repository does not currently ship a GitHub Actions
workflow under `.github/workflows`; run the commands below locally or wire them
into CI when ready.

```sh
npm run build
npm run lint
npm test -- --runInBand
npm run test:acceptance
```

The test scripts enable Jest's VM modules for the installed ESM dependencies.
The temporary local server is outside Docker; production Firebase bucket IAM,
proxy topology and database grants require separate verification.

## Load and conflict harnesses

These scripts boot a Nest test instance against `DATABASE_URL`. They are
development benchmarks, not production proof.

| Command | Purpose |
|---|---|
| `npm run seed:discovery-perf` | **Destructive.** `TRUNCATE`s catalog tables and inserts 50,000 active vehicles. Use only on a disposable database. |
| `npm run test:discovery-perf` | Concurrent anonymous discovery requests; prints `p95Ms`, `maxMs`, and `sloMet` against `DISCOVERY_LOAD_P95_SLO_MS` (default 750). |
| `npm run test:booking-conflict-perf` | Concurrent overlapping `POST /api/v1/bookings` on one vehicle; expects one hold and the rest `409`. Requires `STATIC_OTP_ENABLED=true`. |

Optional tuning env vars are documented in `.env.example`. When `.env` is
incomplete, the harness scripts backfill only missing secrets via
`scripts/benchmark-env.bootstrap.ts`; prefer a full `.env` for realistic runs.

## Payment webhook runbook

`POST /api/v1/payments/razorpay/webhook` is public. The handler verifies
`x-razorpay-signature` over the raw body with `RAZORPAY_WEBHOOK_SECRET` before
any booking write. Wrong signatures return 401. Replayed `payment.captured`
events for the same provider payment id are idempotent: the booking stays
`confirmed` and payment rows are not duplicated. Acceptance tests in
`test/app.e2e-spec.ts` cover signature failure, amount mismatch, and capture
replay.

## Environment configuration matrix

Validated in `src/config/env.validation.ts`. Required means the process refuses
to boot when the value is missing or invalid.

| Variable | Required | Default | development | test | production |
|---|---|---|---|---|---|
| `NODE_ENV` | no | `development` | `development` | `test` (e2e setup) | `production` |
| `PORT` | no | `3000` | local port | n/a (inject) | ingress port |
| `APP_HOST` | no | `0.0.0.0` | `0.0.0.0` | `0.0.0.0` | `0.0.0.0` |
| `LOG_LEVEL` | no | `info` | `info`/`debug` | `silent` in e2e | `info` |
| `DATABASE_URL` | **yes** | — | `hap_development` role | `hap_phase0_test` only | least-privilege runtime role |
| `MIGRATION_DATABASE_URL` | no | falls back to `DATABASE_URL` | migrator role | e2e uses same as test DB | release job only |
| `JWT_ACCESS_SECRET` | **yes** | — | ≥32 random chars | test fixtures | unique secret |
| `JWT_REFRESH_SECRET` | **yes** | — | ≥32 random chars | test fixtures | unique secret |
| `AUTH_RATE_LIMIT_SECRET` | **yes** | — | ≥32 shared across replicas | test fixtures | shared across replicas |
| `JWT_ACCESS_TTL_SECONDS` | no | `900` | ok | ok | tune per security policy |
| `JWT_REFRESH_TTL_SECONDS` | no | `2592000` | ok | ok | ok |
| `DOCUMENT_ENCRYPTION_KEY` | **yes** | — | 64 hex, stable | test constant | stable, backed up |
| `DISCOVERY_DEFAULT_RADIUS_KM` | no | `25` | ≤ `MAX` | ok | ok |
| `DISCOVERY_MAX_RADIUS_KM` | no | `100` | ok | ok | ok |
| `DISCOVERY_MAX_AVAILABILITY_DAYS` | no | `31` | ok | ok | ok |
| `STATIC_OTP_ENABLED` | no | `false` | may be `true` | `true` in e2e | **must be false** |
| `CORS_ORIGINS` | no | empty | exact dev origins | test origin | exact prod origins |
| `TRUST_PROXY` | no | `false` | `false` or CIDRs | `false` | real proxy CIDRs only |
| `PROMETHEUS_ENABLED` | no | `false` | usually `false` | `false` | `true` only when scraped |
| `PROMETHEUS_PORT` | no | `9464` | ok when enabled | n/a | internal bind |
| `FIREBASE_*` | **yes** | — | test project | mocked in e2e | production bucket |
| `TWILIO_*` | **yes** | — | dev project | mocked in e2e | live Verify |
| `RAZORPAY_KEY_ID` | **yes** | — | `rzp_test_*` | test key | `rzp_live_*` |
| `RAZORPAY_KEY_SECRET` | **yes** | — | server only | test secret | server only |
| `RAZORPAY_WEBHOOK_SECRET` | **yes** | — | server only | test secret | live webhook secret |

Swagger is served at `/api/docs` only when `NODE_ENV !== production`.
