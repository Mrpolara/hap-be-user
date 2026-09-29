// src/routes/customers.routes.ts

import { RouterModule } from '@nestjs/core';

import { CustomersModule } from '@/modules/customers/customers.module';
import { CustomersAddressesModule } from '@/modules/customers/customers-addresses/customers-addresses.module';
import { CustomersDocumentsModule } from '@/modules/customers/customers-documents/customers-documents.module';
import { CustomersBookingsModule } from '@/modules/customers/customers-bookings/customers-bookings.module';

export const customersRoutes = RouterModule.register([
    {
        path: 'customers',
        module: CustomersModule,
        children: [
            {
                path: 'addresses',
                module: CustomersAddressesModule,
            },
            {
                path: 'documents',
                module: CustomersDocumentsModule,
            },
            {
                path: 'bookings',
                module: CustomersBookingsModule,
            },
        ],
    },
]);
