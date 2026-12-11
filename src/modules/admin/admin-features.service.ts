import { Injectable } from '@nestjs/common';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';

import {
    ConflictError,
    DomainException,
    NotFoundError,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import {
    adminListPage,
    resolveAdminListQuery,
    type AdminListPage,
} from '@/common/http/admin-list-page';
import { postgresUniqueViolation } from '@/common/persistence/postgres-error';
import { DatabaseTransaction } from '@/database/database-transaction.service';
import type { MasterFeature } from '@/database/types';

import { AdminFeaturesRepository } from './admin-features.repository';
import type { CreateAdminFeatureRequestDto } from './dto/create-admin-feature.request.dto';
import {
    ADMIN_FEATURE_SORT_FIELDS,
    type ListAdminFeaturesQueryDto,
} from './dto/list-admin-features.query.dto';
import type { PatchAdminFeatureRequestDto } from './dto/patch-admin-feature.request.dto';

export type AdminFeatureView = {
    id: string;
    name: string;
    description: string | null;
    isActive: boolean;
    createdAt: Date;
    updatedAt: Date;
};

/*
 * Admin master_features catalog. Seeds defaults when empty; no pricing fields.
 */
@Injectable()
export class AdminFeaturesService {
    constructor(
        private readonly features: AdminFeaturesRepository,
        private readonly database: DatabaseTransaction,
        @InjectPinoLogger(AdminFeaturesService.name)
        private readonly logger: PinoLogger,
    ) {}

    /*
     * Ensures a minimal catalog exists, then returns a paginated list.
     */
    async list(
        query: ListAdminFeaturesQueryDto,
    ): Promise<AdminListPage<AdminFeatureView>> {
        await this.database.transaction(async (tx) => {
            const inserted = await this.features.seedDefaultsIfEmpty(tx);
            if (inserted > 0) {
                this.logger.info(
                    { inserted },
                    'Seeded default master_features because catalog was empty',
                );
            }
        });
        const list = resolveAdminListQuery(
            query,
            ADMIN_FEATURE_SORT_FIELDS,
            'name',
        );
        const { rows, total } = await this.features.list({
            isActive: query.isActive,
            q: list.q,
            sortBy: list.sortBy,
            sortOrder: list.sortOrder,
            limit: list.limit,
            offset: list.offset,
        });
        return adminListPage(
            rows.map((row) => this.toView(row)),
            total,
            list.page,
            list.limit,
        );
    }

    /*
     * Creates one catalog row. Duplicate lower(name) becomes ConflictError.
     */
    async create(
        actorId: string,
        body: CreateAdminFeatureRequestDto,
    ): Promise<AdminFeatureView> {
        const name = body.name.trim();
        if (!name) throw new ValidationError('Feature name is required');
        const description = body.description?.trim()
            ? body.description.trim()
            : null;
        try {
            const row = await this.database.transaction((tx) =>
                this.features.insert(actorId, { name, description }, tx),
            );
            this.logger.info({ featureId: row.id }, 'Master feature created');
            return this.toView(row);
        } catch (error) {
            throw this.translateWriteError(error);
        }
    }

    /*
     * Patches name/description/isActive. Deactivate is isActive=false.
     */
    async patch(
        actorId: string,
        featureId: string,
        body: PatchAdminFeatureRequestDto,
    ): Promise<AdminFeatureView> {
        if (
            body.name === undefined &&
            body.description === undefined &&
            body.isActive === undefined
        ) {
            throw new ValidationError('At least one field is required');
        }
        const patch: {
            name?: string;
            description?: string | null;
            isActive?: boolean;
        } = {};
        if (body.name !== undefined) {
            const name = body.name.trim();
            if (!name) throw new ValidationError('Feature name is required');
            patch.name = name;
        }
        if (body.description !== undefined) {
            patch.description =
                body.description === null
                    ? null
                    : body.description.trim() || null;
        }
        if (body.isActive !== undefined) patch.isActive = body.isActive;
        try {
            const row = await this.database.transaction(async (tx) => {
                const locked = await this.features.lockById(featureId, tx);
                if (!locked) throw new NotFoundError('Feature not found');
                const updated = await this.features.update(
                    actorId,
                    featureId,
                    patch,
                    tx,
                );
                if (!updated) throw new NotFoundError('Feature not found');
                return updated;
            });
            this.logger.info({ featureId }, 'Master feature updated');
            return this.toView(row);
        } catch (error) {
            throw this.translateWriteError(error);
        }
    }

    private toView(row: MasterFeature): AdminFeatureView {
        return {
            id: row.id,
            name: row.name,
            description: row.description ?? null,
            isActive: row.isActive,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
        };
    }

    private translateWriteError(error: unknown): Error {
        if (error instanceof DomainException) return error;
        if (
            postgresUniqueViolation(error) === 'master_features_name_idx'
        ) {
            return new ConflictError('A feature with this name already exists');
        }
        return error instanceof Error
            ? error
            : new Error('Master feature write failed');
    }
}
