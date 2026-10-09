import { Test, TestingModule } from '@nestjs/testing';
import { OwnerVehiclesController } from './owners-vehicles.controller';

describe('OwnerVehiclesController', () => {
    let controller: OwnerVehiclesController;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            controllers: [OwnerVehiclesController],
        }).compile();

        controller = module.get<OwnerVehiclesController>(
            OwnerVehiclesController,
        );
    });

    it('should be defined', () => {
        expect(controller).toBeDefined();
    });
});
