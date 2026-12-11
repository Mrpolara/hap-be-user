import {
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';

import { AdminService } from './admin.service';

const document = {
    id: 'document-1',
    userId: 'user-1',
    documentType: 'driving_license' as const,
    documentNumber: 'cipher',
    storageKey: 'uat/users/user-1/documents/file',
    status: 'pending' as const,
    rejectionReason: null,
    expiresAt: null,
    verifiedAt: null,
    reviewedAt: null,
    reviewedBy: null,
    createdAt: new Date('2026-11-20T00:00:00.000Z'),
    updatedAt: new Date('2026-11-20T00:00:00.000Z'),
};

describe('AdminService document queue', () => {
    const admin = {
        listDocuments: jest.fn(),
        reviewDocument: jest.fn(),
        findDocumentById: jest.fn(),
        listDocumentAuditTimeline: jest.fn(),
    };
    const documents = { maskStoredNumber: jest.fn() };
    const storage = { signedRead: jest.fn() };
    const database = { transaction: jest.fn() };
    let service: AdminService;

    beforeEach(() => {
        jest.resetAllMocks();
        database.transaction.mockImplementation(
            (fn: (tx: unknown) => Promise<unknown>) => fn({}),
        );
        service = new AdminService(
            admin as never,
            documents as never,
            storage as never,
            database as never,
        );
    });

    it('lists pending and under-review documents when status is omitted', async () => {
        admin.listDocuments.mockResolvedValue({ rows: [document], total: 1 });
        documents.maskStoredNumber.mockReturnValue('GJ**');
        storage.signedRead.mockResolvedValue('https://signed.example/doc');
        const page = await service.listDocuments({});
        expect(admin.listDocuments).toHaveBeenCalledWith(
            expect.objectContaining({
                statuses: ['pending', 'under_review'],
                sortBy: 'createdAt',
                sortOrder: 'desc',
                limit: 20,
                offset: 0,
            }),
        );
        expect(page).toEqual({
            items: [
                expect.objectContaining({
                    id: 'document-1',
                    userId: 'user-1',
                    documentNumber: 'GJ**',
                    downloadUrl: 'https://signed.example/doc',
                }),
            ],
            page: 1,
            limit: 20,
            total: 1,
        });
        expect(page.items[0]).not.toHaveProperty('storageKey');
    });

    it('lists one status when the caller asks for it and pages', async () => {
        admin.listDocuments.mockResolvedValue({ rows: [], total: 0 });
        await service.listDocuments({
            status: 'rejected',
            page: 2,
            limit: 10,
            sortBy: 'status',
            sortOrder: 'asc',
            documentType: 'identity',
            userId: '11111111-1111-4111-8111-111111111111',
            q: 'vaidik',
        });
        expect(admin.listDocuments).toHaveBeenCalledWith({
            statuses: ['rejected'],
            documentType: 'identity',
            userId: '11111111-1111-4111-8111-111111111111',
            q: 'vaidik',
            sortBy: 'status',
            sortOrder: 'asc',
            limit: 10,
            offset: 10,
        });
    });

    it('returns document history from audit timeline without inventing events', async () => {
        admin.findDocumentById.mockResolvedValue(document);
        admin.listDocumentAuditTimeline.mockResolvedValue([
            {
                id: 'audit-1',
                actorId: 'admin-1',
                action: 'user_document.verified',
                createdAt: new Date('2026-11-21T00:00:00.000Z'),
                metadata: null,
            },
        ]);
        documents.maskStoredNumber.mockReturnValue('GJ**');
        storage.signedRead.mockResolvedValue('https://signed.example/doc');
        const history = await service.getDocumentHistory('document-1');
        expect(history.document.documentNumber).toBe('GJ**');
        expect(history.timeline).toHaveLength(1);
        expect(history.timeline[0]?.action).toBe('user_document.verified');
    });

    it('requires a rejection reason before reviewing as rejected', async () => {
        await expect(
            service.reviewDocument('admin-1', 'document-1', 'rejected', null),
        ).rejects.toBeInstanceOf(ValidationError);
        expect(admin.reviewDocument).not.toHaveBeenCalled();
    });

    it('verifies a document and masks the stored number', async () => {
        admin.reviewDocument.mockResolvedValue({
            ...document,
            status: 'verified',
            reviewedBy: 'admin-1',
            verifiedAt: new Date('2026-11-21T00:00:00.000Z'),
        });
        documents.maskStoredNumber.mockReturnValue('GJ**');
        const view = await service.reviewDocument(
            'admin-1',
            'document-1',
            'verified',
            null,
        );
        expect(admin.reviewDocument).toHaveBeenCalledWith(
            'admin-1',
            'document-1',
            'verified',
            null,
            {},
        );
        expect(view.status).toBe('verified');
        expect(view.documentNumber).toBe('GJ**');
    });

    it('rejects a document with a reason and maps missing rows to NotFound', async () => {
        admin.reviewDocument.mockResolvedValue({
            ...document,
            status: 'rejected',
            rejectionReason: 'blurry',
            reviewedBy: 'admin-1',
        });
        documents.maskStoredNumber.mockReturnValue('GJ**');
        const view = await service.reviewDocument(
            'admin-1',
            'document-1',
            'rejected',
            'blurry',
        );
        expect(view.status).toBe('rejected');
        expect(view.rejectionReason).toBe('blurry');

        admin.reviewDocument.mockResolvedValue(undefined);
        await expect(
            service.reviewDocument('admin-1', 'missing', 'verified', null),
        ).rejects.toBeInstanceOf(NotFoundError);
    });
});
