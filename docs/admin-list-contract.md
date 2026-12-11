# Admin list API contract (Phase 0)

For the admin UI developer. Response envelope remains
`{ success, message, data }`. Collection `data` shape:

```json
{
  "items": [ /* resource rows */ ],
  "page": 1,
  "limit": 20,
  "total": 41
}
```

Shared query params on every upgraded list:

| Param | Type | Default | Notes |
|---|---|---|---|
| `q` | string ≤100 | — | Resource-specific search (see below) |
| `sortBy` | string | resource default | Whitelist only; invalid → 422 |
| `sortOrder` | `asc` \| `desc` | `desc` | |
| `page` | int ≥1 | `1` | Offset pagination |
| `limit` | int 1–100 | `20` | Capped at 100 |

RBAC is unchanged. Mutation routes (verify/reject/approve/resolve) are unchanged.

---

## `GET /api/v1/admin/documents`

**Roles:** `platform_admin` only.

| Param | Notes |
|---|---|
| `status` | Document status enum. **Omit → `pending` + `under_review`** |
| `documentType` | `identity` \| `driving_license` \| `address_proof` \| `other` |
| `userId` | UUID |
| `sortBy` | `createdAt` (default), `updatedAt`, `reviewedAt`, `status`, `documentType` |
| `q` | Exact `userId` if UUID; else ILIKE on user phone / first / last name. **Not** document numbers. |

---

## `GET /api/v1/admin/vehicles`

**Roles:** `platform_admin`, `sub_admin`.

| Param | Notes |
|---|---|
| `status` | Vehicle status enum. **Omit → `pending_verification`** |
| `vehicleType` | `moped` \| `bike` \| `car` |
| `ownerId` | UUID |
| `cityId` | UUID |
| `sortBy` | `submittedAt` (default), `createdAt`, `updatedAt`, `reviewedAt`, `status`, `dailyRate`, `brand` |
| `q` | Exact vehicle `id` if UUID; else ILIKE brand/model/normalized registration |

---

## `GET /api/v1/admin/disputes`

**Roles:** `platform_admin`, `sub_admin`.

| Param | Notes |
|---|---|
| `status` | `open` \| `resolved`. **Omit → `open`** |
| `bookingId` | UUID |
| `openedBy` | UUID (owner who opened) |
| `sortBy` | `openedAt` (default), `resolvedAt`, `status` |
| `q` | Exact dispute/booking id if UUID; else ILIKE on `reason` |

---

---

## Phase 1 routes (summary)

| Route | Roles | Notes |
|---|---|---|
| `GET /admin/customers`, `GET /admin/customers/:id` | platform_admin, sub_admin | List contract; KYC + booking summary |
| `GET /admin/owners`, `GET /admin/owners/:id` | platform_admin, sub_admin | List contract; verification + payout-ref present + vehicles |
| `GET /admin/staff` | platform_admin | Staff holders list |
| `POST /admin/users/:id/suspend`, `.../unsuspend` | platform_admin | Revokes sessions on suspend |
| `POST /admin/users/:id/roles/grant`, `.../revoke` | platform_admin | `platform_admin` / `sub_admin` only |
| `GET /admin/vehicles/:id` | platform_admin, sub_admin | Images/docs + availability blocks |
| `POST /admin/vehicles/:id/force-inactive` | platform_admin, sub_admin | Not for pending_verification |
| `GET /admin/bookings`, `GET /admin/bookings/:id` | platform_admin, sub_admin | List contract |
| `POST /admin/bookings/:id/cancel` | platform_admin | Reuses cancel money rules + audit |
| `GET /admin/payments`, `GET /admin/payments/:id` | platform_admin, sub_admin | Failures via `status=failed`; refunds on detail |
| `GET /admin/payouts` | platform_admin, sub_admin | Ledger only; no transfer |
| `GET/PATCH /admin/platform-settings` | platform_admin | `commission_bps` store-only / reserved |
| `GET /admin/tax-rules` | platform_admin | Read-only |
| `GET /admin/dashboard` | platform_admin, sub_admin | Ops counters |
| `GET /admin/jobs`, `POST /admin/jobs/run-now` | platform_admin | Persisted runs; double-submit safe |

---

## Phase 2 routes (summary)

| Route | Roles | Notes |
|---|---|---|
| `GET /admin/documents/:id/history` | platform_admin | Document view + audit timeline |
| `PATCH /admin/owners/:id/verification-status` | platform_admin | `under_review` \| `verified` \| `rejected` + audit |
| `GET /admin/reviews` | platform_admin, sub_admin | List contract; hide remains `POST .../hide` |
| `GET /admin/audit-logs` | platform_admin | Filters: actorId, entityType, entityId, action, createdFrom/To |
| `GET /admin/erasure-report` | platform_admin | Read-only; never deletes |
| `GET /admin/features` | platform_admin, sub_admin | List contract; seeds defaults if empty |
| `POST /admin/features`, `PATCH /admin/features/:id` | platform_admin | Catalog CRUD; no pricing; deactivate via `isActive: false` |

Screen → API map + Out list: [`admin-ui-handoff.md`](./admin-ui-handoff.md).

Full product plan (all phases): [`admin-backend-plan.md`](./admin-backend-plan.md)
(also mirrored at repo `docs/admin-backend-plan.md` for local browsing; that
root `docs/` path is gitignored by beads).
Phase status: [`admin-phase-status.md`](./admin-phase-status.md).
Ops job cadence: [`admin-ops.md`](./admin-ops.md).
