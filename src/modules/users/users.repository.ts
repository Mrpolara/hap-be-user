// src/modules/users/users.repository.ts

import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type {
    DrizzleDb,
    DrizzleDbOrTx,
} from '@/database/database-drizzle.types';
import { users } from '@/database/schema';
import type { NewUser, User } from '@/database/types';

@Injectable()
export class UsersRepository {
    constructor(
        @Inject(DRIZZLE_DB)
        private readonly db: DrizzleDb,
    ) {}

    async findById(
        userId: string,
        db: DrizzleDbOrTx = this.db,
    ): Promise<User | undefined> {
        return db.query.users.findFirst({
            where: eq(users.id, userId),
        });
    }

    async createUser(
        data: NewUser,
        db: DrizzleDbOrTx = this.db,
    ): Promise<User> {
        const [user] = await db.insert(users).values(data).returning();

        return user;
    }

    async updateProfile(
        userId: string,
        data: {
            firstName?: string;
            lastName?: string;
        },
        db: DrizzleDbOrTx = this.db,
    ): Promise<User | undefined> {
        const [user] = await db
            .update(users)
            .set({
                ...data,
                updatedAt: new Date(),
            })
            .where(eq(users.id, userId))
            .returning();

        return user;
    }
}
