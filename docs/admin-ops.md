# Admin / ops bootstrap (HAP backend)

Operators schedule these from `app/hap-be` after `npm run build`. This document
lists the **npm scripts** and **recommended cadence**. Exact cron/systemd unit
syntax depends on your host and is not prescribed here.

## Recurring jobs (required for money and status)

| Script | Cadence | Purpose |
|---|---|---|
| `npm run expire:booking-holds` | ~ every **1 minute** | Expire stale `pending_payment` (past payment deadline) and `pending_owner_approval` (past owner SLA). |
| `npm run jobs:no-show` | every **5–15 minutes** | Mark paid bookings past start with no check-in as `no_show`. |
| `npm run jobs:release-deposits` | every **5–15 minutes** | Refund held deposits after completed trips when dispute rules allow. |
| `npm run jobs:create-payouts` | every **5–15 minutes** | Create **pending** owner payout ledger rows after dispute window; no bank transfer yet. |

Run each as a one-shot process against the same env as the API (`DATABASE_URL`,
Razorpay secrets where deposit refunds need them, etc.). Do not run these
inside the Nest HTTP process unless you later add a secured admin run-now API.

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

Also keep `npm run migrate` in the release path before starting API replicas.
`npm run erasure:accounts` and `GET /api/v1/admin/erasure-report` are
**report-only** visibility; do not schedule them as destructive jobs.

## Do not schedule / do not expose in admin UI

- `seed:discovery-perf` (destructive truncate)
- Load/conflict harness scripts
- `seed:admin` and migrate as admin UI buttons (ops CLI only for Phase 0)
