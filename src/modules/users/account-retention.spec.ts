import {
    addCalendarYears,
    decideErasure,
    summarizeErasure,
    type RetentionFact,
} from './account-retention';

describe('account retention', () => {
    it('adds calendar years and clamps a non-leap 29 February', () => {
        const leap = new Date('2024-02-29T15:30:00.000Z');
        expect(addCalendarYears(leap, 1).toISOString()).toBe(
            '2025-02-28T15:30:00.000Z',
        );
        expect(addCalendarYears(leap, 4).toISOString()).toBe(
            '2028-02-29T15:30:00.000Z',
        );
    });

    it('keeps an open account ineligible even after an old verification', () => {
        const decision = decideErasure(
            {
                deletedAt: null,
                lawfulHoldReason: null,
                latestVerifiedAt: new Date('2021-06-15T00:00:00.000Z'),
                latestRentalUseAt: null,
            },
            { retentionYears: 1 },
            new Date('2026-06-15T00:00:00.000Z'),
        );
        expect(decision).toMatchObject({
            eligible: false,
            reason: 'active_account',
            anchorAt: null,
        });
    });

    it('starts the clock at deletion when there is no substantive use', () => {
        const deletedAt = new Date('2025-06-15T00:00:00.000Z');
        const now = new Date('2026-06-15T00:00:00.000Z');
        const decision = decideErasure(
            {
                deletedAt,
                lawfulHoldReason: null,
                latestVerifiedAt: null,
                latestRentalUseAt: null,
            },
            { retentionYears: 1 },
            now,
        );
        expect(decision.reason).toBe('eligible');
        expect(decision.anchorAt?.toISOString()).toBe(deletedAt.toISOString());
        expect(decision.eligibleAt?.toISOString()).toBe(now.toISOString());
    });

    it('uses the later of verification and rental use, not a read time', () => {
        const verified = new Date('2024-01-01T00:00:00.000Z');
        const rental = new Date('2025-01-01T00:00:00.000Z');
        const decision = decideErasure(
            {
                deletedAt: new Date('2026-01-01T00:00:00.000Z'),
                lawfulHoldReason: '   ',
                latestVerifiedAt: verified,
                latestRentalUseAt: rental,
            },
            { retentionYears: 1 },
            new Date('2025-12-31T00:00:00.000Z'),
        );
        expect(decision.reason).toBe('within_retention');
        expect(decision.anchorAt?.toISOString()).toBe(rental.toISOString());
        expect(decision.eligibleAt?.toISOString()).toBe(
            '2026-01-01T00:00:00.000Z',
        );
    });

    it('treats a lawful hold as ineligible after the retention period', () => {
        const fact: RetentionFact = {
            deletedAt: '2020-01-01T00:00:00.000Z',
            lawfulHoldReason: 'tax assessment',
            latestVerifiedAt: '2020-01-01T00:00:00.000Z',
            latestRentalUseAt: null,
        };
        const decision = decideErasure(
            fact,
            { retentionYears: 1 },
            new Date('2026-01-01T00:00:00.000Z'),
        );
        expect(decision).toMatchObject({
            eligible: false,
            reason: 'lawful_hold',
        });
    });

    it('becomes eligible on the retention instant and not one millisecond before', () => {
        const fact: RetentionFact = {
            deletedAt: '2024-03-01T00:00:00.000Z',
            lawfulHoldReason: null,
            latestVerifiedAt: '2024-03-01T00:00:00.000Z',
            latestRentalUseAt: null,
        };
        const boundary = new Date('2025-03-01T00:00:00.000Z');
        expect(
            decideErasure(
                fact,
                { retentionYears: 1 },
                new Date(boundary.getTime() - 1),
            ).eligible,
        ).toBe(false);
        expect(
            decideErasure(fact, { retentionYears: 1 }, boundary).reason,
        ).toBe('eligible');
    });

    it('reads the supplied retention years and never marks the stub as executed', () => {
        const now = new Date('2025-12-31T00:00:00.000Z');
        const report = summarizeErasure(
            { retentionYears: 2, policyConfirmed: false },
            [
                {
                    deletedAt: '2024-01-01T00:00:00.000Z',
                    lawfulHoldReason: null,
                    latestVerifiedAt: '2024-01-01T00:00:00.000Z',
                    latestRentalUseAt: null,
                },
            ],
            now,
        );
        expect(report.executed).toBe(false);
        expect(report.retentionYears).toBe(2);
        expect(report.policyConfirmed).toBe(false);
        expect(report.withinRetentionCount).toBe(1);
        expect(report.eligibleCount).toBe(0);
        expect(report.statement).toContain('does not run');
        expect(report.statement).toContain('does not delete');
    });
});
