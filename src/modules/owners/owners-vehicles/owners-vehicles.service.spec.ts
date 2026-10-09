import { Test, TestingModule } from '@nestjs/testing';
import { OwnerVehiclesService } from './owners-vehicles.service';

describe('OwnerVehiclesService', () => {
    let service: OwnerVehiclesService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [OwnerVehiclesService],
        }).compile();

        service = module.get<OwnerVehiclesService>(OwnerVehiclesService);
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });
});
