/*
 * Mounts the legacy customer booking list at /api/v1/customers/bookings.
 * The handler returns the same view as /api/v1/bookings.
 */
import { RouterModule } from '@nestjs/core';

import { CustomersModule } from '@/modules/customers/customers.module';
import { CustomersBookingsModule } from '@/modules/customers/customers-bookings/customers-bookings.module';

export const customersRoutes = RouterModule.register([
    {
        path: 'customers',
        module: CustomersModule,
        children: [
            {
                path: 'bookings',
                module: CustomersBookingsModule,
            },
        ],
    },
]);
