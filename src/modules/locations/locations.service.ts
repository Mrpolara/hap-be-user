import { Injectable } from '@nestjs/common';

import {
    ConflictError,
    NotFoundError,
    PersistenceInvariantException,
    ValidationError,
} from '@/common/exceptions/domain.exception';
import { postgresUniqueViolation } from '@/common/persistence/postgres-error';

import { ResolveCityRequestDto } from './dto/resolve-city.request.dto';
import {
    LocationCatalog,
    type LocationCity,
    type LocationCountry,
    type LocationState,
    type ResolvedCatalogCity,
} from './location-catalog';
import { LocationsRepository, type CityRow } from './locations.repository';

export type StoredCityView = {
    id: string;
    name: string;
    state: string;
    country: string;
    countryCode: string;
    latitude: string;
    longitude: string;
};

/*
 * Public location catalog plus the write that turns a selected city into
 * cities.id. Lists never insert. Resolve inserts only a city the package
 * already contains, then returns the id vehicle create requires.
 */
@Injectable()
export class LocationsService {
    constructor(
        private readonly catalog: LocationCatalog,
        private readonly locations: LocationsRepository,
    ) {}

    countries(): LocationCountry[] {
        return this.catalog.countries();
    }

    states(countryCode: string): LocationState[] {
        const states = this.catalog.states(countryCode.toUpperCase());
        if (!states) throw new NotFoundError('Country not found');
        return states;
    }

    cities(countryCode: string, stateCode: string): LocationCity[] {
        const cities = this.catalog.cities(
            countryCode.toUpperCase(),
            stateCode.toUpperCase(),
        );
        if (!cities) throw new NotFoundError('State not found');
        return cities;
    }

    /*
     * Finds or inserts the catalog city. A concurrent insert on the same
     * triple is read back. A slug clash with a different city is a conflict.
     */
    async resolve(body: ResolveCityRequestDto): Promise<StoredCityView> {
        const match = this.catalog.findCity(
            body.countryCode.toUpperCase(),
            body.stateCode.toUpperCase(),
            body.city,
        );
        if (!match) throw new NotFoundError('City not found');
        const coordinates = this.coordinates(match);
        const existing = await this.locations.findByIdentity(
            match.name,
            match.stateName,
            match.countryCode,
        );
        if (existing) return this.toView(await this.ensureActive(existing));
        try {
            const created = await this.locations.insert({
                name: match.name,
                state: match.stateName,
                country: match.countryName,
                countryCode: match.countryCode,
                slug: this.slug(match),
                latitude: coordinates.latitude,
                longitude: coordinates.longitude,
            });
            if (!created) throw new PersistenceInvariantException();
            return this.toView(created);
        } catch (error: unknown) {
            const constraint = postgresUniqueViolation(error);
            if (constraint === 'cities_name_state_country_idx') {
                const raced = await this.locations.findByIdentity(
                    match.name,
                    match.stateName,
                    match.countryCode,
                );
                if (!raced) throw new PersistenceInvariantException();
                return this.toView(await this.ensureActive(raced));
            }
            if (constraint === 'cities_slug_idx') {
                throw new ConflictError('City could not be saved');
            }
            throw error;
        }
    }

    private async ensureActive(city: CityRow): Promise<CityRow> {
        if (city.isActive) return city;
        const activated = await this.locations.activate(city.id);
        if (!activated) throw new PersistenceInvariantException();
        return activated;
    }

    private coordinates(city: ResolvedCatalogCity): {
        latitude: string;
        longitude: string;
    } {
        const latitude = this.coordinate(city.latitude, -90, 90);
        const longitude = this.coordinate(city.longitude, -180, 180);
        if (!latitude || !longitude) {
            throw new ValidationError('City coordinates are unavailable');
        }
        if (city.stateName.length > 100 || city.countryName.length > 100) {
            throw new ValidationError('City name is too long');
        }
        return { latitude, longitude };
    }

    private coordinate(
        value: string,
        minimum: number,
        maximum: number,
    ): string | undefined {
        if (!value.trim()) return undefined;
        const parsed = Number(value);
        if (!Number.isFinite(parsed) || parsed < minimum || parsed > maximum) {
            return undefined;
        }
        return parsed.toFixed(6);
    }

    private slug(city: ResolvedCatalogCity): string {
        const name = city.name
            .normalize('NFKD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
        if (!name) throw new ValidationError('City name is invalid');
        return `${city.countryCode}-${city.stateCode}-${name}`
            .toLowerCase()
            .slice(0, 150);
    }

    private toView(city: CityRow): StoredCityView {
        return {
            id: city.id,
            name: city.name,
            state: city.state,
            country: city.country,
            countryCode: city.countryCode.trim(),
            latitude: city.latitude,
            longitude: city.longitude,
        };
    }
}
