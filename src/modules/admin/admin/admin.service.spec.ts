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
    const admin = { listDocuments: jest.fn(), reviewDocument: jest.fn() };
    const documents = { maskStoredNumber: jest.fn() };
    const storage = { signedRead: jest.fn() };
    const database = { transaction: jest.fn() };
    let service: AdminService;

    beforeEach(() => {
        jest.resetAllMocks();
        service = new AdminService(
            admin as never,
            documents as never,
            storage as never,
            database as never,
        );
    });

    it('lists pending and under-review documents when status is omitted', async () => {
        admin.listDocuments.mockResolvedValue([document]);
        documents.maskStoredNumber.mockReturnValue('GJ**');
        storage.signedRead.mockResolvedValue('https://signed.example/doc');
        const rows = await service.listDocuments();
        expect(admin.listDocuments).toHaveBeenCalledWith([
            'pending',
            'under_review',
        ]);
        expect(rows).toEqual([
            expect.objectContaining({
                id: 'document-1',
                userId: 'user-1',
                documentNumber: 'GJ**',
                downloadUrl: 'https://signed.example/doc',
            }),
        ]);
        expect(rows[0]).not.toHaveProperty('storageKey');
    });

    it('lists one status when the caller asks for it', async () => {
        admin.listDocuments.mockResolvedValue([]);
        await service.listDocuments('rejected');
        expect(admin.listDocuments).toHaveBeenCalledWith(['rejected']);
    });
});
