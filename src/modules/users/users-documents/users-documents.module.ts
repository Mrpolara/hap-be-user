import { FirebaseModule } from '@/integrations/firebase/firebase.module';
// src/modules/users/users-documents/users-documents.module.ts

import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';

import { UsersDocumentsController } from './users-documents.controller';
import { UsersDocumentsRepository } from './users-documents.repository';
import { UsersDocumentsService } from './users-documents.service';

/**
 * Provides the user documents feature.
 *
 * Registers the controller, service, and repository required to
 * manage documents belonging to user profiles.
 */
@Module({
    imports: [FirebaseModule, DatabaseModule],
    providers: [UsersDocumentsRepository, UsersDocumentsService],
    controllers: [UsersDocumentsController],
    exports: [UsersDocumentsService],
})
export class UsersDocumentsModule {}
