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

Full product plan (all phases): [`admin-backend-plan.md`](./admin-backend-plan.md)
(also mirrored at repo `docs/admin-backend-plan.md` for local browsing; that
root `docs/` path is gitignored by beads).
Ops job cadence: [`admin-ops.md`](./admin-ops.md).
