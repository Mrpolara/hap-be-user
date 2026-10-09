// src/modules/customers/customers-documents/customers-documents.module.ts

import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';

import { CustomersRepository } from '@/modules/customers/customers.repository';

import { CustomersDocumentsController } from './customers-documents.controller';
import { CustomersDocumentsRepository } from './customers-documents.repository';
import { CustomersDocumentsService } from './customers-documents.service';

/**
 * Provides the customer documents feature.
 *
 * Registers the controller, service, and repository required to
 * manage documents belonging to customer profiles.
 */
@Module({
    imports: [DatabaseModule],
    providers: [
        CustomersRepository,
        CustomersDocumentsRepository,
        CustomersDocumentsService,
    ],
    controllers: [CustomersDocumentsController],
    exports: [CustomersDocumentsService],
})
export class CustomersDocumentsModule {}
