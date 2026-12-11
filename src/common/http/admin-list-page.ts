import {
    ADMIN_LIST_DEFAULT_LIMIT,
    ADMIN_LIST_DEFAULT_PAGE,
    type AdminSortOrder,
    type BaseAdminListQueryDto,
} from './admin-list-query.dto';

/*
 * Paginated admin list payload placed inside apiSuccess data.
 * total is the filtered row count before limit/offset so admin tables can
 * render page controls. items are the current page only.
 */
export type AdminListPage<TItem> = {
    items: TItem[];
    page: number;
    limit: number;
    total: number;
};

export type ResolvedAdminListQuery<TSortBy extends string> = {
    q?: string;
    sortBy: TSortBy;
    sortOrder: AdminSortOrder;
    page: number;
    limit: number;
    offset: number;
};

/*
 * Builds the envelope shape for admin collection GETs.
 */
export function adminListPage<TItem>(
    items: TItem[],
    total: number,
    page: number,
    limit: number,
): AdminListPage<TItem> {
    return { items, page, limit, total };
}

/*
 * Maps a validated whitelist sortBy to asc/desc. Unknown keys fall back to
 * defaultSortBy so repositories never order by a client-supplied column name.
 * Prefer validating sortBy with @IsIn on the resource DTO as well.
 */
export function resolveAdminSort<TSortBy extends string>(
    whitelist: readonly TSortBy[],
    sortBy: string | undefined,
    sortOrder: AdminSortOrder | undefined,
    defaultSortBy: TSortBy,
): { sortBy: TSortBy; sortOrder: AdminSortOrder } {
    const allowed = new Set<string>(whitelist);
    const resolvedSortBy =
        sortBy !== undefined && allowed.has(sortBy)
            ? (sortBy as TSortBy)
            : defaultSortBy;
    return {
        sortBy: resolvedSortBy,
        sortOrder: sortOrder === 'asc' ? 'asc' : 'desc',
    };
}

/*
 * Normalizes page/limit defaults and computes OFFSET for repositories.
 */
export function resolveAdminListPaging(query: BaseAdminListQueryDto): {
    page: number;
    limit: number;
    offset: number;
} {
    const page = query.page ?? ADMIN_LIST_DEFAULT_PAGE;
    const limit = query.limit ?? ADMIN_LIST_DEFAULT_LIMIT;
    return {
        page,
        limit,
        offset: (page - 1) * limit,
    };
}

/*
 * Combines paging defaults with a whitelist sort for one list call.
 */
export function resolveAdminListQuery<TSortBy extends string>(
    query: BaseAdminListQueryDto & { sortBy?: string },
    whitelist: readonly TSortBy[],
    defaultSortBy: TSortBy,
): ResolvedAdminListQuery<TSortBy> {
    const paging = resolveAdminListPaging(query);
    const sort = resolveAdminSort(
        whitelist,
        query.sortBy,
        query.sortOrder,
        defaultSortBy,
    );
    const trimmed = query.q?.trim();
    return {
        q: trimmed && trimmed.length > 0 ? trimmed : undefined,
        sortBy: sort.sortBy,
        sortOrder: sort.sortOrder,
        page: paging.page,
        limit: paging.limit,
        offset: paging.offset,
    };
}
