import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';
import { FirebaseModule } from '@/integrations/firebase/firebase.module';

import { UsersDocumentsController } from './users-documents.controller';
import { UsersDocumentsRepository } from './users-documents.repository';
import { UsersDocumentsService } from './users-documents.service';

/*
 * Authenticated documents under /api/v1/users/me/documents.
 * Numbers are encrypted before insert. Live-document conflicts are a service rule.
 */
@Module({
    imports: [FirebaseModule, DatabaseModule],
    providers: [UsersDocumentsRepository, UsersDocumentsService],
    controllers: [UsersDocumentsController],
    exports: [UsersDocumentsService],
})
export class UsersDocumentsModule {}
