// src/modules/users/users-documents/users-documents.controller.ts

import { apiSuccess } from '@/common/http/api-envelope';
import {
    Body,
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    Post,
    UseGuards,
} from '@nestjs/common';
import {
    ApiBadRequestResponse,
    ApiBearerAuth,
    ApiCreatedResponse,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
    ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';

import { UsersDocumentsService } from './users-documents.service';
import { CreateUserDocumentRequestDto } from './dto/request/create-user-document.request.dto';
import { CreateUserDocumentResponseDto } from './dto/response/create-user-document.response.dto';
import { GetUserDocumentsResponseDto } from './dto/response/get-user-documents.response.dto';
import { USER_DOCUMENT_RESPONSE_MESSAGES } from './response-messages.constants';
import type {
    UserDocumentResponse,
    UserDocumentsListResponse,
} from './users-documents.types';

/*
 * Authenticated document list and create under /api/v1/users/me/documents.
 * Default-deny JWT. Responses mask document numbers; ciphertext stays in Postgres.
 */
@ApiTags('User Documents')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller({
    path: 'users/me/documents',
    version: '1',
})
export class UsersDocumentsController {
    constructor(
        private readonly usersDocumentsService: UsersDocumentsService,
    ) {}

    @Get()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Get my documents',
        description:
            'Retrieves all documents associated with the authenticated user.',
    })
    @ApiOkResponse({
        description:
            USER_DOCUMENT_RESPONSE_MESSAGES.USER_DOCUMENTS_RETRIEVED_SUCCESSFULLY,
        type: GetUserDocumentsResponseDto,
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async getMyDocuments(
        @CurrentUser() user: AuthenticatedUser,
    ): Promise<UserDocumentsListResponse> {
        const documents = await this.usersDocumentsService.findByUserId(
            user.userId,
        );

        return apiSuccess(
            USER_DOCUMENT_RESPONSE_MESSAGES.USER_DOCUMENTS_RETRIEVED_SUCCESSFULLY,
            documents,
        );
    }

    @Post()
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({
        summary: 'Create my document',
        description: 'Creates a new document for the authenticated user.',
    })
    @ApiCreatedResponse({
        description:
            USER_DOCUMENT_RESPONSE_MESSAGES.USER_DOCUMENT_CREATED_SUCCESSFULLY,
        type: CreateUserDocumentResponseDto,
    })
    @ApiBadRequestResponse({
        description: 'The supplied document data is invalid.',
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async createMyDocument(
        @CurrentUser() user: AuthenticatedUser,
        @Body() dto: CreateUserDocumentRequestDto,
    ): Promise<UserDocumentResponse> {
        const document = await this.usersDocumentsService.create(user.userId, {
            ...dto,
            expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        });

        return apiSuccess(
            USER_DOCUMENT_RESPONSE_MESSAGES.USER_DOCUMENT_CREATED_SUCCESSFULLY,
            document,
        );
    }
}
