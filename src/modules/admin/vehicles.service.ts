import { Injectable } from '@nestjs/common';

import {
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import { DatabaseTransaction } from '@/database/database-transaction.service';

import { AdminVehiclesRepository } from './admin-vehicles.repository';

/*
 * Admin vehicle review. Approval and rejection share the audit transaction.
 */
@Injectable()
export class VehiclesService {
    constructor(
        private readonly vehicles: AdminVehiclesRepository,
        private readonly database: DatabaseTransaction,
    ) {}

    listPending() {
        return this.vehicles.listPending();
    }

    approve(actorId: string, vehicleId: string) {
        return this.review(actorId, vehicleId, 'active', null);
    }

    async reject(actorId: string, vehicleId: string, reason?: string) {
        if (!reason) throw new ValidationError('Rejection reason is required');
        return this.review(actorId, vehicleId, 'rejected', reason);
    }

    /*
     * Commits the status change and its audit row together.
     * The update matches only pending_verification, so a second review is not found.
     */
    private async review(
        actorId: string,
        vehicleId: string,
        status: 'active' | 'rejected',
        reason: string | null,
    ) {
        const vehicle = await this.database.transaction((tx) =>
            this.vehicles.review(actorId, vehicleId, status, reason, tx),
        );
        if (!vehicle) throw new NotFoundError('Vehicle not found');
        return vehicle;
    }
}
