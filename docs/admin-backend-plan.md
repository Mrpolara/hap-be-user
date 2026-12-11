---
name: Admin backend support
overview: Define HAP admin features from the marketplace lifecycle plus the client admin tree, and implement backend admin APIs under non-negotiable NestJS production standards (DTO validation, RBAC, list query contracts, transactions, DRY/SOLID/ACID).
todos:
  - id: ops-cron-bootstrap
    content: Schedule four ops jobs + document tax seed and seed:admin bootstrap for each environment
    status: completed
  - id: admin-standards-kit
    content: Add shared admin list query DTO (search/sort/filter/pagination), paginated envelope helper, and coding checklist matching hap-be Nest standards
    status: completed
  - id: admin-upgrade-existing-lists
    content: Upgrade existing admin GET lists (documents, vehicles, disputes) to full search/sort/filter/pagination + RBAC review
    status: completed
  - id: admin-contract-doc
    content: Write admin API contract for UI developer (existing + Phase 1/2 routes) with client-screen mapping
    status: completed
  - id: admin-customers-owners
    content: Add admin customer/owner listing and profile with full list query contract
    status: completed
  - id: admin-users-roles
    content: Add suspend/unsuspend and grant/revoke platform_admin/sub_admin APIs with RBAC + transactions
    status: completed
  - id: admin-kyc-history
    content: Keep document verify/reject; add verification history via audit/document timeline; owner verification_status update API
    status: completed
  - id: admin-vehicles-ops
    content: Expand vehicle admin list/detail, availability blocks read, force inactive with standards
    status: completed
  - id: admin-bookings-payments
    content: Add admin bookings/payments list+detail+cancel-support with full list query contract and dashboard counters
    status: completed
  - id: admin-settings-tax-payouts
    content: Add platform_settings get/patch, tax_rules read, payouts ledger list under standards
    status: completed
  - id: admin-jobs-api
    content: Persist job runs; expose job status and secured run-now for the four scripts
    status: completed
  - id: admin-phase2-moderation
    content: Add reviews list, audit log read, erasure report, master_features seed+CRUD under standards
    status: completed
  - id: admin-postman-handoff
    content: Update Postman Admin folder and screen-to-API handoff for UI developer
    status: completed
isProject: false
---

> **Status (closeout):** Phases 0–2 complete. No Phase 3 in this plan.
> Living checklist: [`admin-phase-status.md`](./admin-phase-status.md).
> Host must still schedule the four ops jobs (docs-only; no repo cron).

# HAP admin panel — backend feature plan

## Who does what

- **Us (backend):** define admin features, build missing admin APIs, schedule ops jobs so the product actually runs, document the contract for the admin UI developer.
- **Other developer:** admin UI (consumes our APIs).
- **Other developer:** React Native app (out of this plan).
- **No separate admin app exists today.** Admin capability is APIs + CLI scripts in [`app/hap-be`](app/hap-be).

---

## Engineering standards (non-negotiable)

Every admin backend change is rejected as poor work if it skips these. They extend the existing hap-be rules in [`app/hap-be/README.md`](app/hap-be/README.md).

### 1. NestJS structure (Controller → Service → Repository)

| Layer | Must |
|---|---|
| **DTO / validation** | Request and query DTOs with `class-validator` / `class-transformer`. Global `AppValidationPipe` already rejects invalid input (422). No raw `body`/`query` typing as `any`. |
| **Controller** | Route group only: bind DTO, call **one** service method, return `apiSuccess`. No business rules, no SQL. Swagger decorators on admin routes. |
| **Service** | Owns rules, authorization side-effects (after guard), orchestration, money/status transitions. Throws domain errors (`NotFoundError`, `ConflictError`, `ValidationError`, `ForbiddenError`) — never ad-hoc `throw new Error` for expected cases. |
| **Repository** | SQL only. Accepts optional transaction handle. Does not throw Nest HTTP exceptions. |
| **Guards / “middleware”** | Global `JwtAuthGuard` + `RolesGuard`. Admin routes use `@Roles(...)`. No route without explicit role policy. |
| **Error handling** | Only `AllExceptionsFilter` shapes errors `{ success: false, message, code, data? }`. |
| **Logger** | `nestjs-pino` / `InjectPinoLogger`. Log outcomes and failures; never log secrets, OTP, raw document numbers, or full payout refs. |
| **Comments** | Intent `/* */` blocks on modules, controllers, public service methods, repository invariants, money/status transitions, jobs — same as README. |

### 2. RBAC (strict)

