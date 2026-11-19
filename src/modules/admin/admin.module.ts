import { Module } from '@nestjs/common';
import { DatabaseModule } from '@/database/database.module';
import { UsersDocumentsModule } from '@/modules/users/users-documents/users-documents.module';
import { AdminController } from './admin/admin.controller';
import { AdminRepository } from './admin/admin.repository';
import { AdminService } from './admin/admin.service';
import { AdminVehiclesRepository } from './admin-vehicles.repository';
import { VehiclesController } from './vehicles.controller';
import { VehiclesService } from './vehicles.service';

@Module({
    controllers: [AdminController, VehiclesController],
    imports: [DatabaseModule, UsersDocumentsModule],
    providers: [
        AdminRepository,
        AdminService,
        AdminVehiclesRepository,
        VehiclesService,
    ],
})
export class AdminModule {}
