import { apiSuccess } from '@/common/http/api-envelope';
import {
    Body,
    Controller,
    Headers,
    HttpCode,
    Param,
    ParseUUIDPipe,
    Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiTags } from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';

import { CreatePaymentOrderRequestDto } from './dto/create-payment-order.request.dto';
import { PaymentOrderCreatedResponseDto } from './dto/payment-swagger.response.dto';
import { PaymentsService } from './payments.service';
import { PAYMENT_RESPONSE_MESSAGES } from './response-messages.constants';

/*
 * Customer payment-order create under /api/v1/bookings/:id/payment-orders.
 * Default-deny JWT. The service checks ownership, pending_payment, and the
 * deadline. The body cannot carry an amount.
 */
@ApiTags('Payments')
@ApiBearerAuth()
@Controller({ path: 'bookings', version: '1' })
export class BookingPaymentsController {
    constructor(private readonly payments: PaymentsService) {}

    @Post(':id/payment-orders')
    @HttpCode(201)
    @ApiCreatedResponse({ type: PaymentOrderCreatedResponseDto })
    async createOrder(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) id: string,
        @Headers('idempotency-key') idempotencyKey: string | undefined,
        @Body() quote: CreatePaymentOrderRequestDto,
    ) {
        return apiSuccess(
            PAYMENT_RESPONSE_MESSAGES.ORDER_CREATED,
            await this.payments.createOrder(
                actor.userId,
                id,
                idempotencyKey,
                quote,
            ),
        );
    }
}
