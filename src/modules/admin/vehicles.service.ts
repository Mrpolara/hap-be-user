import {
    BadRequestException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type { DrizzleDb } from '@/database/database-drizzle.types';
import { auditLogs, vehicles } from '@/database/schema';

@Injectable()
export class VehiclesService {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    async listPending() {
        return this.db
            .select()
            .from(vehicles)
            .where(eq(vehicles.status, 'pending_verification'));
    }

    async approve(actorId: string, vehicleId: string) {
        return this.review(actorId, vehicleId, 'active', null);
    }

    async reject(actorId: string, vehicleId: string, reason?: string) {
        if (!reason)
            throw new BadRequestException('Rejection reason is required');
        return this.review(actorId, vehicleId, 'rejected', reason);
    }

    private async review(
        actorId: string,
        vehicleId: string,
        status: 'active' | 'rejected',
        reason: string | null,
    ) {
        return this.db.transaction(async (tx) => {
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
            if (!vehicle) throw new NotFoundException('Vehicle not found');
            await tx.insert(auditLogs).values({
                actorId,
                action:
                    status === 'active'
                        ? 'vehicle.approved'
                        : 'vehicle.rejected',
                entityType: 'vehicle',
                entityId: vehicleId,
                metadata: reason ? { reason } : null,
            });
            return vehicle;
        });
    }
}
