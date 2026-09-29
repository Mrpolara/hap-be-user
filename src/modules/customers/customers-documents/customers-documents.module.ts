// src/modules/customers/customers-documents/customers-documents.module.ts

import { Module } from '@nestjs/common';

import { DatabaseModule } from '@/database/database.module';

import { CustomersRepository } from '../customers.repository';

import { CustomersDocumentsController } from './customers-documents.controller';
import { CustomerDocumentsRepository } from './customer-documents.repository';
import { CustomerDocumentsService } from './customer-documents.service';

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
        CustomerDocumentsRepository,
        CustomerDocumentsService,
    ],
    controllers: [CustomersDocumentsController],
    exports: [CustomerDocumentsService],
})
export class CustomersDocumentsModule {}
