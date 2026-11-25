import {
    ArrayMaxSize,
    IsArray,
    IsOptional,
    IsString,
    IsUUID,
    MaxLength,
    MinLength,
} from 'class-validator';

/*
 * Owner damage claim. The reason is required. Evidence ids are optional
 * user_documents owned by that owner. There is no money field: the admin
 * sets deposit and payout impact on resolve.
 */
export class OpenDisputeRequestDto {
    @IsString()
    @MinLength(1)
    @MaxLength(500)
    reason!: string;

    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10)
    @IsUUID('all', { each: true })
    evidenceDocumentIds?: string[];
}
