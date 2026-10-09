import { Module } from '@nestjs/common';
import { OwnerController } from './owners.controller';
import { OwnerService } from './owners.service';
import { OwnerDocumentsController } from './owners-documents/owners-documents.controller';
import { OwnerDocumentsService } from './owners-documents/owners-documents.service';
import { OwnerVehiclesController } from './owners-vehicles/owners-vehicles.controller';
import { OwnerVehiclesService } from './owners-vehicles/owners-vehicles.service';

@Module({
    controllers: [
        OwnerController,
        OwnerDocumentsController,
        OwnerVehiclesController,
    ],
    providers: [OwnerService, OwnerDocumentsService, OwnerVehiclesService],
})
export class OwnersModule {}
