import { AdminModerationService } from './admin-moderation.service';

describe('AdminModerationService', () => {
    const moderation = {
        listAuditLogs: jest.fn(),
    };
    const erasure = {
        evaluate: jest.fn(),
    };
    const logger = { info: jest.fn() };
    let service: AdminModerationService;

    beforeEach(() => {
        jest.resetAllMocks();
        service = new AdminModerationService(
            moderation as never,
            erasure as never,
            logger as never,
        );
    });

    it('lists audit logs with resolved paging', async () => {
        moderation.listAuditLogs.mockResolvedValue({
            rows: [
                {
                    id: 'a1',
                    actorId: 'admin-1',
                    action: 'user.suspended',
                    entityType: 'user',
                    entityId: 'u1',
                    createdAt: new Date('2026-03-01T00:00:00.000Z'),
                    metadata: null,
                },
            ],
            total: 1,
        });
        const page = await service.listAuditLogs({
            actorId: 'admin-1',
            page: 1,
            limit: 20,
        });
        expect(moderation.listAuditLogs).toHaveBeenCalledWith(
            expect.objectContaining({
                actorId: 'admin-1',
                sortBy: 'createdAt',
                limit: 20,
                offset: 0,
            }),
        );
        expect(page.items).toHaveLength(1);
        expect(page.total).toBe(1);
    });

    it('returns the read-only erasure report without executing erase', async () => {
        erasure.evaluate.mockResolvedValue({
            executed: false,
            policyConfirmed: false,
            retentionYears: 7,
            evaluatedAt: '2026-03-01T00:00:00.000Z',
            eligibleCount: 2,
            heldCount: 1,
            withinRetentionCount: 3,
            activeCount: 10,
            statement: 'does not delete',
        });
        const report = await service.erasureReport();
        expect(report.executed).toBe(false);
        expect(report.eligibleCount).toBe(2);
        expect(erasure.evaluate).toHaveBeenCalled();
    });
});
