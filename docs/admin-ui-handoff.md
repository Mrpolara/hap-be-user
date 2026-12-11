# Admin UI developer handoff (Phase 0–2)

Backend-only contract for the admin panel. Auth: bearer JWT; roles are loaded
from the database on every request (`platform_admin`, `sub_admin`).

Response envelope: `{ success, message, data }`.

Collection GETs use the [admin list contract](./admin-list-contract.md):
`q`, `sortBy`, `sortOrder`, `page`, `limit` → `data: { items, page, limit, total }`.

Full product plan: [admin-backend-plan.md](./admin-backend-plan.md).
Phase status (0–2 complete, no Phase 3): [admin-phase-status.md](./admin-phase-status.md).
Ops cadence: [admin-ops.md](./admin-ops.md).

---

## Screen → API map

### Dashboard

| Screen | Method | Path | Roles |
|---|---|---|---|
| Ops counters | `GET` | `/api/v1/admin/dashboard` | platform_admin, sub_admin |

### Customer management

| Screen | Method | Path | Roles |
|---|---|---|---|
| Customer list | `GET` | `/api/v1/admin/customers` | platform_admin, sub_admin |
| Customer profile | `GET` | `/api/v1/admin/customers/:id` | platform_admin, sub_admin |
| Booking history | `GET` | `/api/v1/admin/bookings?customerId=` | platform_admin, sub_admin |
| Suspend / unsuspend | `POST` | `/api/v1/admin/users/:id/suspend`, `.../unsuspend` | platform_admin |

UI “Blocked” = `users.status = suspended` (no separate blocked enum).

### Owner management

| Screen | Method | Path | Roles |
|---|---|---|---|
| Owner list | `GET` | `/api/v1/admin/owners` | platform_admin, sub_admin |
| Owner profile | `GET` | `/api/v1/admin/owners/:id` | platform_admin, sub_admin |
| Set verification status | `PATCH` | `/api/v1/admin/owners/:id/verification-status` | platform_admin |
| Registered vehicles | `GET` | `/api/v1/admin/vehicles?ownerId=` | platform_admin, sub_admin |

`payoutAccountPresent` is boolean only (tokenized ref never returned).

### KYC & documents

| Screen | Method | Path | Roles |
|---|---|---|---|
| Document queue | `GET` | `/api/v1/admin/documents` | platform_admin |
| Verify / reject | `POST` | `/api/v1/admin/documents/:id/verify`, `.../reject` | platform_admin |
| Verification history | `GET` | `/api/v1/admin/documents/:id/history` | platform_admin |

History = current document view + `audit_logs` timeline for that document.
Empty timeline means no audit rows yet (not invented events).

### Vehicle management

| Screen | Method | Path | Roles |
|---|---|---|---|
| Vehicle list | `GET` | `/api/v1/admin/vehicles` | platform_admin, sub_admin |
| Vehicle detail | `GET` | `/api/v1/admin/vehicles/:id` | platform_admin, sub_admin |
| Approve / reject | `POST` | `/api/v1/admin/vehicles/:id/approve`, `.../reject` | platform_admin, sub_admin |
| Force inactive | `POST` | `/api/v1/admin/vehicles/:id/force-inactive` | platform_admin, sub_admin |

### Booking & payments

| Screen | Method | Path | Roles |
|---|---|---|---|
| Bookings list / detail | `GET` | `/api/v1/admin/bookings`, `.../:id` | platform_admin, sub_admin |
| Admin cancel | `POST` | `/api/v1/admin/bookings/:id/cancel` | platform_admin |
| Payments list / detail | `GET` | `/api/v1/admin/payments`, `.../:id` | platform_admin, sub_admin |
| Payouts ledger | `GET` | `/api/v1/admin/payouts` | platform_admin, sub_admin |

### Disputes

| Screen | Method | Path | Roles |
|---|---|---|---|
| Dispute queue | `GET` | `/api/v1/admin/disputes` | platform_admin, sub_admin |
| Resolve | `POST` | `/api/v1/admin/disputes/:id/resolve` | platform_admin, sub_admin |

### Reviews moderation

| Screen | Method | Path | Roles |
|---|---|---|---|
| Reviews inbox | `GET` | `/api/v1/admin/reviews` | platform_admin, sub_admin |
| Hide review | `POST` | `/api/v1/admin/reviews/:id/hide` | platform_admin, sub_admin |

### Staff & access

| Screen | Method | Path | Roles |
|---|---|---|---|
| Staff list | `GET` | `/api/v1/admin/staff` | platform_admin |
| Grant / revoke role | `POST` | `/api/v1/admin/users/:id/roles/grant`, `.../revoke` | platform_admin |

### Platform settings & tax

| Screen | Method | Path | Roles |
|---|---|---|---|
| Settings get / patch | `GET`/`PATCH` | `/api/v1/admin/platform-settings` | platform_admin |
| Tax rules | `GET` | `/api/v1/admin/tax-rules` | platform_admin |

`commission_bps` is store-only / reserved — **not deducted** in v1.

### Ops jobs

| Screen | Method | Path | Roles |
|---|---|---|---|
| Job status | `GET` | `/api/v1/admin/jobs` | platform_admin |
| Run now | `POST` | `/api/v1/admin/jobs/run-now` | platform_admin |

### Audit, erasure, feature catalog (Phase 2)

| Screen | Method | Path | Roles |
|---|---|---|---|
| Audit log viewer | `GET` | `/api/v1/admin/audit-logs` | platform_admin |
| Erasure eligibility | `GET` | `/api/v1/admin/erasure-report` | platform_admin |
| Feature catalog list | `GET` | `/api/v1/admin/features` | platform_admin, sub_admin |
| Feature create / patch | `POST`/`PATCH` | `/api/v1/admin/features`, `.../:id` | platform_admin |

Erasure report is **read-only** (`executed: false`). It never deletes.

Feature catalog auto-seeds default names when empty; CLI:
`npm run seed:master-features` (after `npm run build`). No pricing fields.

---

## Explicit Out (do not build as if real)

| Client idea | Why out |
|---|---|
| Owner wallet | No wallet product/API in v1 |
| Token / advance / remaining payments | Locked: ₹0 before owner approval, then one Razorpay capture |
| PBAC / Manager / Staff roles | Static `@Roles` only; no policy engine |
| Payment gateway secrets in UI | Razorpay keys stay in env/secrets |
| Commission **deduction** / platform fees | `commission_bps` reserved only |
| Real bank payout transfer / bank KYC provider | Ledger list only; transfer Later |
| Custom vehicle categories beyond moped/bike/car | Enum only |
| Hard-delete vehicles with history | Prefer force inactive |

---

## Bootstrap (ops, not admin UI)

```sh
npm run build
npm run migrate
npm run seed:india-tax-rule
npm run seed:admin
npm run seed:master-features   # optional; list GET also seeds if empty
```

Schedule the four ops jobs per [admin-ops.md](./admin-ops.md).
Postman: `app/postman/HAP-BE.postman_collection.json` → **Admin** folder.
