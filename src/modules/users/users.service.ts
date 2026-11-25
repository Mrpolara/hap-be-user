import { Injectable } from '@nestjs/common';

import { NotFoundError } from '@/common/exceptions/domain.exception';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import type { DrizzleDbOrTx } from '@/database/database-drizzle.types';
import type { User } from '@/database/types';
import {
    FirebaseStorageService,
    type UserUploadPurpose,
} from '@/integrations/firebase/firebase-storage.service';
import { AuthUserResponseDto } from '@/modules/auth/dto/auth-user.dto';

import { UsersDocumentsService } from './users-documents/users-documents.service';
import { UsersRepository } from './users.repository';

interface PhoneIdentity {
    countryCode: string;
    phoneNumber: string;
    phoneE164: string;
}

/*
 * Profile, signed uploads, and account closure for the authenticated user.
 * Reads do not write deleted_at, lawful_hold_reason, or document verified_at.
 */
@Injectable()
export class UsersService {
    constructor(
        private readonly usersRepository: UsersRepository,
        private readonly storage: FirebaseStorageService,
        private readonly usersDocumentsService: UsersDocumentsService,
        private readonly database: DatabaseTransaction,
    ) {}

    /*
     * Issues a caller-owned upload key. The storage adapter checks purpose
     * and content type. This does not persist a document or profile row.
     */
    issueUpload(
        userId: string,
        purpose: UserUploadPurpose,
        contentType: string,
    ) {
        return this.storage.issueUpload(userId, purpose, contentType);
    }

    /*
     * Public profile fields only. A stored profile key becomes a short-lived
     * read URL. The raw storage key is not returned.
     */
    async toResponse(user: User): Promise<AuthUserResponseDto> {
        return AuthUserResponseDto.from(
            user,
            user.profilePicture
                ? await this.storage.signedRead(
                      user.id,
                      user.profilePicture,
                      'profile',
                  )
                : null,
        );
    }

    /*
     * Profile read. A soft-deleted user is not found. This select does not
     * move retention anchors.
     */
    async getProfile(userId: string) {
        const user = await this.findById(userId);
        if (!user || user.deletedAt) throw new NotFoundError('User not found');
        return {
            user: await this.toResponse(user),
            roles: await this.findRoles(userId),
            isOnboarded: Boolean(user.firstName),
            documents:
                await this.usersDocumentsService.findSummaryByUserId(userId),
        };
    }

    async findRoles(userId: string, db?: DrizzleDbOrTx) {
        return this.usersRepository.findRoles(userId, db);
    }

    async isSuspended(userId: string, db?: DrizzleDbOrTx): Promise<boolean> {
        return this.usersRepository.isSuspended(userId, db);
    }

    async findByEmail(email: string): Promise<User | undefined> {
        return this.usersRepository.findByEmail(email);
    }

    async findById(
        userId: string,
        db?: DrizzleDbOrTx,
    ): Promise<User | undefined> {
        return this.usersRepository.findById(userId, db);
    }

    async createUser(data: {
        language: string | null;
        phoneE164?: string | null;
        email?: string | null;
    }): Promise<User> {
        return this.usersRepository.createUser(data);
    }

    /*
     * Returns the phone's existing user, including a soft-deleted one.
     * Creation and the customer role insert share the caller's transaction.
     */
    async findOrCreateByPhone(
        phone: PhoneIdentity,
        db?: DrizzleDbOrTx,
    ): Promise<{ user: User; created: boolean }> {
        return this.usersRepository.findOrCreateByPhone(phone, db);
    }

    /*
     * Validates an owned profile object, writes the editable fields, and
     * returns the same profile read used by GET /users/me.
     */
    async updateProfile(
        userId: string,
        data: {
            firstName?: string;
            lastName?: string;
            profilePicture?: string;
            language?: string;
        },
    ) {
        if (data.profilePicture !== undefined) {
            await this.storage.validateObject(
                userId,
                data.profilePicture,
                'profile',
            );
        }
        const updated = await this.usersRepository.updateProfile(userId, data);
        if (!updated) throw new NotFoundError('User not found');
        return this.getProfile(userId);
    }

    /*
     * Ends ordinary access now. Sets deleted_at once and revokes sessions
     * in the same transaction. Does not erase KYC, storage objects, or phone.
     */
    async deleteAccount(userId: string): Promise<{ deletedAt: string }> {
        const deletedAt = await this.database.transaction((tx) =>
            this.usersRepository.softDelete(userId, tx),
        );
        if (!deletedAt) throw new NotFoundError('User not found');
        return { deletedAt: deletedAt.toISOString() };
    }
}
