import {
    adminListPage,
    resolveAdminListQuery,
    resolveAdminSort,
} from './admin-list-page';

describe('admin list helpers', () => {
    const whitelist = ['createdAt', 'status'] as const;

    it('builds the paginated envelope', () => {
        expect(adminListPage([{ id: 1 }], 41, 2, 20)).toEqual({
            items: [{ id: 1 }],
            page: 2,
            limit: 20,
            total: 41,
        });
    });

    it('resolves whitelist sort and falls back for unknown keys', () => {
        expect(
            resolveAdminSort(whitelist, 'status', 'asc', 'createdAt'),
        ).toEqual({ sortBy: 'status', sortOrder: 'asc' });
        expect(
            resolveAdminSort(whitelist, 'drop table', 'desc', 'createdAt'),
        ).toEqual({ sortBy: 'createdAt', sortOrder: 'desc' });
        expect(
            resolveAdminSort(whitelist, undefined, undefined, 'createdAt'),
        ).toEqual({ sortBy: 'createdAt', sortOrder: 'desc' });
    });

    it('normalizes paging and trims empty search', () => {
        expect(
            resolveAdminListQuery(
                { page: 3, limit: 10, q: '  ', sortBy: 'status' },
                whitelist,
                'createdAt',
            ),
        ).toEqual({
            q: undefined,
            sortBy: 'status',
            sortOrder: 'desc',
            page: 3,
            limit: 10,
            offset: 20,
        });
        expect(
            resolveAdminListQuery({ q: '  GJ01  ' }, whitelist, 'createdAt'),
        ).toMatchObject({
            q: 'GJ01',
            page: 1,
            limit: 20,
            offset: 0,
            sortBy: 'createdAt',
        });
    });
});
