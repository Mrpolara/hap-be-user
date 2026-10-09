import { Test, TestingModule } from '@nestjs/testing';
import { OwnerDocumentsService } from './owners-documents.service';

describe('OwnerDocumentsService', () => {
    let service: OwnerDocumentsService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [OwnerDocumentsService],
        }).compile();

        service = module.get<OwnerDocumentsService>(OwnerDocumentsService);
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });
});
