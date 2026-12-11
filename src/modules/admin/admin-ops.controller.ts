import { apiSuccess } from '@/common/http/api-envelope';
import {
    Body,
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
    Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';

import { AdminOpsService } from './admin-ops.service';
import { CancelBookingRequestDto } from '@/modules/bookings/dto/cancel-booking.request.dto';
import { ListAdminBookingsQueryDto } from './dto/list-admin-bookings.query.dto';
import { ListAdminPaymentsQueryDto } from './dto/list-admin-payments.query.dto';
import { ListAdminPayoutsQueryDto } from './dto/list-admin-payouts.query.dto';
import { PatchPlatformSettingsRequestDto } from './dto/patch-platform-settings.request.dto';

/*
 * Admin ops reads and mutations under /api/v1/admin/...
 * Settings PATCH and jobs are platform_admin only; reads allow sub_admin.
 */
@ApiTags('Admin')
@ApiBearerAuth()
@Controller({ path: 'admin', version: '1' })
export class AdminOpsController {
    constructor(private readonly ops: AdminOpsService) {}

    @Get('dashboard')
    @Roles('platform_admin', 'sub_admin')
    @ApiOkResponse()
    async dashboard() {
        return apiSuccess(
            'Dashboard retrieved successfully',
            await this.ops.dashboard(),
        );
    }

    @Get('bookings')
    @Roles('platform_admin', 'sub_admin')
    @ApiOkResponse()
    async listBookings(@Query() query: ListAdminBookingsQueryDto) {
        return apiSuccess(
            'Bookings retrieved successfully',
            await this.ops.listBookings(query),
        );
    }

    @Get('bookings/:id')
    @Roles('platform_admin', 'sub_admin')
    @ApiOkResponse()
    async getBooking(@Param('id', new ParseUUIDPipe()) id: string) {
        return apiSuccess(
            'Booking retrieved successfully',
            await this.ops.getBooking(id),
        );
    }

    @Post('bookings/:id/cancel')
    @Roles('platform_admin')
    @ApiOkResponse()
    async cancelBooking(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) id: string,
        @Body() body: CancelBookingRequestDto,
    ) {
        return apiSuccess(
            'Booking cancelled successfully',
            await this.ops.cancelBooking(actor.userId, id, body.reason),
        );
    }

    @Get('payments')
    @Roles('platform_admin', 'sub_admin')
    @ApiOkResponse()
    async listPayments(@Query() query: ListAdminPaymentsQueryDto) {
        return apiSuccess(
            'Payments retrieved successfully',
            await this.ops.listPayments(query),
        );
    }

    @Get('payments/:id')
    @Roles('platform_admin', 'sub_admin')
    @ApiOkResponse()
    async getPayment(@Param('id', new ParseUUIDPipe()) id: string) {
        return apiSuccess(
            'Payment retrieved successfully',
            await this.ops.getPayment(id),
        );
    }

    @Get('payouts')
    @Roles('platform_admin', 'sub_admin')
    @ApiOkResponse()
    async listPayouts(@Query() query: ListAdminPayoutsQueryDto) {
        return apiSuccess(
            'Payouts retrieved successfully',
            await this.ops.listPayouts(query),
        );
    }

    @Get('platform-settings')
    @Roles('platform_admin')
    @ApiOkResponse()
    async getSettings() {
        return apiSuccess(
            'Platform settings retrieved successfully',
            await this.ops.getPlatformSettings(),
        );
    }

    @Patch('platform-settings')
    @Roles('platform_admin')
    @ApiOkResponse()
    async patchSettings(
        @CurrentUser() actor: AuthenticatedUser,
        @Body() body: PatchPlatformSettingsRequestDto,
    ) {
        return apiSuccess(
            'Platform settings updated successfully',
            await this.ops.patchPlatformSettings(actor.userId, body),
        );
    }

    @Get('tax-rules')
    @Roles('platform_admin')
    @ApiOkResponse()
    async listTaxRules() {
        return apiSuccess(
            'Tax rules retrieved successfully',
            await this.ops.listTaxRules(),
        );
    }
}
