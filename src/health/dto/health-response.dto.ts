// src/health/dto/health-response.dto.ts

import { ApiProperty } from '@nestjs/swagger';

export class HealthResponseDto {
    @ApiProperty({
        example: 'ok',
        enum: ['ok', 'error'],
    })
    status!: 'ok' | 'error';

    @ApiProperty({
        example: {},
        type: Object,
    })
    info!: Record<string, unknown>;

    @ApiProperty({
        example: {},
        type: Object,
    })
    error!: Record<string, unknown>;

    @ApiProperty({
        example: { database: { status: 'up' } },
        type: Object,
    })
    details!: Record<string, unknown>;
}
