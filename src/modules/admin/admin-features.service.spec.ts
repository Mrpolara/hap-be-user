import {
    ConflictError,
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';

import { AdminFeaturesService } from './admin-features.service';

const feature = {
    id: 'feat-1',
    name: 'Helmet',
    description: 'Safety helmet',
    isActive: true,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

describe('AdminFeaturesService', () => {
    const features = {
        seedDefaultsIfEmpty: jest.fn(),
        list: jest.fn(),
        insert: jest.fn(),
        lockById: jest.fn(),
        update: jest.fn(),
    };
    const database = {
        transaction: jest.fn((fn: (tx: unknown) => Promise<unknown>) =>
            fn({}),
        ),
    };
    const logger = { info: jest.fn() };
    let service: AdminFeaturesService;

    beforeEach(() => {
        jest.resetAllMocks();
        database.transaction.mockImplementation(
            (fn: (tx: unknown) => Promise<unknown>) => fn({}),
        );
        service = new AdminFeaturesService(
            features as never,
            database as never,
            logger as never,
        );
    });

    it('seeds empty catalog then lists with page totals', async () => {
        features.seedDefaultsIfEmpty.mockResolvedValue(5);
        features.list.mockResolvedValue({ rows: [feature], total: 1 });
        const page = await service.list({ page: 1, limit: 20 });
        expect(features.seedDefaultsIfEmpty).toHaveBeenCalled();
        expect(page.items[0]?.name).toBe('Helmet');
        expect(page.total).toBe(1);
    });

    it('rejects blank create name', async () => {
        await expect(
            service.create('admin-1', { name: '   ' }),
        ).rejects.toBeInstanceOf(ValidationError);
    });

    it('creates a feature through the repository', async () => {
        features.insert.mockResolvedValue(feature);
        const view = await service.create('admin-1', {
            name: ' Helmet ',
            description: ' Safety helmet ',
        });
        expect(features.insert).toHaveBeenCalledWith(
            'admin-1',
            { name: 'Helmet', description: 'Safety helmet' },
            {},
        );
        expect(view.id).toBe('feat-1');
    });

    it('maps duplicate name to ConflictError', async () => {
        features.insert.mockRejectedValue({
            cause: {
                code: '23505',
                constraint: 'master_features_name_idx',
            },
        });
        await expect(
            service.create('admin-1', { name: 'Helmet' }),
        ).rejects.toBeInstanceOf(ConflictError);
    });

    it('requires at least one patch field', async () => {
        await expect(
            service.patch('admin-1', 'feat-1', {}),
        ).rejects.toBeInstanceOf(ValidationError);
    });

    it('deactivates a feature with audit path', async () => {
        features.lockById.mockResolvedValue(feature);
        features.update.mockResolvedValue({ ...feature, isActive: false });
        const view = await service.patch('admin-1', 'feat-1', {
            isActive: false,
        });
        expect(features.update).toHaveBeenCalledWith(
            'admin-1',
            'feat-1',
            { isActive: false },
            {},
        );
        expect(view.isActive).toBe(false);
    });

    it('returns NotFound when patch target is missing', async () => {
        features.lockById.mockResolvedValue(undefined);
        await expect(
            service.patch('admin-1', 'feat-1', { isActive: false }),
        ).rejects.toBeInstanceOf(NotFoundError);
    });
});
