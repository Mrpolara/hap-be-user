// src/modules/customers/customers-documents/customers-documents.controller.ts

import {
    Body,
    Controller,
    Get,
    HttpCode,
    HttpStatus,
    Post,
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

import type { User } from '@/database/types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';

import { CustomersDocumentsService } from './customers-documents.service';
import { CreateCustomerDocumentRequestDto } from './dto/request/create-customer-document.request.dto';
import { CreateCustomerDocumentResponseDto } from './dto/response/create-customer-document.response.dto';
import { GetCustomerDocumentsResponseDto } from './dto/response/get-customer-documents.response.dto';
import { CUSTOMER_DOCUMENT_RESPONSE_MESSAGES } from './response-messages.constants';
import type {
    CustomerDocumentResponse,
    CustomerDocumentsListResponse,
} from './customers-documents.types';

/**
 * Handles authenticated customer document endpoints.
 *
 * Provides access to documents belonging to the authenticated customer.
 */
@ApiTags('Customer Documents')
@ApiBearerAuth()
@Controller({
    path: '',
    version: '1',
})
export class CustomersDocumentsController {
    constructor(
        private readonly customersDocumentsService: CustomersDocumentsService,
    ) {}

    /**
     * Retrieves all documents belonging to the authenticated customer.
     *
     * @param user Authenticated user.
     * @returns The customer's documents.
     */
    @Get()
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Get my documents',
        description:
            'Retrieves all documents associated with the authenticated customer.',
    })
    @ApiOkResponse({
        description:
            CUSTOMER_DOCUMENT_RESPONSE_MESSAGES.CUSTOMER_DOCUMENTS_RETRIEVED_SUCCESSFULLY,
        type: GetCustomerDocumentsResponseDto,
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async getMyDocuments(
        @CurrentUser() user: User,
    ): Promise<CustomerDocumentsListResponse> {
        const documents = await this.customersDocumentsService.findByUserId(
            user.id,
        );

        return {
            success: true,
            message:
                CUSTOMER_DOCUMENT_RESPONSE_MESSAGES.CUSTOMER_DOCUMENTS_RETRIEVED_SUCCESSFULLY,
            data: documents,
        };
    }

    /**
     * Creates a new document for the authenticated customer.
     *
     * @param user Authenticated user.
     * @param dto Document data supplied by the customer.
     * @returns The newly created customer document.
     */
    @Post()
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({
        summary: 'Create my document',
        description: 'Creates a new document for the authenticated customer.',
    })
    @ApiCreatedResponse({
        description:
            CUSTOMER_DOCUMENT_RESPONSE_MESSAGES.CUSTOMER_DOCUMENT_CREATED_SUCCESSFULLY,
        type: CreateCustomerDocumentResponseDto,
    })
    @ApiBadRequestResponse({
        description: 'The supplied document data is invalid.',
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async createMyDocument(
        @CurrentUser() user: User,
        @Body() dto: CreateCustomerDocumentRequestDto,
    ): Promise<CustomerDocumentResponse> {
        const document = await this.customersDocumentsService.create(user.id, {
            ...dto,
            expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        });

        return {
            success: true,
            message:
                CUSTOMER_DOCUMENT_RESPONSE_MESSAGES.CUSTOMER_DOCUMENT_CREATED_SUCCESSFULLY,
            data: document,
        };
    }
}
