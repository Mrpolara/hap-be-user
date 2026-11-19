import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';

import { PersistenceInvariantException } from '@/common/exceptions/domain.exception';
import { DRIZZLE_DB } from '@/database/database.constants';
import type { DrizzleDb } from '@/database/database-drizzle.types';
import {
    bookings,
    platformSettings,
    userDocuments,
    users,
} from '@/database/schema';

import type { RetentionFact, RetentionPolicy } from './account-retention';
import { SUBSTANTIVE_RENTAL_STATUSES } from './account-retention';

/*
 * Reads the retention policy and the facts the decision is allowed to see.
 * Selects only. verified_at and booking end_time are substantive anchors.
 * updated_at and read timestamps are not selected.
 */
@Injectable()
export class AccountRetentionRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    async loadPolicy(): Promise<RetentionPolicy> {
        const [row] = await this.db
            .select({
                retentionYears: platformSettings.kycRetentionYears,
                policyConfirmed: platformSettings.accountErasurePolicyConfirmed,
            })
            .from(platformSettings)
            .where(eq(platformSettings.id, 1));
        if (!row) throw new PersistenceInvariantException();
        return row;
    }

    async listRetentionFacts(): Promise<RetentionFact[]> {
        const statuses = sql.join(
            SUBSTANTIVE_RENTAL_STATUSES.map((status) => sql`${status}`),
            sql`, `,
        );
        const latestVerifiedAt = sql<Date | string | null>`(
            select max(${userDocuments.verifiedAt})
            from ${userDocuments}
            where ${userDocuments.userId} = ${users.id}
        )`;
        const latestRentalUseAt = sql<Date | string | null>`(
            select max(${bookings.endTime})
            from ${bookings}
            where ${bookings.customerId} = ${users.id}
              and ${bookings.status} in (${statuses})
        )`;
        return this.db
            .select({
                deletedAt: users.deletedAt,
                lawfulHoldReason: users.lawfulHoldReason,
                latestVerifiedAt,
                latestRentalUseAt,
            })
            .from(users);
    }
}
