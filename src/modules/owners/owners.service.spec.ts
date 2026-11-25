import { Test, TestingModule } from '@nestjs/testing';

import { DatabaseTransaction } from '@/database/database-transaction.service';

import { OwnersRepository } from './owners.repository';
import { OwnersService } from './owners.service';

describe('OwnersService', () => {
    let service: OwnersService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [
                OwnersService,
                { provide: OwnersRepository, useValue: {} },
                { provide: DatabaseTransaction, useValue: {} },
            ],
        }).compile();

        service = module.get<OwnersService>(OwnersService);
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });
});
