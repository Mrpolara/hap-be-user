import { Module } from '@nestjs/common';
import { DatabaseModule } from '@/database/database.module';
import { AdminController } from './admin/admin.controller';
import { AdminService } from './admin/admin.service';
import { VehiclesController } from './vehicles.controller';
import { VehiclesService } from './vehicles.service';

@Module({
    controllers: [AdminController, VehiclesController],
    imports: [DatabaseModule],
    providers: [AdminService, VehiclesService],
})
export class AdminModule {}
