import {
    ConflictException,
    Inject,
    Injectable,
    NotFoundException,
} from '@nestjs/common';

import { DRIZZLE_DB } from '@/database/database.constants';
import type { DrizzleDb } from '@/database/database-drizzle.types';
import type { OwnerProfile } from '@/database/types';

import { OwnersRepository } from './owners.repository';

@Injectable()
export class OwnersService {
    constructor(
        @Inject(DRIZZLE_DB) private readonly db: DrizzleDb,
        private readonly ownersRepository: OwnersRepository,
    ) {}

    async becomeOwner(userId: string, displayName: string) {
        return this.db.transaction(async (tx) => {
            const profile = await this.ownersRepository.create(
                userId,
                displayName,
                tx,
            );
            if (!profile)
                throw new ConflictException('Owner profile already exists');
            await this.ownersRepository.grantOwnerRole(userId, tx);
            return this.toResponse(profile);
        });
    }

    async getProfile(userId: string) {
        const profile = await this.ownersRepository.findByUserId(userId);
        if (!profile) throw new NotFoundException('Owner profile not found');
        return this.toResponse(profile);
    }

    async updateProfile(userId: string, displayName: string) {
        const profile = await this.ownersRepository.update(userId, {
            displayName,
        });
        if (!profile) throw new NotFoundException('Owner profile not found');
        return this.toResponse(profile);
    }

    async updatePayoutDetails(userId: string, payoutAccountRef: string) {
        const profile = await this.ownersRepository.update(userId, {
            payoutAccountRef,
        });
        if (!profile) throw new NotFoundException('Owner profile not found');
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
