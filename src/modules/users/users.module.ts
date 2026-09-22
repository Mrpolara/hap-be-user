// src/modules/users/users.module.ts

import { Module } from '@nestjs/common';

import { UsersRepository } from './users.repository';
import { UsersService } from './users.service';
import { UserAuthIdentityRepository } from './user-auth-identity.repository';
import { DatabaseModule } from '@/database/database.module';

@Module({
    imports: [DatabaseModule],
    providers: [UserAuthIdentityRepository, UsersRepository, UsersService],
    exports: [UsersService],
})
export class UsersModule {}
