import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateOwnerPayoutRequestDto {
    @ApiProperty({
        description:
            'Tokenized payout account reference from the payment provider.',
        maxLength: 255,
    })
    @IsString()
    @MinLength(1)
    @MaxLength(255)
    payoutAccountRef: string;
}
