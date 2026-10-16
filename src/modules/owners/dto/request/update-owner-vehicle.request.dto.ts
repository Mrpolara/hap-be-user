import { PartialType } from '@nestjs/swagger';
import { ApiHideProperty } from '@nestjs/swagger';
import { IsEmpty } from 'class-validator';

import { AtLeastOneField } from '@/common/validators/at-least-one-field.validator';

import { CreateOwnerVehicleRequestDto } from './create-owner-vehicle.request.dto';

export class UpdateOwnerVehicleRequestDto extends PartialType(
    CreateOwnerVehicleRequestDto,
) {
    @ApiHideProperty()
    @IsEmpty()
    @AtLeastOneField([
        'brand',
        'model',
        'registrationNumber',
        'manufacturingYear',
        'seatingCapacity',
        'color',
        'dailyRate',
        'hourlyRate',
        'securityDeposit',
        'latitude',
        'longitude',
        'instantBook',
        'commercialUse',
        'vehicleType',
        'transmission',
        'fuelType',
        'area',
        'cityId',
    ])
    private readonly _vehicle?: never;
}