- Roles loaded from DB on each request (not trusted from JWT claims alone) — existing `RolesGuard` behavior.
- Every new admin endpoint declares `@Roles('platform_admin')` or `@Roles('platform_admin', 'sub_admin')` per the role matrix below.
- Missing `@Roles` on an admin controller = fail.
- Mutating staff/settings/jobs/suspend = `platform_admin` only.
- Service still re-checks ownership/entity existence; guard is necessary but not a substitute for domain checks.

### 3. Every admin GET list: search + sort + filter + pagination

Applies to **new** admin collection GETs and to **upgrading** existing ones (`/admin/documents`, `/admin/vehicles`, `/admin/disputes` today are status-only — that is below standard).

Shared contract (DRY helper DTO + paginated `data` shape):

- `q` — search across resource-relevant text/id fields (documented per resource)
- `sortBy` + `sortOrder` (`asc`\|`desc`) — whitelist of sortable columns only
- filters — every meaningful field for that resource (status, dates, foreign ids, role flags, etc.)
- `page` + `limit` (capped) — offset pagination for admin tables; response includes `items`, `page`, `limit`, `total`
- Single-resource GETs (`/:id`) are exempt from pagination; they still validate params (UUID pipes) and RBAC

Do not copy discovery’s cursor API for admin tables unless a list is proven too large; admin UX expects page totals.

### 4. Transactions (ACID)

Aligned with existing hap-be rule, enforced strictly on admin work:

- **Any multi-write** (status change + audit, role grant, suspend + session revoke, dispute resolve money fields, job run row + job body side effects) runs inside **one** `DatabaseTransaction` in the service; repositories use that handle.
- **Admin detail reads** that aggregate multiple tables for one consistent snapshot use a transaction (or a single query) so the UI does not see torn state.
- Repositories do not open a second connection and write outside the service transaction.
- Postgres statement atomicity is not an excuse to skip a transaction when two or more writes must commit together.

### 5. DRY / SOLID / production concepts

- **DRY:** shared admin list query base DTO, pagination mapper, role constants, envelope helpers — no copy-paste per controller.
- **SOLID:** thin controllers; services for rules; repositories for persistence; ports already used for Razorpay stay untouched unless payout work begins.
- **ACID:** see transactions above; unique/partial indexes and exclusion constraints remain the DB backstop.
- **Idempotency:** job run-now and mutating admin actions must be safe under double-submit (reuse existing patterns where present).
- **No `any`** in new admin domain code; no secrets in logs; no business rules in controllers.

### Review checklist (every PR)

- [ ] DTO validation on body/query/params
- [ ] Controller → Service → Repository only
- [ ] `@Roles` correct for the matrix
- [ ] List GET has search, sort whitelist, filters, pagination + total
- [ ] Multi-write / consistent multi-read uses `DatabaseTransaction`
- [ ] Domain errors + `apiSuccess` envelope
- [ ] Pino logger used where outcomes matter; no PII/secrets
- [ ] Intent `/* */` comments on new public methods / money paths
- [ ] Tests for service rules on new mutations
## Product use case (plain language)

HAP is an **India vehicle rental marketplace** (self-drive). It is **not** a taxi/ride app.

```mermaid
flowchart LR
  customer[Customer] -->|browses and requests| booking[Booking]
  owner[Owner] -->|lists vehicle| vehicle[Vehicle]
  admin[Admin] -->|approves KYC and vehicles| vehicle
  owner -->|approve or reject request| booking
  customer -->|pays rental plus GST plus deposit| razorpay[Razorpay]
  booking -->|trip then complete| money[Deposit and payout]
  owner -->|may open dispute| admin
  admin -->|resolve dispute| money
```

1. **Owner** creates a vehicle draft, uploads images/docs, submits for review.
2. **Admin** approves the vehicle → it appears in public discovery.
3. **Customer** requests dates (min 24 hours). Status: `pending_owner_approval`. **No money yet.**
4. **Owner** approves → `pending_payment` (payment deadline starts). Or rejects → `rejected`.
5. **Customer** pays one Razorpay order: rental + 18% GST + security deposit → `confirmed`.
6. At trip start, customer **check-in** → `active`. Owner **complete** (vehicle OK) → `completed`.
7. After a **dispute window** (default 7 days, snapshotted on the booking):
   - deposit can be refunded to customer
   - a **pending payout ledger row** can be created for the owner (bank transfer is **not** built yet)
8. If the owner opens a **dispute**, deposit release and payout creation freeze until **admin resolves** it.

Roles in DB today: `customer`, `owner`, `sub_admin`, `platform_admin`. Auth is phone OTP. First admin is granted by `npm run seed:admin`.

---

## Ops scripts explained (why the product needs them)

