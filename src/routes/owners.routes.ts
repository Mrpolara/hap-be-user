// src/routes/owners.routes.ts

import { RouterModule } from '@nestjs/core';

import { OwnersModule } from '@/modules/owners/owners.module';
// import { OwnerAddressModule } from '@/modules/owners/owners-addresses/owners-addresses.module';
// import { OwnerBookingModule } from '@/modules/owners/owners-bookings/owners-booking.module';
// import { OwnerDocumentModule } from '@/modules/owners/owners-documents/owners-document.module';
import { OwnerVehicleModule } from '@/modules/owners/owners-vehicles/owners-vehicles.module';
// import { OwnerVehicleBookingModule } from '@/modules/owners/owners-vehicles/bookings/owners-vehicles-bookings.module';
// import { OwnerVehicleDocumentModule } from '@/modules/owners/owners-vehicles/documents/owners-vehicle-document.module';
// import { OwnerVehicleImageModule } from '@/modules/owners/owners-vehicles/images/owners-vehicle-image.module';

export const ownersRoutes = RouterModule.register([
    {
        path: 'owners',
        module: OwnersModule,
        children: [
            // {
            //     path: 'addresses',
            //     module: OwnerAddressModule,
            // },
            // {
            //     path: 'bookings',
            //     module: OwnerBookingModule,
            // },
            // {
            //     path: 'documents',
            //     module: OwnerDocumentModule,
            // },
            {
                path: 'vehicles',
                module: OwnerVehicleModule,
                children: [
                    // {
                    //     path: 'bookings',
                    //     module: OwnerVehicleBookingModule,
                    // },
                    // {
                    //     path: 'documents',
                    //     module: OwnerVehicleDocumentModule,
                    // },
                    // {
                    //     path: 'images',
                    //     module: OwnerVehicleImageModule,
                    // },
                ],
            },
        ],
    },
]);
