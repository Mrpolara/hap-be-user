import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Patch,
    ParseUUIDPipe,
    Post,
    Put,
} from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiCreatedResponse,
    ApiOkResponse,
    ApiTags,
} from '@nestjs/swagger';

import type { AuthenticatedUser } from '@/modules/auth/auth.types';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';

import { AddOwnerVehicleDocumentRequestDto } from './dto/request/add-owner-vehicle-document.request.dto';
import { AddOwnerVehicleImageRequestDto } from './dto/request/add-owner-vehicle-image.request.dto';
import { CreateOwnerVehicleRequestDto } from './dto/request/create-owner-vehicle.request.dto';
import { CreateOwnerVehicleUploadRequestDto } from './dto/request/create-owner-vehicle-upload.request.dto';
import { UpdateOwnerVehicleStatusRequestDto } from './dto/request/update-owner-vehicle-status.request.dto';
import { UpdateOwnerVehicleRequestDto } from './dto/request/update-owner-vehicle.request.dto';
import { CreateVehicleAvailabilityBlockRequestDto } from './dto/request/create-vehicle-availability-block.request.dto';
import { ReplaceOwnerVehicleFeaturesRequestDto } from './dto/request/replace-owner-vehicle-features.request.dto';
import { OWNER_RESPONSE_MESSAGES } from './response-messages.constants';
import { OwnersVehiclesService } from './owners-vehicles.service';

@ApiTags('Owners')
@ApiBearerAuth()
@Roles('owner')
@Controller({ path: 'owners/vehicles', version: '1' })
export class OwnersVehiclesController {
    constructor(private readonly vehiclesService: OwnersVehiclesService) {}

    @Post()
    @ApiCreatedResponse()
    async create(
        @CurrentUser() actor: AuthenticatedUser,
        @Body() body: CreateOwnerVehicleRequestDto,
    ) {
        return {
            success: true,
            message: OWNER_RESPONSE_MESSAGES.VEHICLE_CREATED,
            data: await this.vehiclesService.create(actor.userId, body),
        };
    }

    @Get(':id')
    @ApiOkResponse()
    async get(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
    ) {
        return {
            success: true,
            message: OWNER_RESPONSE_MESSAGES.VEHICLE_RETRIEVED,
            data: await this.vehiclesService.findOwned(actor.userId, vehicleId),
        };
    }

    @Post(':id/uploads')
    @ApiCreatedResponse()
    async createUpload(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
        @Body() body: CreateOwnerVehicleUploadRequestDto,
    ) {
        return {
            success: true,
            message: OWNER_RESPONSE_MESSAGES.VEHICLE_UPLOAD_CREATED,
            data: await this.vehiclesService.issueUpload(
                actor.userId,
                vehicleId,
                body.purpose,
                body.contentType,
            ),
        };
    }

    @Patch(':id')
    @ApiOkResponse()
    async update(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
        @Body() body: UpdateOwnerVehicleRequestDto,
    ) {
        return {
            success: true,
            message: OWNER_RESPONSE_MESSAGES.VEHICLE_UPDATED,
            data: await this.vehiclesService.update(
                actor.userId,
                vehicleId,
                body,
            ),
        };
    }

    @Post(':id/images')
    @ApiCreatedResponse()
    async addImage(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
        @Body() body: AddOwnerVehicleImageRequestDto,
    ) {
        return {
            success: true,
            message: OWNER_RESPONSE_MESSAGES.VEHICLE_IMAGE_ADDED,
            data: await this.vehiclesService.addImage(
                actor.userId,
                vehicleId,
                body.storageKey,
                body.isPrimary,
            ),
        };
    }

    @Delete(':id/images/:imageId')
    async deleteImage(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
        @Param('imageId', new ParseUUIDPipe()) imageId: string,
    ) {
        await this.vehiclesService.deleteImage(
            actor.userId,
            vehicleId,
            imageId,
        );
        return {
            success: true,
            message: 'Vehicle image deleted successfully',
            data: null,
        };
    }

    @Patch(':id/images/:imageId/primary')
    async setPrimaryImage(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
        @Param('imageId', new ParseUUIDPipe()) imageId: string,
    ) {
        return {
            success: true,
            message: 'Vehicle primary image updated successfully',
            data: await this.vehiclesService.setPrimaryImage(
                actor.userId,
                vehicleId,
                imageId,
            ),
        };
    }

    @Put(':id/features')
    async replaceFeatures(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
        @Body() body: ReplaceOwnerVehicleFeaturesRequestDto,
    ) {
        return {
            success: true,
            message: 'Vehicle features updated successfully',
            data: await this.vehiclesService.replaceFeatures(
                actor.userId,
                vehicleId,
                body.features,
            ),
        };
    }

    @Post(':id/documents')
    @ApiCreatedResponse()
    async addDocument(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
        @Body() body: AddOwnerVehicleDocumentRequestDto,
    ) {
        return {
            success: true,
            message: OWNER_RESPONSE_MESSAGES.VEHICLE_DOCUMENT_ADDED,
            data: await this.vehiclesService.addDocument(
                actor.userId,
                vehicleId,
                body,
            ),
        };
    }

    @Post(':id/submit')
    @ApiOkResponse()
    async submit(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
    ) {
        return {
            success: true,
            message: OWNER_RESPONSE_MESSAGES.VEHICLE_SUBMITTED,
            data: await this.vehiclesService.submit(actor.userId, vehicleId),
        };
    }

    @Patch(':id/status')
    @ApiOkResponse()
    async setStatus(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
        @Body() body: UpdateOwnerVehicleStatusRequestDto,
    ) {
        return {
            success: true,
            message: OWNER_RESPONSE_MESSAGES.VEHICLE_STATUS_UPDATED,
            data: await this.vehiclesService.setStatus(
                actor.userId,
                vehicleId,
                body.status,
            ),
        };
    }

    @Post(':id/blocks')
    async createBlock(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
        @Body() body: CreateVehicleAvailabilityBlockRequestDto,
    ) {
        return {
            success: true,
            message: 'Availability block created successfully',
            data: await this.vehiclesService.createBlock(
                actor.userId,
                vehicleId,
                body.startsAt,
                body.endsAt,
                body.reason,
            ),
        };
    }

    @Get(':id/blocks')
    async listBlocks(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
    ) {
        return {
            success: true,
            message: 'Availability blocks retrieved successfully',
            data: await this.vehiclesService.listBlocks(
                actor.userId,
                vehicleId,
            ),
        };
    }

    @Delete(':id/blocks/:blockId')
    async deleteBlock(
        @CurrentUser() actor: AuthenticatedUser,
        @Param('id', new ParseUUIDPipe()) vehicleId: string,
        @Param('blockId', new ParseUUIDPipe()) blockId: string,
    ) {
        await this.vehiclesService.deleteBlock(
            actor.userId,
            vehicleId,
            blockId,
        );
        return {
            success: true,
            message: 'Availability block deleted successfully',
            data: null,
        };
    }
}
