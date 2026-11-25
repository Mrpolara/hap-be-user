import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class UpdateOwnerVehicleStatusRequestDto {
    @ApiProperty({ enum: ['active', 'inactive'] })
    @IsIn(['active', 'inactive'])
    status: 'active' | 'inactive';
}
