// src/modules/customers/customers-documents/customers-documents.controller.ts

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

@Controller('customers/me/documents')
@UseGuards(JwtAuthGuard)
export class CustomersDocumentsController {
    constructor(
        private readonly customerDocumentsService: CustomerDocumentsService,
    ) {}

    @Get()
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

    @Post()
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
