import { Injectable } from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';

import {
    adminListPage,
    resolveAdminListQuery,
    type AdminListPage,
} from '@/common/http/admin-list-page';
import type { AccountErasureStubReport } from '@/modules/users/account-retention';
import { AccountErasureStub } from '@/modules/users/account-erasure.stub';

import {
    AdminModerationRepository,
    type AdminAuditLogListRow,
} from './admin-moderation.repository';
import {
    ADMIN_AUDIT_LOG_SORT_FIELDS,
    type ListAdminAuditLogsQueryDto,
} from './dto/list-admin-audit-logs.query.dto';

/*
 * Admin moderation reads: audit log viewer and erasure eligibility report.
 * Erasure is always report-only — never deletes rows or storage objects.
 */
@Injectable()
export class AdminModerationService {
    constructor(
        private readonly moderation: AdminModerationRepository,
        private readonly erasure: AccountErasureStub,
        @InjectPinoLogger(AdminModerationService.name)
        private readonly logger: PinoLogger,
    ) {}

    /*
     * Audit log table with actor/entity/date filters and page totals.
     * Metadata may include rejection reasons; never log metadata payloads.
     */
    async listAuditLogs(
        query: ListAdminAuditLogsQueryDto,
    ): Promise<AdminListPage<AdminAuditLogListRow>> {
        const list = resolveAdminListQuery(
            query,
            ADMIN_AUDIT_LOG_SORT_FIELDS,
            'createdAt',
        );
        const { rows, total } = await this.moderation.listAuditLogs({
            actorId: query.actorId,
            entityId: query.entityId,
            entityType: query.entityType?.trim() || undefined,
            action: query.action?.trim() || undefined,
            createdFrom: query.createdFrom
                ? new Date(query.createdFrom)
                : undefined,
            createdTo: query.createdTo ? new Date(query.createdTo) : undefined,
            q: list.q,
            sortBy: list.sortBy,
            sortOrder: list.sortOrder,
            limit: list.limit,
            offset: list.offset,
        });
        return adminListPage(rows, total, list.page, list.limit);
    }

    /*
     * Wraps the existing account-retention erasure stub as a read-only report.
     * executed is always false.
     */
    async erasureReport(): Promise<AccountErasureStubReport> {
        const report = await this.erasure.evaluate();
        this.logger.info(
            {
                eligibleCount: report.eligibleCount,
                heldCount: report.heldCount,
                policyConfirmed: report.policyConfirmed,
            },
            'Admin erasure eligibility report generated',
        );
        return report;
    }
}
