/*
 * KYC retention decision for soft-deleted accounts.
 * Ordinary access ends at deleted_at. Eligibility uses platform_settings
 * kyc_retention_years, counted as calendar years from the last substantive
 * verification or rental use. A lawful hold blocks eligibility.
 * Profile reads, document reads, and updated_at are not inputs, so they
 * cannot extend retention. This module does not delete rows or objects.
 */

export const SUBSTANTIVE_RENTAL_STATUSES = ['active', 'completed'] as const;

export type RetentionPolicy = {
    retentionYears: number;
    policyConfirmed: boolean;
};

export type RetentionFact = {
    deletedAt: Date | string | null;
    lawfulHoldReason: string | null;
    latestVerifiedAt: Date | string | null;
    latestRentalUseAt: Date | string | null;
};

export type ErasureDecisionReason =
    'active_account' | 'lawful_hold' | 'within_retention' | 'eligible';

export type ErasureDecision = {
    eligible: boolean;
    reason: ErasureDecisionReason;
    anchorAt: Date | null;
    eligibleAt: Date | null;
};

export type AccountErasureStubReport = {
    executed: false;
    policyConfirmed: boolean;
    retentionYears: number;
    evaluatedAt: string;
    eligibleCount: number;
    heldCount: number;
    withinRetentionCount: number;
    activeCount: number;
    statement: string;
};

/*
 * UTC calendar addition. 29 February lands on 28 February when the target
 * year is not a leap year, matching PostgreSQL `timestamp + interval '1 year'`.
 */
export function addCalendarYears(anchor: Date, years: number): Date {
    if (!Number.isInteger(years) || years < 0 || years > 100) {
        throw new RangeError(
            'Retention years must be an integer from 0 to 100',
        );
    }
    const year = anchor.getUTCFullYear() + years;
    const month = anchor.getUTCMonth();
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(
        Date.UTC(
            year,
            month,
            Math.min(anchor.getUTCDate(), lastDay),
            anchor.getUTCHours(),
            anchor.getUTCMinutes(),
            anchor.getUTCSeconds(),
            anchor.getUTCMilliseconds(),
        ),
    );
}

function coerceDate(value: Date | string | null): Date | null {
    if (value == null) return null;
    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

function hasLawfulHold(reason: string | null): boolean {
    return reason != null && reason.trim().length > 0;
}

/*
 * Anchor is the later of last document verification and last active or
 * completed booking end. With neither, the clock starts at deleted_at.
 * An open account has no erasure anchor.
 */
export function retentionAnchor(fact: RetentionFact): Date | null {
    const deletedAt = coerceDate(fact.deletedAt);
    if (!deletedAt) return null;
    const substantive = [
        coerceDate(fact.latestVerifiedAt),
        coerceDate(fact.latestRentalUseAt),
    ].filter((value): value is Date => value != null);
    if (substantive.length === 0) return deletedAt;
    return substantive.reduce((latest, value) =>
        value.getTime() > latest.getTime() ? value : latest,
    );
}

export function decideErasure(
    fact: RetentionFact,
    policy: Pick<RetentionPolicy, 'retentionYears'>,
    now: Date,
): ErasureDecision {
    const anchorAt = retentionAnchor(fact);
    if (!coerceDate(fact.deletedAt) || !anchorAt) {
        return {
            eligible: false,
            reason: 'active_account',
            anchorAt: null,
            eligibleAt: null,
        };
    }
    const eligibleAt = addCalendarYears(anchorAt, policy.retentionYears);
    if (hasLawfulHold(fact.lawfulHoldReason)) {
        return {
            eligible: false,
            reason: 'lawful_hold',
            anchorAt,
            eligibleAt,
        };
    }
    const eligible = now.getTime() >= eligibleAt.getTime();
    return {
        eligible,
        reason: eligible ? 'eligible' : 'within_retention',
        anchorAt,
        eligibleAt,
    };
}

export function erasureStubStatement(policyConfirmed: boolean): string {
    const rules =
        'This stub does not delete KYC ciphertext, storage objects, or rows. Ordinary access ends at users.deleted_at. KYC erasure is eligible only after the configured calendar-year retention from the last substantive verification or rental use, unless a lawful hold is recorded. Background reads are not retention anchors.';
    if (!policyConfirmed) {
        return `Account erasure does not run until platform_settings.account_erasure_policy_confirmed is true. ${rules}`;
    }
    return `platform_settings.account_erasure_policy_confirmed is true, and this Phase 1 stub still does not erase. ${rules}`;
}

/*
 * Counts decisions. executed is always false: confirmation changes the
 * statement only. The caller must pass retentionYears read from storage.
 */
export function summarizeErasure(
    policy: RetentionPolicy,
    facts: readonly RetentionFact[],
    now: Date,
): AccountErasureStubReport {
    const counts = {
        eligibleCount: 0,
        heldCount: 0,
        withinRetentionCount: 0,
        activeCount: 0,
    };
    for (const fact of facts) {
        const decision = decideErasure(fact, policy, now);
        if (decision.reason === 'eligible') counts.eligibleCount += 1;
        else if (decision.reason === 'lawful_hold') counts.heldCount += 1;
        else if (decision.reason === 'within_retention')
            counts.withinRetentionCount += 1;
        else counts.activeCount += 1;
    }
    return {
        executed: false,
        policyConfirmed: policy.policyConfirmed,
        retentionYears: policy.retentionYears,
        evaluatedAt: now.toISOString(),
        ...counts,
        statement: erasureStubStatement(policy.policyConfirmed),
    };
}
