import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PaymentOrderViewDto {
    @ApiProperty({ format: 'uuid' })
    bookingId!: string;

    @ApiProperty({ format: 'uuid' })
    paymentId!: string;

    @ApiProperty({ example: 'order_MockRazorpayId' })
    orderId!: string;

    @ApiProperty({ example: '736.00' })
    amount!: string;

    @ApiProperty({ example: 'INR' })
    currency!: 'INR';

    @ApiProperty({ example: 'rzp_test_...' })
    keyId!: string;
}

export class PaymentOrderCreatedResponseDto {
    @ApiProperty({ example: true })
    success!: boolean;

    @ApiProperty()
    message!: string;

    @ApiProperty({ type: PaymentOrderViewDto })
    data!: PaymentOrderViewDto;
}

export class PaymentWebhookResultDto {
    @ApiProperty({ enum: ['confirmed', 'ignored', 'accepted'] })
    status!: 'confirmed' | 'ignored' | 'accepted';

    @ApiPropertyOptional({ format: 'uuid' })
    bookingId?: string;
}

export class PaymentWebhookOkResponseDto {
    @ApiProperty({ example: true })
    success!: boolean;

    @ApiProperty()
    message!: string;

    @ApiProperty({ type: PaymentWebhookResultDto })
    data!: PaymentWebhookResultDto;
}
