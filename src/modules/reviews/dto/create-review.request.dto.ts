import {
    IsInt,
    IsOptional,
    IsString,
    Max,
    MaxLength,
    Min,
} from 'class-validator';

/*
 * Post-trip review. Rating is required. Comment is optional. There is no delete.
 */
export class CreateReviewRequestDto {
    @IsInt()
    @Min(1)
    @Max(5)
    rating!: number;

    @IsOptional()
    @IsString()
    @MaxLength(1000)
    comment?: string;
}
