import { Module } from '@nestjs/common';
import { DatabaseModule } from '@/database/database.module';

import { OwnersController } from './owners.controller';
import { OwnersRepository } from './owners.repository';
import { OwnersService } from './owners.service';
import { OwnersVehiclesController } from './owners-vehicles.controller';
import { OwnersVehiclesService } from './owners-vehicles.service';
import { FirebaseModule } from '@/integrations/firebase/firebase.module';
import { OwnersVehiclesRepository } from './owners-vehicles.repository';

@Module({
    controllers: [OwnersController, OwnersVehiclesController],
    imports: [DatabaseModule, FirebaseModule],
    providers: [
        OwnersService,
        OwnersRepository,
        OwnersVehiclesService,
        OwnersVehiclesRepository,
    ],
})
export class OwnersModule {}
