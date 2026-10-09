import { Module } from '@nestjs/common';
import { OwnerVehiclesController } from '@/modules/owners/owners-vehicles/owners-vehicles.controller';

@Module({
    controllers: [OwnerVehiclesController],
    providers: [],
})
export class OwnerVehicleModule {}
