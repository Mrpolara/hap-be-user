# Admin backend phase status

**Verdict:** There is **no Phase 3** in the plan. Phases **0–2 are complete**
(APIs, list contract, Postman Admin folder, UI handoff). Remaining work is
**ops-manual** (host scheduling) or **explicitly out / later** product scope.

Plan source: [admin-backend-plan.md](./admin-backend-plan.md).  
UI contract: [admin-ui-handoff.md](./admin-ui-handoff.md).  
Ops: [admin-ops.md](./admin-ops.md).

---

## Phase checklist

| Phase | Scope | Status |
|---|---|---|
| **0** | Standards kit; upgrade documents/vehicles/disputes lists; ops docs + seeds; UI list contract | **Done** |
| **1** | Customers/owners/staff/vehicles/bookings/payments/settings/payouts/dashboard/jobs | **Done** |
| **2** | KYC history, owner verification, reviews inbox, audit, erasure report, `master_features`, Postman/UI handoff | **Done** |
| **3+** | — | **Not planned** |

Optional plan item (Phase 2 #22): per-vehicle-document verify endpoints —
**not required** while listing-level approve/reject covers KYV; leave until UI asks.

---

## Plan frontmatter todos

| Todo id | Status | Notes |
|---|---|---|
| `ops-cron-bootstrap` | **Done (docs)** | Cadence + migrate `0010_job_runs` + seeds documented. **Host must still schedule** the four jobs; repo has no production cron/systemd. |
| `admin-standards-kit` | Done | Shared list DTO + pagination helper |
| `admin-upgrade-existing-lists` | Done | documents / vehicles / disputes |
| `admin-contract-doc` | Done | list contract + UI handoff |
| `admin-customers-owners` | Done | |
| `admin-users-roles` | Done | |
| `admin-kyc-history` | Done | history + owner verification_status |
| `admin-vehicles-ops` | Done | |
| `admin-bookings-payments` | Done | + dashboard |
| `admin-settings-tax-payouts` | Done | |
| `admin-jobs-api` | Done | `job_runs` + status + run-now |
| `admin-phase2-moderation` | Done | |
| `admin-postman-handoff` | Done | |

---

## Explicit remaining (do not invent as next phase)

### Ops manual (environment owners)

1. Run `npm run migrate` (includes `0010_job_runs`) on each environment.
2. Run `seed:india-tax-rule`, `seed:admin`, optionally `seed:master-features`.
3. Schedule the four recurring jobs on the **host** (cron/systemd/PaaS). See [admin-ops.md](./admin-ops.md).

### Future product (out of this plan)

- Owner wallet
- Token / advance / remaining payment admin flows
- Manager/Staff roles + PBAC
- Payment gateway secrets in UI
- Commission **deduction** / separate platform fees
- Real bank payout transfer / bank KYC provider
- Custom vehicle categories beyond moped/bike/car
- Hard-delete vehicles with history

---

## Closeout audit (2026-12-11)

Inventory of admin controllers vs plan A/B/C: routes present and wired in
`AdminModule` (+ reviews/disputes modules). No missing Phase 0–2 route found.
No new product APIs added in closeout; docs-only gap fixes for ops clarity and
status visibility.
