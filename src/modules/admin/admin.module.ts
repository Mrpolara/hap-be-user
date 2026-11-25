import { Module } from '@nestjs/common';
import { DatabaseModule } from '@/database/database.module';
import { FirebaseModule } from '@/integrations/firebase/firebase.module';
import { UsersDocumentsModule } from '@/modules/users/users-documents/users-documents.module';
import { AdminController } from './admin/admin.controller';
import { AdminRepository } from './admin/admin.repository';
import { AdminService } from './admin/admin.service';
import { AdminVehiclesRepository } from './admin-vehicles.repository';
import { VehiclesController } from './vehicles.controller';
import { VehiclesService } from './vehicles.service';

/*
 * Admin review.
 * Vehicle approve and reject, and user-document verify and reject, each commit
 * the decision and its audit row together. Roles are loaded from the database.
 */
@Module({
    controllers: [AdminController, VehiclesController],
    imports: [DatabaseModule, FirebaseModule, UsersDocumentsModule],
    providers: [
        AdminRepository,
        AdminService,
        AdminVehiclesRepository,
        VehiclesService,
    ],
})
export class AdminModule {}
