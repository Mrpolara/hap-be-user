/*
 * Statuses that hold a vehicle inside bookings_no_overlap.
 * Discovery and booking inventory checks must use this same set.
 * expired, rejected, cancelled, completed, no_show, and disputed do not
 * hold the vehicle.
 * hold_expires_at does not release a row; only leaving this set does.
 */
export const INVENTORY_HOLDING_STATUSES = [
    'pending_payment',
    'pending_owner_approval',
    'confirmed',
    'active',
] as const;

export type InventoryHoldingStatus =
    (typeof INVENTORY_HOLDING_STATUSES)[number];

/*
 * Literal list for the discovery SQL string. Built from the statuses above
 * so the two checks cannot drift.
 */
export const INVENTORY_HOLDING_STATUS_SQL = INVENTORY_HOLDING_STATUSES.map(
    (status) => `'${status}'`,
).join(', ');
