import { apiSuccess } from '@/common/http/api-envelope';
import {
    Body,
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
    Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';

import { ListAdminDocumentsQueryDto } from '../dto/list-admin-documents.query.dto';
import { ReviewUserDocumentRequestDto } from '../dto/review-user-document.request.dto';
import { AdminService } from './admin.service';

/*
 * User-document review under /api/v1/admin/documents.
 * Default-deny JWT. Only platform_admin, loaded from the database, may decide.
 */
@ApiTags('Admin')
@ApiBearerAuth()
@Roles('platform_admin')
@Controller({ path: 'admin/documents', version: '1' })
export class AdminController {
    constructor(private readonly adminService: AdminService) {}

    /*
     * KYC queue with search, sort whitelist, filters, and pagination.
     * No status returns pending and under_review. platform_admin only.
     */
    @Get()
    @ApiOkResponse()
    async list(@Query() query: ListAdminDocumentsQueryDto) {
        return apiSuccess(
            'User documents retrieved successfully',
            await this.adminService.listDocuments(query),
        );
    }

    /*
     * Document verification history from audit_logs for this document id.
     */
    @Get(':id/history')
    @ApiOkResponse()
    async history(@Param('id', new ParseUUIDPipe()) documentId: string) {
        return apiSuccess(
            'User document history retrieved successfully',
            await this.adminService.getDocumentHistory(documentId),
        );
    }

    @Post(':id/verify')
    @ApiOkResponse()
    async verify(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) documentId: string,
    ) {
        return apiSuccess(
            'User document verified successfully',
            await this.adminService.reviewDocument(
                actor.userId,
                documentId,
                'verified',
                null,
            ),
        );
    }

    @Post(':id/reject')
    @ApiOkResponse()
    async reject(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) documentId: string,
        @Body() body: ReviewUserDocumentRequestDto,
    ) {
        return apiSuccess(
            'User document rejected successfully',
            await this.adminService.reviewDocument(
                actor.userId,
                documentId,
                'rejected',
                body.reason ?? null,
            ),
        );
    }
}
