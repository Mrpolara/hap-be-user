import {
    IsInt,
    IsOptional,
    IsString,
    Max,
    MaxLength,
    Min,
} from 'class-validator';

/*
 * Customer edit of rating and comment. The service requires at least one field.
 * Delete is not supported. Admin soft-hide is a separate route.
 */
export class UpdateReviewRequestDto {
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(5)
    rating?: number;

    @IsOptional()
    @IsString()
    @MaxLength(1000)
    comment?: string;
}
