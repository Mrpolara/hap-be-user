import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DatabaseModule } from '@/database/database.module';
import { AuthModule } from '@/modules/auth/auth.module';
import { FirebaseModule } from '@/integrations/firebase/firebase.module';
import { VehiclesController } from './vehicles.controller';
import { VehiclesService } from './vehicles.service';
import { DiscoveryRateLimitsGuard } from './guards/discovery-rate-limits.guard';

@Module({
    imports: [DatabaseModule, AuthModule, FirebaseModule],
    controllers: [VehiclesController],
    providers: [
        VehiclesService,
        { provide: APP_GUARD, useClass: DiscoveryRateLimitsGuard },
    ],
})
export class VehiclesModule {}
