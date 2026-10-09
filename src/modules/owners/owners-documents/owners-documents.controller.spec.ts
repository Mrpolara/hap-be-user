import { Test, TestingModule } from '@nestjs/testing';
import { OwnerDocumentsController } from './owners-documents.controller';

describe('OwnerDocumentsController', () => {
    let controller: OwnerDocumentsController;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            controllers: [OwnerDocumentsController],
        }).compile();

        controller = module.get<OwnerDocumentsController>(
            OwnerDocumentsController,
        );
    });

    it('should be defined', () => {
        expect(controller).toBeDefined();
    });
});
