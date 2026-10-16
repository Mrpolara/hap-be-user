import { Test, TestingModule } from '@nestjs/testing';
import { DRIZZLE_DB } from '@/database/database.constants';

import { OwnersRepository } from './owners.repository';
import { OwnersService } from './owners.service';

describe('OwnersService', () => {
    let service: OwnersService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                OwnersService,
                { provide: DRIZZLE_DB, useValue: {} },
                { provide: OwnersRepository, useValue: {} },
            ],
        }).compile();

        service = module.get<OwnersService>(OwnersService);
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });
});
