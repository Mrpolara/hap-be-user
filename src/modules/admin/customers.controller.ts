import { apiSuccess } from '@/common/http/api-envelope';
import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import { Roles } from '@/modules/auth/decorators/roles.decorator';

import { AdminAccountsService } from './accounts.service';
import { ListAdminCustomersQueryDto } from './dto/list-admin-customers.query.dto';

/*
 * Customer directory under /api/v1/admin/customers.
 * Default-deny JWT. platform_admin and sub_admin may read.
 */
@ApiTags('Admin')
@ApiBearerAuth()
@Roles('platform_admin', 'sub_admin')
@Controller({ path: 'admin/customers', version: '1' })
export class CustomersController {
    constructor(private readonly accounts: AdminAccountsService) {}

    /*
     * Customer list with search, sort whitelist, status filter, and pagination.
     */
    @Get()
    @ApiOkResponse()
    async list(@Query() query: ListAdminCustomersQueryDto) {
        return apiSuccess(
            'Customers retrieved successfully',
            await this.accounts.listCustomers(query),
        );
    }

    /*
     * Customer profile with KYC summary and recent booking history.
     */
    @Get(':id')
    @ApiOkResponse()
    async get(@Param('id', new ParseUUIDPipe()) id: string) {
        return apiSuccess(
            'Customer retrieved successfully',
            await this.accounts.getCustomer(id),
        );
    }
}
