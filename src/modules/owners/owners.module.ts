import { Module } from '@nestjs/common';
import { DatabaseModule } from '@/database/database.module';
import { BookingsModule } from '@/modules/bookings/bookings.module';

import { OwnersController } from './owners.controller';
import { OwnersRepository } from './owners.repository';
import { OwnersService } from './owners.service';
import { OwnersVehiclesController } from './owners-vehicles.controller';
import { OwnersVehiclesService } from './owners-vehicles.service';
import { FirebaseModule } from '@/integrations/firebase/firebase.module';
import { OwnersVehiclesRepository } from './owners-vehicles.repository';

/*
 * Owner profile and fleet.
 * Profile creation grants the owner role in one transaction.
 * Vehicle routes stay on OwnersVehiclesController. Booking decisions live
 * on BookingsModule. Block writes lock the vehicle and use that inventory check.
 */
@Module({
    controllers: [OwnersController, OwnersVehiclesController],
    imports: [DatabaseModule, FirebaseModule, BookingsModule],
    providers: [
        OwnersService,
        OwnersRepository,
        OwnersVehiclesService,
        OwnersVehiclesRepository,
    ],
})
export class OwnersModule {}
