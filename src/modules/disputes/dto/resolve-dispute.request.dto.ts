import {
    IsOptional,
    IsString,
    Matches,
    MaxLength,
    MinLength,
} from 'class-validator';

/*
 * Admin outcome. Omitted amounts mean no damage. depositWithheldAmount is the
 * part of the deposit that is not refunded. payoutAdjustmentAmount is subtracted
 * from the owner rental. Neither field is a commission rate.
 */
const MONEY = /^\d{1,10}(\.\d{1,2})?$/;

export class ResolveDisputeRequestDto {
    @IsString()
    @MinLength(1)
    @MaxLength(2000)
    resolution!: string;

    @IsOptional()
    @Matches(MONEY)
    depositWithheldAmount?: string;

    @IsOptional()
    @Matches(MONEY)
    payoutAdjustmentAmount?: string;
}
