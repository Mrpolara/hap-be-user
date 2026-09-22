// src/modules/customers/customers-documents/customers-documents.module.ts

import { Module } from '@nestjs/common';

import { CustomersRepository } from '../customers.repository';

import { CustomerDocumentsRepository } from './customer-documents.repository';
import { CustomerDocumentsService } from './customer-documents.service';
import { DatabaseModule } from '@/database/database.module';
import { CustomersDocumentsController } from './customers-documents.controller';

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