These are **not** “nice CLI tools.” Without them, money and status get stuck.

| Script | Plain meaning | If it never runs |
|---|---|---|
| `expire:booking-holds` | Auto-close stale requests: unpaid past payment deadline → `expired`; owner never answered within SLA (default 24h) → `expired` | Vehicles stay blocked; customers stuck waiting |
| `jobs:no-show` | Customer paid and trip start time passed, but never checked in → booking becomes `no_show`. Rental is kept; deposit stays held | Missed pickups never close |
| `jobs:release-deposits` | After completed trip (and no open dispute / window rules), refund the security deposit to the customer | Customer deposit never returns |
| `jobs:create-payouts` | After completed + dispute window + no open dispute, create a **pending** owner payout row (ledger only; no bank payout API yet) | Owner earnings never become payout records |
| `seed:india-tax-rule` | One-time: insert India GST 18% into `tax_rules` | New DBs cannot quote tax correctly |
| `seed:admin` | Bootstrap: grant `platform_admin` / `sub_admin` to a verified phone user | No admin can log into admin APIs |
| `erasure:accounts` | Report who is eligible for KYC erasure after soft-delete + retention years; **does not delete** | Ops visibility only; safe |
| `migrate` / `schema:check` | Deploy DDL / verify schema | Release ops, not admin UI |
| perf seeds/load tests | Bench only; discovery seed is destructive | **Never** expose in admin UI |

**Decision:** schedule the four jobs on the host (cron/systemd). Admin UI gets **status + manual “run now”** for recovery. Do **not** put `seed:admin`, migrate, or perf scripts in the admin UI.

---

## Client admin tree — mapped to reality

Client list is treated as the **UI information architecture**. Each row is classified against the current backend and locked product rules. No bluffing: if the code cannot do it, it is **Add**, **Later**, or **Reject/remap**.

Legend: **Have** = admin API exists · **Add** = include in this backend plan · **Partial** = data exists, API incomplete · **Out** = conflicts with locked product / no schema · **Later** = wanted, not v1

### 1. Customer Management

| Client item | Verdict | Plan mapping |
|---|---|---|
| Customer Listing | **Add** | `GET /admin/customers` (users with customer role / activity) |
| Customer Profile | **Add** | `GET /admin/customers/:id` — profile, phone, addresses summary |
| Account Status Active / Suspended | **Add** | `users.status` is only `active` \| `suspended`; suspend/unsuspend APIs |
| Account Status **Blocked** | **Remap** | No `blocked` enum. UI “Blocked” = same as `suspended` until product defines a real difference |
| Customer KYC Status | **Add** | Derived from `user_documents` (pending/verified/rejected), not a single user column |
| Customer Booking History | **Add** | Filter `GET /admin/bookings?customerId=` on customer detail |

### 2. Owner Management

| Client item | Verdict | Plan mapping |
|---|---|---|
| Owner Listing / Profile | **Add** | `GET /admin/owners`, `GET /admin/owners/:id` (`owner_profiles` + user) |
| Owner Account Status | **Add** | Same user suspend model |
| Owner KYC Status | **Partial → Add** | Document review via `/admin/documents`; also expose `owner_profiles.verification_status` with admin set verified/rejected |
| Owner Bank Account Status | **Partial → Add** | Only `payout_account_ref` exists (tokenized ref, not raw bank). Show: missing / present. No separate bank-verify workflow yet — admin can mark owner verification; raw bank KYC is **Later** with payout provider |
| Owner Registered Vehicles | **Add** | Vehicles for that owner on owner detail |
| Owner Wallet Overview | **Out** | No wallet product/API in v1 (locked earlier). Do not build fake wallet |

### 3. KYC & Document Verification

| Client item | Verdict | Plan mapping |
|---|---|---|
| Customer KYC Document Review Approve/Reject | **Have** | `/api/v1/admin/documents` |
| Request Re-submission | **Remap** | Reject with reason; user re-uploads (new row). No separate “request resubmission” status needed |
| Owner KYC Identity / Address / Docs | **Have/Add** | Same `user_documents` types (`identity`, `driving_license`, `address_proof`, …); filter by owner role on list/detail |
| Bank Account Verification | **Later** | Only payout ref today; real verification needs payout provider |
| Verification History | **Add** | Document status history + `audit_logs` reader |

### 4. Vehicle Management

