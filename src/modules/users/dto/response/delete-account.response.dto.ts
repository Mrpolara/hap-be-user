import { ApiProperty } from '@nestjs/swagger';

export class DeleteAccountDataDto {
    @ApiProperty({
        description:
            'Timestamp when ordinary access ended. KYC rows are not erased by this response.',
    })
    deletedAt: string;
}

export class DeleteAccountResponseDto {
    @ApiProperty()
    success: boolean;

    @ApiProperty()
    message: string;

    @ApiProperty({ type: DeleteAccountDataDto })
    data: DeleteAccountDataDto;
}
