import { Inject, Injectable } from '@nestjs/common';
import {
    and,
    asc,
    count,
    desc,
    eq,
    gte,
    ilike,
    lte,
    or,
    type SQL,
} from 'drizzle-orm';

import type { AdminSortOrder } from '@/common/http/admin-list-query.dto';
import { escapeIlike, isUuid } from '@/common/http/admin-list-search';
import { DRIZZLE_DB } from '@/database/database.constants';
import type { DrizzleDb } from '@/database/database-drizzle.types';
import { auditLogs } from '@/database/schema';

import type { AdminAuditLogSortBy } from './dto/list-admin-audit-logs.query.dto';

export type AdminAuditLogListFilter = {
    actorId?: string;
    entityId?: string;
    entityType?: string;
    action?: string;
    createdFrom?: Date;
    createdTo?: Date;
    q?: string;
    sortBy: AdminAuditLogSortBy;
    sortOrder: AdminSortOrder;
    limit: number;
    offset: number;
};

export type AdminAuditLogListRow = {
    id: string;
    actorId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: Date;
    metadata: unknown;
};

/*
 * Persistence for admin audit log reads.
 * Append-only table; this repository never inserts (writers live with mutations).
 */
@Injectable()
export class AdminModerationRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    /*
     * Filtered audit page with whitelist sort and offset pagination.
     */
    async listAuditLogs(
        filter: AdminAuditLogListFilter,
    ): Promise<{ rows: AdminAuditLogListRow[]; total: number }> {
        const where = this.listWhere(filter);
        const order = this.orderBy(filter.sortBy, filter.sortOrder);
        const [totalRow] = await this.db
            .select({ total: count() })
            .from(auditLogs)
            .where(where);
        const rows = await this.db
            .select({
                id: auditLogs.id,
                actorId: auditLogs.actorId,
                action: auditLogs.action,
                entityType: auditLogs.entityType,
                entityId: auditLogs.entityId,
                createdAt: auditLogs.createdAt,
                metadata: auditLogs.metadata,
            })
            .from(auditLogs)
            .where(where)
            .orderBy(...order)
            .limit(filter.limit)
            .offset(filter.offset);
        return {
            rows,
            total: Number(totalRow?.total ?? 0),
        };
    }

    private listWhere(filter: AdminAuditLogListFilter): SQL | undefined {
        const parts: SQL[] = [];
        if (filter.actorId) {
            parts.push(eq(auditLogs.actorId, filter.actorId));
        }
        if (filter.entityId) {
            parts.push(eq(auditLogs.entityId, filter.entityId));
        }
        if (filter.entityType) {
            parts.push(eq(auditLogs.entityType, filter.entityType));
        }
        if (filter.action) {
            parts.push(eq(auditLogs.action, filter.action));
        }
        if (filter.createdFrom) {
            parts.push(gte(auditLogs.createdAt, filter.createdFrom));
        }
        if (filter.createdTo) {
            parts.push(lte(auditLogs.createdAt, filter.createdTo));
        }
        if (filter.q) {
            const pattern = `%${escapeIlike(filter.q)}%`;
            const searchParts: SQL[] = [
                ilike(auditLogs.action, pattern),
                ilike(auditLogs.entityType, pattern),
            ];
            if (isUuid(filter.q)) {
                searchParts.unshift(
                    eq(auditLogs.entityId, filter.q),
                    eq(auditLogs.actorId, filter.q),
                );
            }
            parts.push(or(...searchParts)!);
        }
        return parts.length > 0 ? and(...parts) : undefined;
    }

    private orderBy(sortBy: AdminAuditLogSortBy, sortOrder: AdminSortOrder) {
        const column = {
            createdAt: auditLogs.createdAt,
            action: auditLogs.action,
            entityType: auditLogs.entityType,
        }[sortBy];
        const primary = sortOrder === 'asc' ? asc(column) : desc(column);
        return [primary, desc(auditLogs.id)] as const;
    }
}
