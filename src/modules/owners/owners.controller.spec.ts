import { Test, TestingModule } from '@nestjs/testing';
import { OwnersController } from './owners.controller';
import { OwnersService } from './owners.service';
import { OwnersVehiclesService } from './owners-vehicles.service';

describe('OwnersController', () => {
    let controller: OwnersController;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            controllers: [OwnersController],
            providers: [
                {
                    provide: OwnersService,
                    useValue: {},
                },
                {
                    provide: OwnersVehiclesService,
                    useValue: {},
                },
            ],
        }).compile();

        controller = module.get<OwnersController>(OwnersController);
    });

    it('should be defined', () => {
        expect(controller).toBeDefined();
    });
});
