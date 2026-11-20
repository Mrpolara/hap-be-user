import { IsUUID } from 'class-validator';

/*
 * Favorite a single active vehicle. The user id comes from the JWT, not the body.
 */
export class AddFavoriteRequestDto {
    @IsUUID()
    vehicleId!: string;
}
