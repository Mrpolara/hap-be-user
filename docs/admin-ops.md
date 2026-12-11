# Admin / ops bootstrap (HAP backend)

Operators schedule these from `app/hap-be` after `npm run build` and migrate.
This document lists the **npm scripts**, **migration prerequisite**, and
**recommended cadence**. Exact cron/systemd unit syntax depends on your host.

**Repo note:** there is no checked-in production cron, systemd timer, or Compose
service that runs these jobs. `docker/compose.dev.yml` is observability-only.
Scheduling is **host-manual** per environment; this file is the SSOT for what to
schedule.

## Migrate before jobs / admin job APIs

```sh
cd app/hap-be
npm run build
npm run migrate
```

`npm run migrate` applies all Drizzle SQL under `drizzle/`, including
`0010_job_runs.sql` (`job_runs` table + `job_run_status` enum). Admin
`GET /api/v1/admin/jobs` and `POST /api/v1/admin/jobs/run-now` require that
migration. Run migrate on every environment before relying on job status or
run-now.

## Recurring jobs (required for money and status)

| Script | Cadence | Purpose |
|---|---|---|
| `npm run expire:booking-holds` | ~ every **1 minute** | Expire stale `pending_payment` (past payment deadline) and `pending_owner_approval` (past owner SLA). |
| `npm run jobs:no-show` | every **5–15 minutes** | Mark paid bookings past start with no check-in as `no_show`. |
| `npm run jobs:release-deposits` | every **5–15 minutes** | Refund held deposits after completed trips when dispute rules allow. |
| `npm run jobs:create-payouts` | every **5–15 minutes** | Create **pending** owner payout ledger rows after dispute window; no bank transfer yet. |

Run each as a one-shot CLI process against the same env as the API
(`DATABASE_URL`, Razorpay secrets where deposit refunds need them, etc.).

**Primary path:** host cron / systemd timers (or your PaaS scheduler) calling the
npm scripts above.

**Recovery path:** `platform_admin` may trigger the same four jobs via
`POST /api/v1/admin/jobs/run-now` (persisted in `job_runs`, double-submit safe).
Do not replace the host schedule with UI/API-only runs — run-now is for ops
recovery when the schedule lagged or a single environment needs a kick.

Example shape (host-specific; verify on your scheduler):

```sh
# every minute
cd /path/to/app/hap-be && npm run expire:booking-holds

# every 10 minutes
cd /path/to/app/hap-be && npm run jobs:no-show
cd /path/to/app/hap-be && npm run jobs:release-deposits
cd /path/to/app/hap-be && npm run jobs:create-payouts
```

## One-time / bootstrap seeds

| Script | When | Purpose |
|---|---|---|
| `npm run seed:india-tax-rule` | **Once per database** after migrate | Inserts India GST 18% into `tax_rules` so quotes work. |
| `npm run seed:admin` | First `platform_admin` (and optional `sub_admin`) | Grants admin role to an existing verified phone user. See script usage / env prompts. |
| `npm run seed:master-features` | Once per database (or when empty) | Inserts default vehicle feature catalog names when `master_features` is empty. No pricing. `GET /admin/features` also seeds if empty. |

Typical bootstrap order per new environment:

```sh
npm run build
npm run migrate          # includes 0010_job_runs
npm run seed:india-tax-rule
npm run seed:admin
npm run seed:master-features   # optional; admin features list also seeds if empty
# then schedule the four recurring jobs on the host
```

`npm run erasure:accounts` and `GET /api/v1/admin/erasure-report` are
**report-only** visibility; do not schedule them as destructive jobs.

## Do not schedule / do not expose in admin UI

- `seed:discovery-perf` (destructive truncate)
- Load/conflict harness scripts
- `seed:admin` and migrate as admin UI buttons (ops CLI only)
