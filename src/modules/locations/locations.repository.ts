import { Inject, Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';

import { DRIZZLE_DB } from '@/database/database.constants';
import type { DrizzleDb } from '@/database/database-drizzle.types';
import { cities } from '@/database/schema';

export type CityRow = typeof cities.$inferSelect;

export type NewCatalogCity = {
    name: string;
    state: string;
    country: string;
    countryCode: string;
    slug: string;
    latitude: string;
    longitude: string;
};

/*
 * Persists a catalog city so vehicles.city_id can reference it.
 * Reads and inserts use the shared pool. The unique triple is
 * lower(name), state, country_code.
 */
@Injectable()
export class LocationsRepository {
    constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDb) {}

    async findByIdentity(
        name: string,
        state: string,
        countryCode: string,
    ): Promise<CityRow | undefined> {
        const [row] = await this.db
            .select()
            .from(cities)
            .where(
                and(
                    sql`lower(${cities.name}) = ${name.toLowerCase()}`,
                    eq(cities.state, state),
                    eq(cities.countryCode, countryCode),
                ),
            );
        return row;
    }

    async insert(values: NewCatalogCity): Promise<CityRow | undefined> {
        const [row] = await this.db.insert(cities).values(values).returning();
        return row;
    }

    /*
     * A previously deactivated city becomes selectable again.
     * Coordinates already stored are left unchanged.
     */
    async activate(id: string): Promise<CityRow | undefined> {
        const [row] = await this.db
            .update(cities)
            .set({ isActive: true })
            .where(eq(cities.id, id))
            .returning();
        return row;
    }
}
