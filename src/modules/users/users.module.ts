import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';
import { FirebaseModule } from '@/integrations/firebase/firebase.module';

import { AccountErasureStub } from './account-erasure.stub';
import { AccountRetentionRepository } from './account-retention.repository';
import { UsersAddressesModule } from './users-addresses/users-addresses.module';
import { UsersDocumentsModule } from './users-documents/users-documents.module';
import { UsersController } from './users.controller';
import { UsersRepository } from './users.repository';
import { UsersService } from './users.service';

/*
 * Authenticated user profile, addresses, documents, and account closure.
 * Exports the profile service and the non-destructive erasure stub.
 */
@Module({
    imports: [
        FirebaseModule,
        DatabaseModule,
        UsersAddressesModule,
        UsersDocumentsModule,
    ],
    controllers: [UsersController],
    providers: [
        UsersRepository,
        UsersService,
        AccountRetentionRepository,
        AccountErasureStub,
    ],
    exports: [UsersService, AccountErasureStub],
})
export class UsersModule {}
