import { Inject, Injectable } from '@nestjs/common';
import {
    and,
    asc,
    count,
    desc,
    eq,
    ilike,
    or,
    sql,
    type SQL,
} from 'drizzle-orm';

import { PersistenceInvariantException } from '@/common/exceptions/domain.exception';
import type { AdminSortOrder } from '@/common/http/admin-list-query.dto';
import { escapeIlike, isUuid } from '@/common/http/admin-list-search';
import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { auditLogs, masterFeatures } from '@/database/schema';
import type { MasterFeature } from '@/database/types';

import type { AdminFeatureSortBy } from './dto/list-admin-features.query.dto';

export type AdminFeatureListFilter = {
    isActive?: boolean;
    q?: string;
    sortBy: AdminFeatureSortBy;
    sortOrder: AdminSortOrder;
    limit: number;
    offset: number;
};

/*
 * Default catalog names when master_features is empty.
 * Names only — no prices or add-on product inventing.
 */
export const DEFAULT_MASTER_FEATURE_SEEDS: readonly {
    name: string;
    description: string;
}[] = [
    { name: 'Helmet', description: 'Safety helmet available with the vehicle' },
    {
        name: 'Phone holder',
        description: 'Mount for a mobile phone on the handlebar',
    },
    {
        name: 'USB charger',
        description: 'On-board USB charging port',
    },
    {
        name: 'Rain cover',
        description: 'Rain protection cover for rider or vehicle',
    },
    {
        name: 'Spare tyre',
        description: 'Spare tyre or puncture kit available',
    },
];

/*
 * Persistence for admin master_features catalog.
 */
@Injectable()
export class AdminFeaturesRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    async countAll(db: DrizzleDbOrTx = this.db): Promise<number> {
        const [row] = await db.select({ total: count() }).from(masterFeatures);
        return Number(row?.total ?? 0);
    }

    /*
     * Inserts default catalog rows only when the table has zero rows.
     * ON CONFLICT DO NOTHING protects concurrent seed races on lower(name).
     */
    async seedDefaultsIfEmpty(tx: DrizzleDbOrTx): Promise<number> {
        const existing = await this.countAll(tx);
        if (existing > 0) return 0;
        let inserted = 0;
        for (const seed of DEFAULT_MASTER_FEATURE_SEEDS) {
            const rows = await tx
                .insert(masterFeatures)
                .values({
                    name: seed.name,
                    description: seed.description,
                    isActive: true,
                })
                .onConflictDoNothing()
                .returning({ id: masterFeatures.id });
            inserted += rows.length;
        }
        return inserted;
    }

    async list(
        filter: AdminFeatureListFilter,
        db: DrizzleDbOrTx = this.db,
    ): Promise<{ rows: MasterFeature[]; total: number }> {
        const where = this.listWhere(filter);
        const order = this.orderBy(filter.sortBy, filter.sortOrder);
        const [totalRow] = await db
            .select({ total: count() })
            .from(masterFeatures)
            .where(where);
        const rows = await db
            .select()
            .from(masterFeatures)
            .where(where)
            .orderBy(...order)
            .limit(filter.limit)
            .offset(filter.offset);
        return {
            rows,
            total: Number(totalRow?.total ?? 0),
        };
    }

    async findById(
        id: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<MasterFeature | undefined> {
        const [row] = await db
            .select()
            .from(masterFeatures)
            .where(eq(masterFeatures.id, id))
            .limit(1);
        return row;
    }

    async lockById(
        id: string,
        tx: DrizzleDbOrTx,
    ): Promise<MasterFeature | undefined> {
        const [row] = await tx
            .select()
            .from(masterFeatures)
            .where(eq(masterFeatures.id, id))
            .for('update');
        return row;
    }

    async insert(
        actorId: string,
        data: { name: string; description: string | null },
        tx: DrizzleDbOrTx,
    ): Promise<MasterFeature> {
        const [row] = await tx
            .insert(masterFeatures)
            .values({
                name: data.name,
                description: data.description,
                isActive: true,
            })
            .returning();
        if (!row) throw new PersistenceInvariantException();
        await tx.insert(auditLogs).values({
            actorId,
            action: 'master_feature.created',
            entityType: 'master_feature',
            entityId: row.id,
            metadata: { name: row.name },
        });
        return row;
    }

    async update(
        actorId: string,
        id: string,
        patch: {
            name?: string;
            description?: string | null;
            isActive?: boolean;
        },
        tx: DrizzleDbOrTx,
    ): Promise<MasterFeature | undefined> {
        const [row] = await tx
            .update(masterFeatures)
            .set({
                ...(patch.name !== undefined ? { name: patch.name } : {}),
                ...(patch.description !== undefined
                    ? { description: patch.description }
                    : {}),
                ...(patch.isActive !== undefined
                    ? { isActive: patch.isActive }
                    : {}),
                updatedAt: new Date(),
            })
            .where(eq(masterFeatures.id, id))
            .returning();
        if (!row) return undefined;
        await tx.insert(auditLogs).values({
            actorId,
            action:
                patch.isActive === false
                    ? 'master_feature.deactivated'
                    : 'master_feature.updated',
            entityType: 'master_feature',
            entityId: id,
            metadata: {
                ...(patch.name !== undefined ? { name: patch.name } : {}),
                ...(patch.isActive !== undefined
                    ? { isActive: patch.isActive }
                    : {}),
            },
        });
        return row;
    }

    private listWhere(filter: AdminFeatureListFilter): SQL | undefined {
        const parts: SQL[] = [];
        if (filter.isActive !== undefined) {
            parts.push(eq(masterFeatures.isActive, filter.isActive));
        }
        if (filter.q) {
            const pattern = `%${escapeIlike(filter.q)}%`;
            const searchParts: SQL[] = [
                ilike(masterFeatures.name, pattern),
                ilike(masterFeatures.description, pattern),
            ];
            if (isUuid(filter.q)) {
                searchParts.unshift(eq(masterFeatures.id, filter.q));
            }
            parts.push(or(...searchParts)!);
        }
        return parts.length > 0 ? and(...parts) : undefined;
    }

    private orderBy(sortBy: AdminFeatureSortBy, sortOrder: AdminSortOrder) {
        const column = {
            name: masterFeatures.name,
            createdAt: masterFeatures.createdAt,
            updatedAt: masterFeatures.updatedAt,
            isActive: masterFeatures.isActive,
        }[sortBy];
        const primary = sortOrder === 'asc' ? asc(column) : desc(column);
        return [primary, asc(sql`lower(${masterFeatures.name})`)] as const;
    }
}