| Client item | Verdict | Plan mapping |
|---|---|---|
| Vehicle Listing / Details | **Partial → Add** | Pending review **Have**; expand to all statuses + detail with images/docs |
| Vehicle Categories | **Remap** | Types are enum `moped` \| `bike` \| `car`, not a categories table. UI filter by `vehicleType`. Custom categories = **Later** |
| Vehicle KYV (RC / Insurance / docs) | **Partial → Add** | Required docs live on vehicle; listing approve checks them. Expose vehicle docs on admin vehicle detail; listing approve/reject **Have**. Per-doc admin verify endpoints if UI needs doc-level decisions beyond whole-listing approve |
| Vehicle Listing Approval | **Have** | `/api/v1/admin/vehicles` approve/reject |
| Vehicle Availability | **Add** | Read availability blocks on admin vehicle detail |
| Vehicle Suspension / Removal | **Add** | Admin force `inactive` (and keep rejected path). Soft “removal from discovery” = inactive; hard delete not recommended while bookings reference vehicle |

### 5. Booking Management

| Client item | Verdict | Plan mapping |
|---|---|---|
| All Bookings / Details / Status / History | **Add** | `GET /admin/bookings`, `GET /admin/bookings/:id` |
| Booking Payment Status | **Add** | From booking money fields + payments rows |
| Booking Cancellation | **Add** | Admin cancel support endpoint that reuses booking cancel rules (or support-only cancel with audit). No silent money edits |
| Ride Completion Status | **Remap** | Not ride-hailing. Show trip statuses: `confirmed` / `active` / `completed` / `no_show` |

### 6. Payment Management

| Client item | Verdict | Plan mapping |
|---|---|---|
| Customer Payments / Payment Transactions / Failures | **Add** | `GET /admin/payments` (+ filter failed). Source: `payments` / `refunds` tables |
| Token Payments / Full / Remaining | **Out** | Locked product: **₹0 before owner approval**, then **one** Razorpay capture of rental + GST + deposit. Do not build advance/token/remaining admin flows unless product is reopened |
| Deposit / refund visibility | **Add** | Show deposit status + refund rows on booking/payment detail (support for ops) |

### 7. Internal Staff & Access Management

| Client item | Verdict | Plan mapping |
|---|---|---|
| Super Admin (single) | **Remap** | Use `platform_admin`. “Single account” is ops policy (do not encode hard unique constraint unless client insists) |
| Admin / Sub-Admin Management | **Add** | Grant/revoke `platform_admin` and `sub_admin` (bootstrap still `seed:admin`) |
| Manager / Staff | **Later** | No roles in enum today |
| PBAC / Policy Management | **Later** | Code uses `@Roles` only; no policy engine. v1 keeps static role map |

### 8. Platform Settings

| Client item | Verdict | Plan mapping |
|---|---|---|
| General / Booking / Cancellation / Document / KYC-KYV config | **Add** | `GET/PATCH /admin/platform-settings` — deadlines, dispute window, cancel fee bps, required vehicle doc types, KYC retention, erasure flag |
| Tax / GST Configuration | **Add** | `GET /admin/tax-rules` + ensure India 18% seed |
| Platform Commission Settings | **Partial** | Field `commission_bps` exists but **unused**. Allow store/edit with UI label “reserved — not deducted yet”. Do **not** invent a rate or turn on deduction without a product decision |
| Platform Fee Settings | **Out** | No separate platform-fee schema |
| Payment Gateway Configuration | **Out of UI** | Razorpay keys stay in env/secrets. Admin must not edit secrets in browser |

### Extra (not in client tree, still required to run product)

| Item | Verdict | Why |
|---|---|---|
| Disputes queue | **Have** | Client tree omitted it; marketplace cannot settle deposits/payouts without it |
| Review hide / list | **Have / Add** | Moderation |
| Ops jobs status + run now | **Add** | Four scripts above |
| Dashboard counters | **Add** | Ops triage |
| Owner payouts ledger | **Add** | Client “bank” related; transfer still Later |
| `master_features` catalog | **Add** | Needed for vehicle features |
| Account erasure report | **Add** | Compliance visibility |

---

## Admin features for the UI developer (final set)

### A. Wire now (APIs exist)

1. KYC documents list / verify / reject — `/admin/documents*`
2. Vehicle listing approve / reject — `/admin/vehicles*`
3. Disputes list / resolve — `/admin/disputes*`
4. Review hide — `/admin/reviews/:id/hide`

### B. Phase 1 backend (must add)

5. Customers list + profile + KYC summary + booking history link
6. Owners list + profile + KYC/verification + payout-ref status + registered vehicles
7. Suspend / unsuspend user (Active/Suspended; UI may label Suspended as Blocked)
8. Staff: list admins; grant/revoke `platform_admin` / `sub_admin`
9. Vehicles: list all statuses + detail (docs, images) + availability blocks + force inactive
10. Bookings: list/detail/payment+deposit state + admin cancel using existing money rules + audit
11. Payments: transaction list + failures + refunds view
12. Platform settings get/patch + tax rules read
13. Payouts ledger list (pending/paid/failed — transfer not implemented)
14. Dashboard summary counters
15. Jobs: last-run status + run-now for the four ops scripts

