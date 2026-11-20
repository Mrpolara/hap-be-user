import { IsBoolean } from 'class-validator';

/*
 * Owner return decision. true records vehicle acceptance for deposit release.
 * false completes the trip and leaves acceptance unset. There is no amount.
 */
export class CompleteBookingRequestDto {
    @IsBoolean()
    vehicleOk!: boolean;
}
