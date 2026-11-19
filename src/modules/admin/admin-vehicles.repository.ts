import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { auditLogs, vehicles } from '@/database/schema';

@Injectable()
export class AdminVehiclesRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    listPending() {
        return this.db
            .select()
            .from(vehicles)
            .where(eq(vehicles.status, 'pending_verification'));
    }

    /*
     * Updates one pending vehicle and writes the matching audit row.
     * The caller must pass the service transaction. A vehicle that is no longer
     * pending matches zero rows; the service turns that into NotFoundError.
     */
    async review(
        actorId: string,
        vehicleId: string,
        status: 'active' | 'rejected',
        reason: string | null,
        tx: DrizzleDbOrTx,
    ) {
        const [vehicle] = await tx
            .update(vehicles)
            .set({
                status,
                reviewedAt: new Date(),
                reviewedBy: actorId,
                rejectionReason: reason,
                updatedAt: new Date(),
            })
            .where(
                and(
                    eq(vehicles.id, vehicleId),
                    eq(vehicles.status, 'pending_verification'),
                ),
            )
            .returning();
        if (!vehicle) return undefined;
        await tx.insert(auditLogs).values({
            actorId,
            action:
                status === 'active' ? 'vehicle.approved' : 'vehicle.rejected',
            entityType: 'vehicle',
            entityId: vehicleId,
            metadata: reason ? { reason } : null,
        });
        return vehicle;
    }
}
