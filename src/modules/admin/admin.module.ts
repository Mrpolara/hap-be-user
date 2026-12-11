import { Module } from '@nestjs/common';
import { DatabaseModule } from '@/database/database.module';
import { FirebaseModule } from '@/integrations/firebase/firebase.module';
import { BookingsModule } from '@/modules/bookings/bookings.module';
import { PaymentsModule } from '@/modules/payments/payments.module';
import { PayoutsModule } from '@/modules/payouts/payouts.module';
import { UsersDocumentsModule } from '@/modules/users/users-documents/users-documents.module';
import { UsersModule } from '@/modules/users/users.module';

import { AdminAccountsRepository } from './accounts.repository';
import { AdminAccountsService } from './accounts.service';
import { AdminController } from './admin/admin.controller';
import { AdminRepository } from './admin/admin.repository';
import { AdminService } from './admin/admin.service';
import { AdminFeaturesController } from './admin-features.controller';
import { AdminFeaturesRepository } from './admin-features.repository';
import { AdminFeaturesService } from './admin-features.service';
import { AdminJobsController } from './admin-jobs.controller';
import { AdminJobsRepository } from './admin-jobs.repository';
import { AdminJobsService } from './admin-jobs.service';
import { AdminModerationController } from './admin-moderation.controller';
import { AdminModerationRepository } from './admin-moderation.repository';
import { AdminModerationService } from './admin-moderation.service';
import { AdminOpsController } from './admin-ops.controller';
import { AdminOpsRepository } from './admin-ops.repository';
import { AdminOpsService } from './admin-ops.service';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersRepository } from './admin-users.repository';
import { AdminUsersService } from './admin-users.service';
import { AdminVehiclesRepository } from './admin-vehicles.repository';
import { CustomersController } from './customers.controller';
import { OwnersController } from './owners.controller';
import { VehiclesController } from './vehicles.controller';
import { VehiclesService } from './vehicles.service';

/*
 * Admin review and Phase 1–2 ops APIs.
 * Document/vehicle decisions, customer/owner directory, staff lifecycle,
 * bookings/payments/settings/jobs, moderation, features. Roles from DB.
 */
@Module({
    controllers: [
        AdminController,
        VehiclesController,
        CustomersController,
        OwnersController,
        AdminUsersController,
        AdminOpsController,
        AdminJobsController,
        AdminModerationController,
        AdminFeaturesController,
    ],
    imports: [
        DatabaseModule,
        FirebaseModule,
        UsersDocumentsModule,
        UsersModule,
        BookingsModule,
        PaymentsModule,
        PayoutsModule,
    ],
    providers: [
        AdminRepository,
        AdminService,
        AdminVehiclesRepository,
        VehiclesService,
        AdminAccountsRepository,
        AdminAccountsService,
        AdminUsersRepository,
        AdminUsersService,
        AdminOpsRepository,
        AdminOpsService,
        AdminJobsRepository,
        AdminJobsService,
        AdminModerationRepository,
        AdminModerationService,
        AdminFeaturesRepository,
        AdminFeaturesService,
    ],
})
export class AdminModule {}