### C. Phase 2 backend

16. Owner `verification_status` admin update (if kept separate from docs)
17. Verification history (audit + document timeline)
18. Reviews list inbox
19. Audit log viewer
20. Erasure eligibility report
21. `master_features` seed + admin CRUD
22. Optional: per-vehicle-document verify endpoints if listing-level approve is not enough for UI

### D. Explicitly out / later (tell UI developer not to build as if real)

- Owner wallet
- Token / advance / remaining payment admin flows
- Manager/Staff roles + PBAC
- Payment gateway secret configuration in UI
- Commission **deduction** and separate platform fees
- Real bank payout transfer / bank KYC provider flow
- Custom vehicle category master (beyond moped/bike/car enum)
- Hard-delete vehicles with history

---

## Role split (v1 locked)

| Capability | `platform_admin` | `sub_admin` |
|---|---|---|
| KYC verify/reject | yes | no (current API) |
| Vehicle approve/reject / force inactive | yes | yes |
| Dispute resolve | yes | yes |
| Review hide | yes | yes |
| Customer/owner/booking/payment/payout read | yes | yes |
| Suspend users, grant roles, settings, jobs, tax/erasure | yes | no |

PBAC / Manager / Staff wait for a later phase.

---

## Backend work plan (our scope)

### Phase 0 — Product runs without admin UI + standards kit

- Host cron: `expire:booking-holds` (~1 min); `jobs:no-show`, `jobs:release-deposits`, `jobs:create-payouts` (every 5–15 min).
- `seed:india-tax-rule` once per DB; `seed:admin` for first `platform_admin`.
- **Standards kit first:** shared admin list query DTO (search/sort/filter/page/limit), paginated response helper, documented sortable/filterable fields convention.
- Upgrade existing admin list GETs (documents, vehicles, disputes) to the list contract so new work does not diverge.
- Admin API contract doc for UI developer (client tree → route map above), including list query params.

### Phase 1 — APIs that match client sections 1–6 + 8 (operable core)

New/extended routes under `/api/v1/admin/...`. Every route follows the Engineering standards section. Every collection GET uses the shared list contract.

- Customers / owners list+detail
- Users suspend/unsuspend; roles grant/revoke
- Vehicles list/detail/availability/force-inactive
- Bookings list/detail/cancel-support
- Payments list (+ failures)
- Platform settings get/patch; tax rules get
- Payouts list; dashboard summary
- Jobs status + run-now + persisted run rows

### Phase 2 — KYC history, staff polish, catalog, retention

- Verification history / audit logs / erasure report
- Owner verification_status endpoint
- Reviews list; master_features
- Handoff: Postman Admin folder + screen→API map + explicit Out list

---

## Acceptance criteria

- Four ops jobs scheduled; product statuses/money move without humans.
- Client sections 1–6 and 8 are either **Have**, **Add** in Phase 1/2, or explicitly **Out/Later** with a reason the UI developer can follow.
- **Every admin change passes the Engineering standards review checklist** (Nest layers, DTO validation, RBAC `@Roles`, list search/sort/filter/pagination, transactions on multi-write, DRY/SOLID/ACID, logger, envelopes).
- Existing admin list endpoints upgraded to the same list contract.
- No wallet, token/remaining payments, PBAC, or gateway secrets invented.
- `commission_bps` editable only as reserved; no deduction until product sets a live rate.
- `blocked` is not a new DB status in v1; maps to `suspended`.
- Disputes + jobs remain first-class even though the client tree omitted them.

## Key files

- [`app/hap-be/src/modules/admin/`](app/hap-be/src/modules/admin/)
- [`app/hap-be/src/modules/disputes/`](app/hap-be/src/modules/disputes/), [`reviews/`](app/hap-be/src/modules/reviews/), [`payments/`](app/hap-be/src/modules/payments/), [`payouts/`](app/hap-be/src/modules/payouts/)
- [`app/hap-be/src/database/schema/platform-settings.ts`](app/hap-be/src/database/schema/platform-settings.ts), [`owner-profiles.ts`](app/hap-be/src/database/schema/owner-profiles.ts)
- Scripts: [`app/hap-be/scripts/`](app/hap-be/scripts/), [`package.json`](app/hap-be/package.json)
- Rules authority: [`app/hap-be/README.md`](app/hap-be/README.md)
