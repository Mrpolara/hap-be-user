import { apiSuccess } from '@/common/http/api-envelope';
import { Controller, HttpCode, Post, Req } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';

import { Public } from '@/modules/auth/decorators/public.decorator';

import { PaymentWebhookOkResponseDto } from './dto/payment-swagger.response.dto';
import { PaymentsService } from './payments.service';
import { PAYMENT_RESPONSE_MESSAGES } from './response-messages.constants';

/*
 * Public Razorpay webhook. There is no JWT. The service verifies the
 * signature over the raw body before it locks a booking or writes a capture.
 */
@ApiTags('Payments')
@Controller({ path: 'payments', version: '1' })
export class PaymentsWebhookController {
    constructor(private readonly payments: PaymentsService) {}

    @Public()
    @Post('razorpay/webhook')
    @HttpCode(200)
    @ApiOkResponse({ type: PaymentWebhookOkResponseDto })
    async webhook(@Req() request: FastifyRequest) {
        const header = request.headers['x-razorpay-signature'];
        const signature = Array.isArray(header) ? header[0] : header;
        return apiSuccess(
            PAYMENT_RESPONSE_MESSAGES.WEBHOOK,
            await this.payments.captureWebhook(
                this.rawBody(request),
                signature,
            ),
        );
    }

    private rawBody(request: FastifyRequest): Buffer | undefined {
        const raw = request.rawBody;
        if (Buffer.isBuffer(raw)) return raw;
        if (typeof raw === 'string') return Buffer.from(raw);
        return undefined;
    }
}
