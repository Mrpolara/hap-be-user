// src/modules/customers/customers-documents/customers-documents.controller.ts

import {
    ApiBadRequestResponse,
    ApiBearerAuth,
    ApiOkResponse,
    ApiOperation,
    ApiTags,
    ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';

import { JwtAuthGuard } from '@/modules/auth/guards/jwt-auth.guard';

import { CustomerDocumentsService } from './customer-documents.service';
import { CreateCustomerDocumentDto } from './dto/create-customer-document.dto';
import { CUSTOMER_DOCUMENT_RESPONSE_MESSAGES } from './response-messages.constants';

import type { FastifyRequest } from 'fastify';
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
    path: 'customers/me/documents',
    version: '1',
})
@UseGuards(JwtAuthGuard)
export class CustomersDocumentsController {
    constructor(
        private readonly customerDocumentsService: CustomerDocumentsService,
    ) {}

    /**
     * Retrieves all documents belonging to the authenticated customer.
     *
     * @param request Fastify request containing the authenticated user's ID.
     * @returns The customer's documents.
     */
    @Get()
    @ApiOperation({
        summary: 'Get my documents',
        description:
            'Retrieves all documents associated with the authenticated customer.',
    })
    @ApiOkResponse({
        description:
            CUSTOMER_DOCUMENT_RESPONSE_MESSAGES.CUSTOMER_DOCUMENTS_RETRIEVED_SUCCESSFULLY,
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async getMyDocuments(
        @Req() request: FastifyRequest,
    ): Promise<CustomerDocumentsListResponse> {
        const documents = await this.customerDocumentsService.findByUserId(
            request.user.userId,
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
     * @param request Fastify request containing the authenticated user's ID.
     * @param dto Document data supplied by the customer.
     * @returns The newly created customer document.
     */
    @Post()
    @ApiOperation({
        summary: 'Create my document',
        description: 'Creates a new document for the authenticated customer.',
    })
    @ApiOkResponse({
        description:
            CUSTOMER_DOCUMENT_RESPONSE_MESSAGES.CUSTOMER_DOCUMENT_CREATED_SUCCESSFULLY,
    })
    @ApiBadRequestResponse({
        description: 'The supplied document data is invalid.',
    })
    @ApiUnauthorizedResponse({
        description: 'Missing, invalid, or revoked access token.',
    })
    async createMyDocument(
        @Req() request: FastifyRequest,
        @Body() dto: CreateCustomerDocumentDto,
    ): Promise<CustomerDocumentResponse> {
        const document = await this.customerDocumentsService.create(
            request.user.userId,
            {
                ...dto,
                expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
            },
        );

        return {
            success: true,
            message:
                CUSTOMER_DOCUMENT_RESPONSE_MESSAGES.CUSTOMER_DOCUMENT_CREATED_SUCCESSFULLY,
            data: document,
        };
    }
}
