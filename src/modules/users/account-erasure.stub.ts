import { Injectable } from '@nestjs/common';

import { AccountRetentionRepository } from './account-retention.repository';
import {
    summarizeErasure,
    type AccountErasureStubReport,
} from './account-retention';

/*
 * Phase 1 erasure entry point.
 * Loads kyc_retention_years and account_erasure_policy_confirmed, then
 * evaluates eligibility. It does not delete ciphertext, storage objects,
 * or rows, including when the policy flag is already true.
 */
@Injectable()
export class AccountErasureStub {
    constructor(private readonly retention: AccountRetentionRepository) {}

    async evaluate(now = new Date()): Promise<AccountErasureStubReport> {
        const policy = await this.retention.loadPolicy();
        const facts = await this.retention.listRetentionFacts();
        return summarizeErasure(policy, facts, now);
    }
}
