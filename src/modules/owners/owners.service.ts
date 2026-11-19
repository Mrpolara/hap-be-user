import { Injectable } from '@nestjs/common';

import {
    ConflictError,
    NotFoundError,
} from '@/common/exceptions/domain.exception';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import type { OwnerProfile } from '@/database/types';

import { OwnersRepository } from './owners.repository';

/*
 * Owner profile rules. Profile creation and the owner role share one transaction.
 */
@Injectable()
export class OwnersService {
    constructor(
        private readonly ownersRepository: OwnersRepository,
        private readonly database: DatabaseTransaction,
    ) {}

    /*
     * Creates the profile and grants the owner role together.
     * A concurrent insert that loses onConflictDoNothing is a conflict, not a new profile.
     */
    async becomeOwner(userId: string, displayName: string) {
        const profile = await this.database.transaction(async (tx) => {
            const created = await this.ownersRepository.create(
                userId,
                displayName,
                tx,
            );
            if (!created) return undefined;
            await this.ownersRepository.grantOwnerRole(userId, tx);
            return created;
        });
        if (!profile) throw new ConflictError('Owner profile already exists');
        return this.toResponse(profile);
    }

    /*
     * Returns the caller's owner profile. Missing profiles are not created here.
     */
    async getProfile(userId: string) {
        const profile = await this.ownersRepository.findByUserId(userId);
        if (!profile) throw new NotFoundError('Owner profile not found');
        return this.toResponse(profile);
    }

    /*
     * Updates the display name of an existing owner profile.
     */
    async updateProfile(userId: string, displayName: string) {
        const profile = await this.ownersRepository.update(userId, {
            displayName,
        });
        if (!profile) throw new NotFoundError('Owner profile not found');
        return this.toResponse(profile);
    }

    /*
     * Stores the payout account reference. v1 does not deduct HAP commission here.
     */
    async updatePayoutDetails(userId: string, payoutAccountRef: string) {
        const profile = await this.ownersRepository.update(userId, {
            payoutAccountRef,
        });
        if (!profile) throw new NotFoundError('Owner profile not found');
        return this.toResponse(profile);
    }

    private toResponse(profile: OwnerProfile) {
        return {
            userId: profile.userId,
            displayName: profile.displayName,
            verificationStatus: profile.verificationStatus,
            verifiedAt: profile.verifiedAt,
        };
    }
}
